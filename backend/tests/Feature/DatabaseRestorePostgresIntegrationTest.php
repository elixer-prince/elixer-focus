<?php

namespace Tests\Feature;

use App\Services\DatabaseBackup\BackupObjectStore;
use App\Services\DatabaseBackup\DatabaseRestoreService;
use App\Services\DatabaseBackup\PostgresConnectionInfo;
use App\Services\DatabaseBackup\R2ObjectClient;
use App\Services\DatabaseBackup\SecretStreamArchive;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Mockery;
use Symfony\Component\Process\Process;
use Tests\TestCase;
use Throwable;

class DatabaseRestorePostgresIntegrationTest extends TestCase
{
    private const USER_OBJECTS_SQL = "select count(*) as count from (select n.oid from pg_catalog.pg_namespace n where n.nspname not in ('pg_catalog', 'information_schema', 'public') and n.nspname not like 'pg_%' union all select c.oid from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f') union all select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' union all select t.oid from pg_catalog.pg_type t join pg_catalog.pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typtype <> 'p') as user_objects";

    private const TABLES = [
        'migrations',
        'users',
        'password_reset_tokens',
        'sessions',
        'cache',
        'cache_locks',
        'jobs',
        'job_batches',
        'failed_jobs',
        'restore_integration_sentinel',
    ];

    private array $temporaryPaths = [];

    public function test_restores_a_disposable_postgresql_dump_through_all_restore_checks_ac_8_ac_9(): void
    {
        $sourceUrl = getenv('BACKUP_RESTORE_INTEGRATION_SOURCE_URL');
        $targetUrl = getenv('BACKUP_RESTORE_INTEGRATION_TARGET_URL');

        if (! is_string($sourceUrl) || $sourceUrl === '' || ! is_string($targetUrl) || $targetUrl === '') {
            self::markTestSkipped('Set both disposable PostgreSQL integration URLs to run the restore integration check.');
        }

        $source = PostgresConnectionInfo::fromUrl($sourceUrl);
        $target = PostgresConnectionInfo::fromUrl($targetUrl);
        $sourceDatabase = rawurldecode(ltrim((string) parse_url($sourceUrl, PHP_URL_PATH), '/'));
        $targetDatabase = rawurldecode(ltrim((string) parse_url($targetUrl, PHP_URL_PATH), '/'));

        if (! str_ends_with($sourceDatabase, '_backup_test') || ! str_ends_with($targetDatabase, '_restore_test')) {
            self::markTestSkipped('Use a source ending in _backup_test and a target ending in _restore_test.');
        }

        if ($source->matchesDatabaseUrl($targetUrl)) {
            self::fail('The disposable source and restore target must be different databases.');
        }

        config([
            'backup.disk' => 'backup_r2',
            'backup.restore_disk' => 'backup_r2_restore',
            'backup.prefix' => 'restore-integration',
            'backup.encryption_key' => base64_encode(random_bytes(SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_KEYBYTES)),
            'backup.encryption_key_id' => 'integration-key-v1',
            'backup.restore_url' => $targetUrl,
            'database.connections.pgsql_backup' => $this->postgresConfig($sourceUrl),
            'database.connections.pgsql' => $this->postgresConfig($sourceUrl),
            'database.connections.pgsql_migrations' => $this->postgresConfig($sourceUrl),
            'database.connections.pgsql_restore' => $this->postgresConfig($targetUrl),
        ]);
        Storage::fake('backup_r2');
        Storage::fake('backup_r2_restore');
        config([
            'filesystems.disks.backup_r2.endpoint' => 'https://integration.r2.cloudflarestorage.com',
            'filesystems.disks.backup_r2_restore.endpoint' => 'https://integration.r2.cloudflarestorage.com',
        ]);
        DB::purge('pgsql_backup');
        DB::purge('pgsql_restore');

        if ($this->userObjectCount('pgsql_backup') !== 0 || $this->userObjectCount('pgsql_restore') !== 0) {
            self::markTestSkipped('Both disposable PostgreSQL databases must be empty before the integration check.');
        }

        try {
            $this->createSourceSchema();
            $archivePath = $this->temporaryFile('restore-integration-dump-');
            $encryptedPath = $this->temporaryFile('restore-integration-encrypted-');
            $passwordFile = $source->createPasswordFile();
            $this->temporaryPaths[] = $passwordFile;

            $dump = new Process([
                config('backup.pg_dump_binary'),
                '--format=custom',
                '--no-password',
                '--file='.$archivePath,
                '--dbname='.$source->connectionString('focus_restore_integration'),
            ], null, ['PGPASSFILE' => $passwordFile]);
            $dump->setTimeout(90);
            $dump->run();
            $this->assertTrue($dump->isSuccessful(), $dump->getErrorOutput());

            $key = base64_decode(config('backup.encryption_key'), true);
            (new SecretStreamArchive)->encryptFile($archivePath, $encryptedPath, $key);
            $backupId = 'c2a00000-0000-4000-8000-000000000020';
            $artifactKey = 'restore-integration/archives/'.$backupId.'.dump.enc';
            $sizeBytes = filesize($encryptedPath);
            $digest = hash_file('sha256', $encryptedPath);
            $manifest = [
                'backup_id' => $backupId,
                'completed_at' => CarbonImmutable::now('UTC')->toIso8601String(),
                'artifact_key' => $artifactKey,
                'sha256' => $digest,
                'size_bytes' => $sizeBytes,
                'source_environment' => 'testing',
                'schema_migration' => '2026_12_01_000000_restore_integration',
                'manifest_version' => 1,
                'encryption_algorithm' => 'sodium_crypto_secretstream_xchacha20poly1305',
                'encryption_key_id' => 'integration-key-v1',
            ];

            $this->mockObjectStorage();
            $objects = new BackupObjectStore;
            $objects->uploadArchive($artifactKey, $encryptedPath);
            $objects->verifyUploadedArchive($artifactKey, $sizeBytes, $digest);
            $objects->publishManifest($manifest);

            // In production the write disk and restore disk point to the same bucket,
            // so mirror the uploaded objects to the restore disk.
            Storage::disk('backup_r2_restore')->put(
                $artifactKey,
                Storage::disk('backup_r2')->get($artifactKey)
            );
            Storage::disk('backup_r2_restore')->put(
                $objects->manifestKey($manifest['backup_id']),
                Storage::disk('backup_r2')->get($objects->manifestKey($manifest['backup_id']))
            );

            $result = (new DatabaseRestoreService(new SecretStreamArchive, $objects))->restore($backupId);

            $this->assertSame($backupId, $result->backupId);
            $this->assertSame($sizeBytes, $result->sizeBytes);
            $this->assertSame(
                'restored value',
                DB::connection('pgsql_restore')->table('restore_integration_sentinel')->value('value'),
            );
        } finally {
            $this->dropFixtureTables('pgsql_backup');
            $this->dropFixtureTables('pgsql_restore');

            foreach ($this->temporaryPaths as $path) {
                if (is_file($path)) {
                    unlink($path);
                }
            }
        }
    }

    private function postgresConfig(string $url): array
    {
        return [
            'driver' => 'pgsql',
            'url' => $url,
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
        ];
    }

    private function userObjectCount(string $connection): int
    {
        return (int) DB::connection($connection)->selectOne(self::USER_OBJECTS_SQL)->count;
    }

    private function createSourceSchema(): void
    {
        $connection = DB::connection('pgsql_backup');
        $connection->statement(
            'create table migrations (id bigint generated by default as identity primary key, migration varchar(255) not null, batch integer not null)',
        );
        $connection->table('migrations')->insert([
            'migration' => '2026_12_01_000000_restore_integration',
            'batch' => 1,
        ]);

        foreach (array_slice(self::TABLES, 1, -1) as $table) {
            $connection->statement('create table "'.$table.'" (id bigint generated by default as identity primary key)');
        }

        $connection->statement('create table restore_integration_sentinel (id text primary key, value text not null)');
        $connection->table('restore_integration_sentinel')->insert([
            'id' => 'source-row',
            'value' => 'restored value',
        ]);
    }

    private function mockObjectStorage(): void
    {
        $client = Mockery::mock(R2ObjectClient::class);
        $client->shouldReceive('headObject')->andReturnUsing(function (string $key): ?array {
            $disk = Storage::disk('backup_r2');

            if (! $disk->exists($key)) {
                return null;
            }

            $contents = $disk->get($key);

            return ['size_bytes' => strlen($contents), 'etag' => hash('sha256', $contents)];
        });
        $this->app->instance(R2ObjectClient::class, $client);
    }

    private function dropFixtureTables(string $connection): void
    {
        try {
            $database = DB::connection($connection);

            foreach (self::TABLES as $table) {
                $database->statement('drop table if exists public."'.$table.'" cascade');
            }
        } catch (Throwable) {
            // A disconnected disposable database needs no cleanup from this process.
        } finally {
            DB::purge($connection);
        }
    }

    private function temporaryFile(string $prefix): string
    {
        $path = tempnam(sys_get_temp_dir(), $prefix);
        $this->temporaryPaths[] = $path;

        return $path;
    }
}
