<?php

namespace App\Services\DatabaseBackup;

use App\Services\AccountDeletionRestoreService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\Process\Exception\ProcessTimedOutException;
use Symfony\Component\Process\Process;
use Throwable;

class DatabaseRestoreService
{
    public function __construct(
        private readonly SecretStreamArchive $archive,
        private readonly BackupObjectStore $objects,
        private readonly AccountDeletionRestoreService $deletions,
    ) {}

    public function restore(string $backupId): BackupResult
    {
        $manifest = $this->objects->manifest($backupId, true);

        if ($manifest === null) {
            throw new BackupFailure('manifest', false);
        }

        $keyId = config('backup.encryption_key_id');

        if (! is_string($keyId) || ! hash_equals($manifest['encryption_key_id'], $keyId)) {
            throw new BackupFailure('key_version', false);
        }

        $key = $this->encryptionKey();
        $encryptedPath = null;
        $plainPath = null;
        $passwordFile = null;

        try {
            $encryptedPath = $this->temporaryFile();
            $plainPath = $this->temporaryFile();
            $this->objects->downloadAndVerifyArchive($manifest, $encryptedPath);
            $this->archive->decryptFile($encryptedPath, $plainPath, $key);
            $target = $this->prepareTarget($passwordFile);
            $this->assertPgRestoreVersion($target['server_major']);
            $this->validateCustomArchive($plainPath);
            $this->runRestore($target['connection'], $passwordFile, $plainPath);
            $this->verifyArchiveMigration($manifest['schema_migration']);
            $this->applyPendingMigrations();
            $this->deletions->applyToRestore();
            $this->verifyRestoredDatabase();

            return new BackupResult($backupId, $manifest['size_bytes']);
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('restore', false);
        } finally {
            sodium_memzero($key);
            DB::purge('pgsql_restore');

            foreach ([$encryptedPath, $plainPath, $passwordFile] as $path) {
                if (is_string($path) && is_file($path)) {
                    unlink($path);
                }
            }
        }
    }

    private function prepareTarget(?string &$passwordFile): array
    {
        try {
            $connection = PostgresConnectionInfo::fromUrl(config('backup.restore_url'));
        } catch (Throwable) {
            throw new BackupFailure('configuration', false);
        }

        foreach ([
            config('database.connections.pgsql_backup.url'),
            config('database.connections.pgsql.url'),
            config('database.connections.pgsql_migrations.url'),
        ] as $sourceUrl) {
            if ($connection->matchesDatabaseUrl($sourceUrl)) {
                throw new BackupFailure('restore_target', false);
            }
        }

        config(['database.connections.pgsql_restore' => [
            'driver' => 'pgsql',
            'url' => config('backup.restore_url'),
            'host' => '127.0.0.1',
            'port' => '5432',
            'database' => 'laravel',
            'username' => 'root',
            'password' => '',
            'charset' => 'utf8',
            'prefix' => '',
            'prefix_indexes' => true,
            'search_path' => 'public',
            'sslmode' => 'require',
        ]]);
        DB::purge('pgsql_restore');

        try {
            $database = DB::connection('pgsql_restore');
            $version = $database->selectOne("select current_setting('server_version_num') as version")->version ?? null;
            $objects = $database->selectOne(
                "select count(*) as count from (select n.oid from pg_catalog.pg_namespace n where n.nspname not in ('pg_catalog', 'information_schema', 'public') and n.nspname not like 'pg_%' union all select c.oid from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f') union all select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' union all select t.oid from pg_catalog.pg_type t join pg_catalog.pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typtype <> 'p') as user_objects",
            )->count ?? null;
        } catch (Throwable) {
            throw new BackupFailure('restore_target', false);
        }

        if (! is_numeric($version) || (int) $objects !== 0) {
            throw new BackupFailure('restore_target', false);
        }

        try {
            $passwordFile = $connection->createPasswordFile();
        } catch (Throwable) {
            throw new BackupFailure('configuration', false);
        }

        return [
            'connection' => $connection,
            'server_major' => intdiv((int) $version, 10000),
        ];
    }

    private function assertPgRestoreVersion(int $serverMajor): void
    {
        $binary = config('backup.pg_restore_binary');

        if (! is_string($binary) || $binary === '') {
            throw new BackupFailure('configuration', false);
        }

        $process = new Process([$binary, '--version']);

        try {
            $process->setTimeout(10);
            $process->run();
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (ProcessTimedOutException) {
            throw new BackupFailure('timeout', false);
        } catch (Throwable) {
            throw new BackupFailure('configuration', false);
        }

        $output = trim($process->getOutput().' '.$process->getErrorOutput());

        if (
            ! $process->isSuccessful()
            || preg_match('/pg_restore \(PostgreSQL\) (\d+)/', $output, $matches) !== 1
            || (int) $matches[1] !== $serverMajor
        ) {
            throw new BackupFailure('client_version', false);
        }
    }

    private function validateCustomArchive(string $path): void
    {
        $binary = config('backup.pg_restore_binary');
        $process = new Process([$binary, '--list', '--file=/dev/null', $path]);

        try {
            $process->setTimeout(60);
            $process->run();
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (ProcessTimedOutException) {
            throw new BackupFailure('timeout', false);
        } catch (Throwable) {
            throw new BackupFailure('archive_validation', false);
        }

        if (! $process->isSuccessful()) {
            throw new BackupFailure('archive_validation', false);
        }
    }

    private function runRestore(PostgresConnectionInfo $connection, string $passwordFile, string $path): void
    {
        $binary = config('backup.pg_restore_binary');
        $process = new Process([
            $binary,
            '--exit-on-error',
            '--no-password',
            '--no-owner',
            '--no-acl',
            '--single-transaction',
            '--dbname='.$connection->connectionString('focus_restore'),
            $path,
        ], null, ['PGPASSFILE' => $passwordFile]);

        try {
            $process->setTimeout(config('backup.restore_deadline_seconds'));
            $process->run();
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (ProcessTimedOutException) {
            throw new BackupFailure('timeout', false);
        } catch (Throwable) {
            throw new BackupFailure('restore', false);
        }

        if (! $process->isSuccessful()) {
            throw new BackupFailure('restore', false);
        }
    }

    private function verifyArchiveMigration(string $expectedMigration): void
    {
        try {
            $actualMigration = DB::connection('pgsql_restore')
                ->table('migrations')
                ->orderByDesc('id')
                ->value('migration');
        } catch (Throwable) {
            throw new BackupFailure('schema_migration', false);
        }

        if (! is_string($actualMigration) || ! hash_equals($expectedMigration, $actualMigration)) {
            throw new BackupFailure('schema_migration', false);
        }
    }

    private function applyPendingMigrations(): void
    {
        try {
            $exitCode = Artisan::call('migrate', [
                '--database' => 'pgsql_restore',
                '--force' => true,
                '--no-interaction' => true,
            ]);
        } catch (Throwable) {
            throw new BackupFailure('restore_migrations', false);
        }

        if ($exitCode !== 0) {
            throw new BackupFailure('restore_migrations', false);
        }
    }

    private function verifyRestoredDatabase(): void
    {
        try {
            $connection = DB::connection('pgsql_restore');

            if (! $connection->selectOne('select 1 as ready')->ready) {
                throw new BackupFailure('smoke_check', false);
            }

            foreach ([
                'migrations',
                'users',
                'password_reset_tokens',
                'sessions',
                'cache',
                'cache_locks',
                'jobs',
                'job_batches',
                'failed_jobs',
                'personal_access_tokens',
                'auth_audit_events',
                'background_assets',
                'background_settings',
            ] as $table) {
                if (! Schema::connection('pgsql_restore')->hasTable($table)) {
                    throw new BackupFailure('smoke_check', false);
                }
            }

            if (! Schema::connection('pgsql_restore')->hasColumn('users', 'deletion_pending_at')) {
                throw new BackupFailure('smoke_check', false);
            }

            $actualMigration = $connection->table('migrations')->orderByDesc('id')->value('migration');
            $migrationFiles = app('migrator')->getMigrationFiles(database_path('migrations'));
            $expectedMigration = array_key_last($migrationFiles);
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('smoke_check', false);
        }

        if (
            ! is_string($actualMigration)
            || ! is_string($expectedMigration)
            || ! hash_equals($expectedMigration, $actualMigration)
        ) {
            throw new BackupFailure('schema_migration', false);
        }
    }

    private function encryptionKey(): string
    {
        $encodedKey = config('backup.encryption_key');
        $key = is_string($encodedKey) ? base64_decode($encodedKey, true) : false;

        if (
            ! is_string($key)
            || strlen($key) !== SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_KEYBYTES
        ) {
            throw new BackupFailure('configuration', false);
        }

        return $key;
    }

    private function temporaryFile(): string
    {
        $path = tempnam(sys_get_temp_dir(), 'focus-restore-');

        if ($path === false || ! chmod($path, 0600)) {
            if (is_string($path) && is_file($path)) {
                unlink($path);
            }

            throw new BackupFailure('filesystem', false);
        }

        return $path;
    }
}
