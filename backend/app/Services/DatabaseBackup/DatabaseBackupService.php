<?php

namespace App\Services\DatabaseBackup;

use App\Services\AccountDeletionRetentionService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Exception\ProcessTimedOutException;
use Symfony\Component\Process\Process;
use Throwable;

class DatabaseBackupService
{
    public function __construct(
        private readonly SecretStreamArchive $archive,
        private readonly BackupObjectStore $objects,
        private readonly AccountDeletionRetentionService $deletionRetention,
    ) {}

    public function createBackup(string $backupId, int $deadlineNanoseconds): BackupResult
    {
        $plainPath = null;
        $encryptedPath = null;
        $verifiedPlainPath = null;
        $passwordFile = null;
        $key = null;

        try {
            $plainPath = $this->temporaryFile();
            $encryptedPath = $this->temporaryFile();
            $verifiedPlainPath = $this->temporaryFile();
            $key = $this->encryptionKey();
            $keyId = config('backup.encryption_key_id');

            if (! is_string($keyId) || trim($keyId) === '') {
                throw new BackupFailure('configuration', false);
            }

            try {
                $connection = PostgresConnectionInfo::fromUrl(
                    config('database.connections.pgsql_backup.url'),
                );
            } catch (Throwable) {
                throw new BackupFailure('configuration', false);
            }

            if (
                ! $connection->hasUsername('focus_backup')
                || $connection->matchesLoginUrl(config('database.connections.pgsql.url'))
                || $connection->matchesLoginUrl(config('database.connections.pgsql_migrations.url'))
            ) {
                throw new BackupFailure('configuration', false);
            }

            [$serverMajor, $schemaMigration] = $this->sourceMetadata();
            $this->assertPgDumpVersion($serverMajor, $deadlineNanoseconds);
            $passwordFile = $connection->createPasswordFile();

            $this->runProcess([
                config('backup.pg_dump_binary'),
                '--format=custom',
                '--no-password',
                '--file='.$plainPath,
                '--dbname='.$connection->connectionString(),
            ], $passwordFile, $deadlineNanoseconds, 'database', true);

            $this->validateCustomArchive($plainPath, $deadlineNanoseconds);

            [$finalServerMajor, $finalSchemaMigration] = $this->sourceMetadata();

            if ($finalServerMajor !== $serverMajor || $finalSchemaMigration !== $schemaMigration) {
                throw new BackupFailure('database_changed', true);
            }

            $this->archive->encryptFile($plainPath, $encryptedPath, $key);
            $this->archive->decryptFile($encryptedPath, $verifiedPlainPath, $key);
            $this->validateCustomArchive($verifiedPlainPath, $deadlineNanoseconds);

            $sizeBytes = filesize($encryptedPath);
            $digest = hash_file('sha256', $encryptedPath);

            if (! is_int($sizeBytes) || ! is_string($digest)) {
                throw new BackupFailure('encryption', false);
            }

            $artifactKey = $this->objects->archiveKey($backupId);
            $this->objects->uploadArchive($artifactKey, $encryptedPath);
            $this->objects->verifyUploadedArchive($artifactKey, $sizeBytes, $digest);

            $manifest = [
                'backup_id' => $backupId,
                'completed_at' => now('UTC')->toIso8601String(),
                'artifact_key' => $artifactKey,
                'sha256' => $digest,
                'size_bytes' => $sizeBytes,
                'source_environment' => (string) config('app.env'),
                'schema_migration' => $schemaMigration,
                'manifest_version' => 1,
                'encryption_algorithm' => 'sodium_crypto_secretstream_xchacha20poly1305',
                'encryption_key_id' => $keyId,
            ];

            $this->objects->publishManifest($manifest);

            try {
                $this->objects->prune();
                $this->deletionRetention->prune();
            } catch (BackupFailure $failure) {
                Log::warning('Database backup retention cleanup failed.', [
                    'backup_id' => $backupId,
                    'error_category' => $failure->category,
                ]);
            }

            return new BackupResult($backupId, $sizeBytes);
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('internal', false);
        } finally {
            if (is_string($key) && $key !== '') {
                sodium_memzero($key);
            }

            foreach ([$plainPath, $encryptedPath, $verifiedPlainPath, $passwordFile] as $path) {
                if (is_string($path) && is_file($path)) {
                    unlink($path);
                }
            }
        }
    }

    private function sourceMetadata(): array
    {
        try {
            $connection = DB::connection('pgsql_backup');
            $version = $connection->selectOne("select current_setting('server_version_num') as version")->version ?? null;
            $schemaMigration = $connection->table('migrations')->orderByDesc('id')->value('migration');
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('database', true);
        }

        if (! is_numeric($version) || ! is_string($schemaMigration) || $schemaMigration === '') {
            throw new BackupFailure('database', false);
        }

        return [intdiv((int) $version, 10000), $schemaMigration];
    }

    private function assertPgDumpVersion(int $serverMajor, int $deadlineNanoseconds): void
    {
        $binary = config('backup.pg_dump_binary');

        if (! is_string($binary) || $binary === '') {
            throw new BackupFailure('configuration', false);
        }

        $process = new Process([$binary, '--version']);
        $process->setTimeout($this->remainingSeconds($deadlineNanoseconds));

        try {
            $process->run();
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (ProcessTimedOutException) {
            throw new BackupFailure('timeout', false);
        } catch (Throwable) {
            throw new BackupFailure('configuration', false);
        }

        if (! $process->isSuccessful()) {
            throw new BackupFailure('configuration', false);
        }

        $versionOutput = trim($process->getOutput().' '.$process->getErrorOutput());

        if (
            preg_match('/pg_dump \(PostgreSQL\) (\d+)/', $versionOutput, $matches) !== 1
            || (int) $matches[1] !== $serverMajor
        ) {
            throw new BackupFailure('client_version', false);
        }
    }

    private function validateCustomArchive(string $path, int $deadlineNanoseconds): void
    {
        $binary = config('backup.pg_restore_binary');

        if (! is_string($binary) || $binary === '') {
            throw new BackupFailure('configuration', false);
        }

        $this->runProcess([
            $binary,
            '--list',
            '--file=/dev/null',
            $path,
        ], null, $deadlineNanoseconds, 'archive_validation', false);
    }

    private function runProcess(
        array $command,
        ?string $passwordFile,
        int $deadlineNanoseconds,
        string $category,
        bool $retryable,
    ): void {
        $environment = $passwordFile === null ? null : ['PGPASSFILE' => $passwordFile];
        $process = new Process($command, null, $environment);

        try {
            $process->setTimeout($this->remainingSeconds($deadlineNanoseconds));
            $process->run();
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (ProcessTimedOutException) {
            throw new BackupFailure('timeout', false);
        } catch (Throwable) {
            throw new BackupFailure($category, $retryable);
        }

        if (! $process->isSuccessful()) {
            throw new BackupFailure($category, $retryable);
        }
    }

    private function remainingSeconds(int $deadlineNanoseconds): float
    {
        $remaining = ($deadlineNanoseconds - hrtime(true)) / 1_000_000_000;

        if ($remaining <= 0) {
            throw new BackupFailure('timeout', false);
        }

        return $remaining;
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
        $path = tempnam(sys_get_temp_dir(), 'focus-backup-');

        if ($path === false || ! chmod($path, 0600)) {
            if (is_string($path) && is_file($path)) {
                unlink($path);
            }

            throw new BackupFailure('filesystem', false);
        }

        return $path;
    }
}
