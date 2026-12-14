<?php

namespace App\Services\DatabaseBackup;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use JsonException;
use Throwable;

class BackupObjectStore
{
    public function archiveKey(string $backupId): string
    {
        return $this->basePrefix().'/archives/'.$backupId.'.dump.enc';
    }

    public function manifestKey(string $backupId): string
    {
        return $this->basePrefix().'/manifests/'.$backupId.'.json';
    }

    public function uploadArchive(string $key, string $path): void
    {
        $stream = fopen($path, 'rb');

        if ($stream === false) {
            throw new BackupFailure('storage', false);
        }

        try {
            $this->disk()->writeStream($key, $stream);
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('storage', true);
        } finally {
            fclose($stream);
        }
    }

    public function verifyUploadedArchive(string $key, int $expectedBytes, string $expectedDigest): void
    {
        try {
            if (! $this->disk()->exists($key) || $this->disk()->size($key) !== $expectedBytes) {
                throw new BackupFailure('storage', true);
            }

            $stream = $this->disk()->readStream($key);

            if ($stream === false) {
                throw new BackupFailure('storage', true);
            }

            try {
                [$bytes, $digest] = $this->hashStream($stream);
            } finally {
                fclose($stream);
            }

            if ($bytes !== $expectedBytes || ! hash_equals($expectedDigest, $digest)) {
                throw new BackupFailure('checksum', true);
            }
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('storage', true);
        }
    }

    public function publishManifest(array $manifest): void
    {
        try {
            $key = $this->manifestKey($manifest['backup_id']);
            $contents = json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
            $this->disk()->put($key, $contents);

            if (! $this->disk()->exists($key) || $this->disk()->get($key) !== $contents) {
                throw new BackupFailure('storage', true);
            }
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('storage', true);
        }
    }

    public function manifest(string $backupId, bool $restore = false): ?array
    {
        if (! Str::isUuid($backupId)) {
            return null;
        }

        $disk = $this->disk($restore);
        $key = $this->manifestKey($backupId);

        try {
            if (! $disk->exists($key)) {
                return null;
            }

        } catch (Throwable) {
            throw new BackupFailure('storage', true);
        }

        try {
            $contents = $disk->get($key);
            $manifest = is_string($contents) ? json_decode($contents, true, 512, JSON_THROW_ON_ERROR) : null;
        } catch (JsonException $exception) {
            Log::warning('Corrupted backup manifest skipped during JSON parsing.', [
                'backup_id' => $backupId,
                'manifest_key' => $key,
                'error' => $exception->getMessage(),
            ]);

            return null;
        } catch (Throwable) {
            throw new BackupFailure('storage', true);
        }

        return is_array($manifest) && $this->isValidManifest($manifest, $backupId) ? $manifest : null;
    }

    public function manifests(): array
    {
        try {
            $paths = $this->disk()->allFiles($this->basePrefix().'/manifests');
        } catch (Throwable) {
            throw new BackupFailure('storage', true);
        }

        $manifests = [];

        foreach ($paths as $path) {
            $backupId = basename($path, '.json');
            $manifest = $this->manifest($backupId);

            if ($manifest !== null) {
                $manifests[] = $manifest;
            }
        }

        return $manifests;
    }

    public function hasVerifiedBackupForDay(CarbonImmutable $day): bool
    {
        $disk = $this->disk();

        foreach ($this->manifests() as $manifest) {
            if (CarbonImmutable::parse($manifest['completed_at'])->utc()->isSameDay($day)) {
                if ($this->archiveMatchesManifest($manifest, $disk)) {
                    return true;
                }
            }
        }

        return false;
    }

    public function downloadAndVerifyArchive(array $manifest, string $destinationPath): void
    {
        $source = null;
        $destination = fopen($destinationPath, 'wb');

        if ($destination === false) {
            throw new BackupFailure('storage', false);
        }

        if (! chmod($destinationPath, 0600)) {
            fclose($destination);

            throw new BackupFailure('filesystem', false);
        }

        try {
            $source = $this->disk(true)->readStream($manifest['artifact_key']);

            if ($source === false) {
                throw new BackupFailure('storage', true);
            }

            $context = hash_init('sha256');
            $bytes = 0;

            while (! feof($source)) {
                $chunk = fread($source, 1024 * 1024);

                if ($chunk === false) {
                    throw new BackupFailure('storage', true);
                }

                if ($chunk === '') {
                    if (feof($source)) {
                        break;
                    }

                    throw new BackupFailure('storage', true);
                }

                $written = fwrite($destination, $chunk);

                if ($written !== strlen($chunk)) {
                    throw new BackupFailure('storage', false);
                }

                hash_update($context, $chunk);
                $bytes += $written;
            }

            if (
                $bytes !== $manifest['size_bytes']
                || ! hash_equals($manifest['sha256'], hash_final($context))
            ) {
                throw new BackupFailure('checksum', false);
            }
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('storage', true);
        } finally {
            if (is_resource($source)) {
                fclose($source);
            }

            fclose($destination);
        }
    }

    public function prune(): void
    {
        $disk = $this->disk();
        $verified = $this->verifiedManifests();

        $newestBackupId = $verified[0]['backup_id'] ?? null;
        $retentionCutoff = CarbonImmutable::now('UTC')->subDays(config('backup.retention_days'));

        foreach ($verified as $manifest) {
            if (
                $manifest['backup_id'] === $newestBackupId
                || CarbonImmutable::parse($manifest['completed_at'])->utc()->greaterThanOrEqualTo($retentionCutoff)
            ) {
                continue;
            }

            try {
                $deleted = $disk->delete([
                    $manifest['artifact_key'],
                    $this->manifestKey($manifest['backup_id']),
                ]);
            } catch (Throwable) {
                throw new BackupFailure('retention', true);
            }

            if ($deleted === false) {
                throw new BackupFailure('retention', true);
            }
        }

        $this->pruneOrphanArchives($disk, CarbonImmutable::now('UTC')->subHours(config('backup.orphan_grace_hours')));
    }

    public function verifiedManifests(): array
    {
        $disk = $this->disk();
        $verified = [];

        foreach ($this->manifests() as $manifest) {
            if ($this->archiveMatchesManifest($manifest, $disk)) {
                $verified[] = $manifest;
            }
        }

        usort(
            $verified,
            fn (array $left, array $right): int => CarbonImmutable::parse($right['completed_at'])->utc()->getTimestamp()
                <=> CarbonImmutable::parse($left['completed_at'])->utc()->getTimestamp(),
        );

        return $verified;
    }

    private function isValidManifest(array $manifest, string $backupId): bool
    {
        $required = [
            'backup_id',
            'completed_at',
            'artifact_key',
            'sha256',
            'size_bytes',
            'source_environment',
            'schema_migration',
            'manifest_version',
            'encryption_algorithm',
            'encryption_key_id',
        ];

        foreach ($required as $field) {
            if (! array_key_exists($field, $manifest)) {
                return false;
            }
        }

        if (
            $manifest['backup_id'] !== $backupId
            || $manifest['artifact_key'] !== $this->archiveKey($backupId)
            || ! is_string($manifest['sha256'])
            || preg_match('/^[a-f0-9]{64}$/', $manifest['sha256']) !== 1
            || ! is_int($manifest['size_bytes'])
            || $manifest['size_bytes'] < 0
            || $manifest['manifest_version'] !== 1
            || $manifest['encryption_algorithm'] !== 'sodium_crypto_secretstream_xchacha20poly1305'
            || ! is_string($manifest['source_environment'])
            || $manifest['source_environment'] === ''
            || ! is_string($manifest['schema_migration'])
            || $manifest['schema_migration'] === ''
            || ! is_string($manifest['encryption_key_id'])
            || $manifest['encryption_key_id'] === ''
            || ! is_string($manifest['completed_at'])
            || $manifest['completed_at'] === ''
            || preg_match('/(?:Z|\+00:00)$/', $manifest['completed_at']) !== 1
        ) {
            return false;
        }

        try {
            if (CarbonImmutable::parse($manifest['completed_at'])->utcOffset() !== 0) {
                return false;
            }
        } catch (Throwable) {
            return false;
        }

        return true;
    }

    private function basePrefix(): string
    {
        $prefix = trim((string) config('backup.prefix'), '/');
        $environment = (string) config('app.env');

        if (
            preg_match('/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/', $prefix) !== 1
            || preg_match('/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/', $environment) !== 1
        ) {
            throw new BackupFailure('configuration', false);
        }

        return $prefix.'/'.$environment;
    }

    private function pruneOrphanArchives(mixed $disk, CarbonImmutable $cutoff): void
    {
        try {
            $paths = $disk->allFiles($this->basePrefix().'/archives');

            foreach ($paths as $path) {
                if (preg_match('/\/archives\/([0-9a-f-]{36})\.dump\.enc$/i', $path, $matches) !== 1) {
                    continue;
                }

                $backupId = $matches[1];

                if ($disk->exists($this->manifestKey($backupId))) {
                    continue;
                }

                if (CarbonImmutable::createFromTimestamp($disk->lastModified($path), 'UTC')->greaterThanOrEqualTo($cutoff)) {
                    continue;
                }

                if ($disk->delete($path) === false) {
                    throw new BackupFailure('retention', true);
                }
            }
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('retention', true);
        }
    }

    private function disk(bool $restore = false): mixed
    {
        $diskName = config($restore ? 'backup.restore_disk' : 'backup.disk');
        $diskConfig = config("filesystems.disks.{$diskName}");
        R2Endpoint::validate(is_array($diskConfig) ? ($diskConfig['endpoint'] ?? null) : null);

        return Storage::disk($diskName);
    }

    /** @param resource $stream
     * @return array{int, string}
     */
    private function hashStream($stream): array
    {
        $context = hash_init('sha256');
        $bytes = 0;

        while (! feof($stream)) {
            $chunk = fread($stream, 1024 * 1024);

            if ($chunk === false) {
                throw new BackupFailure('storage', true);
            }

            if ($chunk === '') {
                if (feof($stream)) {
                    break;
                }

                throw new BackupFailure('storage', true);
            }

            hash_update($context, $chunk);
            $bytes += strlen($chunk);
        }

        return [$bytes, hash_final($context)];
    }

    private function archiveMatchesManifest(array $manifest, mixed $disk): bool
    {
        try {
            $cacheKey = 'database-backup:verified-etag:'.$manifest['backup_id'];
            $head = app(R2ObjectClient::class)->headObject($manifest['artifact_key']);

            if ($head === null || $head['size_bytes'] !== $manifest['size_bytes']) {
                Cache::forget($cacheKey);

                return false;
            }

            $cachedEtag = Cache::get($cacheKey);

            if (
                is_array($cachedEtag)
                && ($cachedEtag['sha256'] ?? null) === $manifest['sha256']
                && is_string($cachedEtag['etag'] ?? null)
                && hash_equals($cachedEtag['etag'], $head['etag'])
            ) {
                return true;
            }

            $stream = $disk->readStream($manifest['artifact_key']);

            if (! is_resource($stream)) {
                throw new BackupFailure('storage', true);
            }

            try {
                [$bytes, $digest] = $this->hashStream($stream);
            } finally {
                fclose($stream);
            }

            if ($bytes !== $manifest['size_bytes'] || ! hash_equals($manifest['sha256'], $digest)) {
                Cache::forget($cacheKey);

                return false;
            }

            $currentHead = app(R2ObjectClient::class)->headObject($manifest['artifact_key']);

            if (
                $currentHead === null
                || $currentHead['size_bytes'] !== $manifest['size_bytes']
                || ! hash_equals($head['etag'], $currentHead['etag'])
            ) {
                Cache::forget($cacheKey);

                return false;
            }

            Cache::put(
                $cacheKey,
                ['etag' => $currentHead['etag'], 'sha256' => $manifest['sha256']],
                now()->addDays(max(1, (int) config('backup.retention_days', 30) + 1)),
            );

            return true;
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('storage', true);
        }
    }
}
