<?php

namespace App\Services\Backgrounds;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class BackgroundAssetService
{
    public const MAX_ASSETS = 10;

    private const IMAGE_MAX_BYTES = 10_485_760;

    private const VIDEO_MAX_BYTES = 52_428_800;

    private const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

    private const VIDEO_TYPES = ['video/mp4', 'video/webm'];

    private const CLEANUP_PAGE_SIZE = 250;

    private const PENDING_CLEANUP_CURSOR = 'backgrounds:cleanup:pending-cursor';

    private const ASSET_CLEANUP_CURSOR = 'backgrounds:cleanup:asset-cursor';

    public function __construct(private BackgroundObjectStore $objects) {}

    public function issueUploadUrl(int $userId, string $assetId, string $contentType, int $sizeBytes): array
    {
        $this->assertSupportedSize($contentType, $sizeBytes);

        DB::transaction(function () use ($userId, $assetId): void {
            DB::table('users')->where('id', $userId)->lockForUpdate()->first();

            if (DB::table('background_assets')->where('id', $assetId)->exists()) {
                throw new BackgroundAssetException(409, 'This background ID has already been used.');
            }

            $this->assertCapacity($userId);
        });

        $attemptId = (string) Str::uuid();
        $signed = $this->objects->uploadUrl($userId, $assetId, $attemptId, $contentType);

        return [
            ...$signed,
            'uploadAttemptId' => $attemptId,
        ];
    }

    public function completeUpload(
        int $userId,
        string $assetId,
        string $attemptId,
        string $title,
        string $createdAt,
        string $updatedAt,
    ): array {
        $existing = DB::table('background_assets')->where('user_id', $userId)->where('id', $assetId)->first();
        if ($existing) {
            if ($existing->deleted_at !== null) {
                throw new BackgroundAssetException(409, 'A deleted background cannot be restored.');
            }

            return $this->completedResponse($this->rowToEntity((array) $existing), $userId, $assetId);
        }

        $verified = $this->objects->inspectPendingObject($userId, $assetId, $attemptId);
        if ($verified === null) {
            throw new BackgroundAssetException(404, 'Upload attempt not found.');
        }

        if (($verified['tooLarge'] ?? false) === true) {
            throw new BackgroundAssetException(422, 'Files must be no larger than 50 MiB.');
        }

        $contentType = $verified['contentType'] ?? null;
        $sizeBytes = (int) ($verified['sizeBytes'] ?? 0);
        if (! is_string($contentType)) {
            throw new BackgroundAssetException(422, 'The uploaded file type could not be verified.');
        }
        $this->assertSupportedSize($contentType, $sizeBytes);

        if (($verified['matchesStoredLength'] ?? false) !== true) {
            throw new BackgroundAssetException(422, 'The uploaded file could not be verified. Please select it again.');
        }

        if (in_array($contentType, self::IMAGE_TYPES, true)) {
            $width = $verified['width'] ?? null;
            $height = $verified['height'] ?? null;
            if (! is_int($width) || ! is_int($height) || $width < 1 || $height < 1 || $width * $height > 40_000_000) {
                throw new BackgroundAssetException(422, 'Images must be valid and no larger than 40 megapixels.');
            }
        }

        $this->objects->copyToFinal($userId, $assetId, $attemptId, $contentType);
        $this->objects->deletePendingObject($userId, $assetId, $attemptId);

        $createdAtValue = $this->normalizeTimestamp($createdAt);
        $updatedAtValue = $this->normalizeTimestamp($updatedAt);

        $row = DB::transaction(function () use (
            $userId,
            $assetId,
            $title,
            $contentType,
            $sizeBytes,
            $createdAtValue,
            $updatedAtValue,
        ): array {
            DB::table('users')->where('id', $userId)->lockForUpdate()->first();

            $existing = DB::table('background_assets')
                ->where('user_id', $userId)
                ->where('id', $assetId)
                ->lockForUpdate()
                ->first();

            if ($existing) {
                if ($existing->deleted_at !== null) {
                    throw new BackgroundAssetException(409, 'A deleted background cannot be restored.');
                }

                return (array) $existing;
            }

            $this->assertCapacity($userId);
            $versionTime = now()->utc();
            DB::table('sync_versions')->insert([
                'timestamp' => $versionTime->format('Y-m-d H:i:s.u'),
            ]);
            $syncedAt = $versionTime->copy()->addMicrosecond()->format('Y-m-d H:i:s.u');
            DB::table('background_assets')->insert([
                'id' => $assetId,
                'user_id' => $userId,
                'title' => $title,
                'media_type' => in_array($contentType, self::IMAGE_TYPES, true) ? 'image' : 'video',
                'content_type' => $contentType,
                'size_bytes' => $sizeBytes,
                'created_at' => $createdAtValue,
                'updated_at' => $updatedAtValue,
                'synced_at' => $syncedAt,
                'deleted_at' => null,
            ]);

            return (array) DB::table('background_assets')->where('user_id', $userId)->where('id', $assetId)->first();
        });

        return $this->completedResponse($this->rowToEntity($row), $userId, $assetId);
    }

    public function readUrl(int $userId, string $assetId): array
    {
        $exists = DB::table('background_assets')
            ->where('user_id', $userId)
            ->where('id', $assetId)
            ->whereNull('deleted_at')
            ->exists();

        if (! $exists) {
            throw new BackgroundAssetException(404, 'Background not found.');
        }

        return $this->objects->readUrl($userId, $assetId);
    }

    public function delete(int $userId, string $assetId, string $updatedAt, string $deletedAt): array
    {
        $asset = DB::table('background_assets')
            ->where('user_id', $userId)
            ->where('id', $assetId)
            ->first();

        if (! $asset) {
            throw new BackgroundAssetException(404, 'Background not found.');
        }

        if ($asset->deleted_at !== null) {
            return [
                'assetId' => $assetId,
                'deletedAt' => $this->toIso($asset->deleted_at),
                'backgroundSettings' => $this->currentSettings($userId),
            ];
        }

        $this->objects->deleteObject($userId, $assetId);
        $updatedAtValue = $this->normalizeTimestamp($updatedAt);
        $deletedAtValue = $this->normalizeTimestamp($deletedAt);

        $result = DB::transaction(function () use ($userId, $assetId, $updatedAtValue, $deletedAtValue): array {
            $asset = DB::table('background_assets')
                ->where('user_id', $userId)
                ->where('id', $assetId)
                ->lockForUpdate()
                ->first();

            if (! $asset) {
                throw new BackgroundAssetException(404, 'Background not found.');
            }

            $deletedAtResult = $asset->deleted_at ?? $deletedAtValue;
            if ($asset->deleted_at === null) {
                $versionTime = now()->utc();
                DB::table('sync_versions')->insert([
                    'timestamp' => $versionTime->format('Y-m-d H:i:s.u'),
                ]);
                $syncedAt = $versionTime->copy()->addMicrosecond()->format('Y-m-d H:i:s.u');
                $deletedAtResult = $deletedAtValue;
                DB::table('background_assets')->where('user_id', $userId)->where('id', $assetId)->update([
                    'updated_at' => $updatedAtValue,
                    'deleted_at' => $deletedAtValue,
                    'synced_at' => $syncedAt,
                ]);

                DB::table('background_settings')
                    ->where('user_id', $userId)
                    ->where('active_background_id', $assetId)
                    ->update([
                        'active_background_id' => null,
                        'updated_at' => $updatedAtValue,
                        'synced_at' => $syncedAt,
                    ]);
            }

            return [
                'assetId' => $assetId,
                'deletedAt' => $this->toIso($deletedAtResult),
                'backgroundSettings' => $this->currentSettings($userId),
            ];
        });

        return $result;
    }

    public function sweepUnreferencedObjects(): array
    {
        $cutoff = CarbonImmutable::now('UTC')->subHours(24);
        $pendingKeys = [];
        $pendingPage = $this->objects->page(
            'pending/',
            $this->cleanupCursor(self::PENDING_CLEANUP_CURSOR),
            self::CLEANUP_PAGE_SIZE,
        );
        foreach ($pendingPage['objects'] as $object) {
            if (($object['lastModified'] ?? null) instanceof CarbonImmutable && $object['lastModified']->lt($cutoff)) {
                $pendingKeys[] = $object['key'];
            }
        }
        if ($pendingKeys !== []) {
            $this->objects->deleteKeys($pendingKeys);
        }
        $this->advanceCleanupCursor(self::PENDING_CLEANUP_CURSOR, $pendingPage);

        $orphanedKeys = [];
        $assetPage = $this->objects->page(
            'assets/',
            $this->cleanupCursor(self::ASSET_CLEANUP_CURSOR),
            self::CLEANUP_PAGE_SIZE,
        );
        foreach ($assetPage['objects'] as $object) {
            $lastModified = $object['lastModified'] ?? null;
            if (! $lastModified instanceof CarbonImmutable || $lastModified->gte($cutoff)) {
                continue;
            }

            if (! preg_match('#^assets/(\d+)/([0-9a-f-]{36})$#i', $object['key'], $matches)) {
                continue;
            }

            $referenced = DB::table('background_assets')
                ->where('user_id', (int) $matches[1])
                ->where('id', $matches[2])
                ->whereNull('deleted_at')
                ->exists();

            if (! $referenced) {
                $orphanedKeys[] = $object['key'];
            }
        }
        if ($orphanedKeys !== []) {
            $this->objects->deleteKeys($orphanedKeys);
        }
        $this->advanceCleanupCursor(self::ASSET_CLEANUP_CURSOR, $assetPage);

        return ['pending' => count($pendingKeys), 'unreferenced' => count($orphanedKeys)];
    }

    public function purgeAccountMedia(int $userId): void
    {
        $this->purgeAccountObjects($userId);

        DB::transaction(function () use ($userId): void {
            DB::table('background_settings')->where('user_id', $userId)->delete();
            DB::table('background_assets')->where('user_id', $userId)->delete();
        });
    }

    public function purgeAccountObjects(int $userId): void
    {
        $keys = [];
        $prefixes = [$this->objects->pendingPrefix($userId), $this->objects->assetsPrefix($userId)];
        foreach ($prefixes as $prefix) {
            foreach ($this->objects->objects($prefix) as $object) {
                $keys[] = $object['key'];
                if (count($keys) === 1000) {
                    $this->objects->deleteKeys($keys);
                    $keys = [];
                }
            }
        }
        $this->objects->deleteKeys($keys);

        foreach ($prefixes as $prefix) {
            foreach ($this->objects->objects($prefix) as $_object) {
                throw new BackgroundStorageException('Background storage is temporarily unavailable.');
            }
        }
    }

    private function completedResponse(array $asset, int $userId, string $assetId): array
    {
        $preview = $this->objects->readUrl($userId, $assetId);

        return [
            'asset' => $asset,
            'previewUrl' => $preview['url'],
            'expiresAt' => $preview['expiresAt'],
        ];
    }

    private function assertSupportedSize(string $contentType, int $sizeBytes): void
    {
        if (in_array($contentType, self::IMAGE_TYPES, true)) {
            if ($sizeBytes < 1 || $sizeBytes > self::IMAGE_MAX_BYTES) {
                throw new BackgroundAssetException(422, 'Images must be no larger than 10 MiB.');
            }

            return;
        }

        if (in_array($contentType, self::VIDEO_TYPES, true)) {
            if ($sizeBytes < 1 || $sizeBytes > self::VIDEO_MAX_BYTES) {
                throw new BackgroundAssetException(422, 'Videos must be no larger than 50 MiB.');
            }

            return;
        }

        throw new BackgroundAssetException(422, 'Choose a JPEG, PNG, WebP, MP4, or WebM file.');
    }

    private function cleanupCursor(string $key): ?string
    {
        $cursor = Cache::get($key);

        return is_string($cursor) ? $cursor : null;
    }

    /** @param array{objects: array<int, array{key: string}>, hasMore: bool} $page */
    private function advanceCleanupCursor(string $key, array $page): void
    {
        $lastObject = $page['objects'][array_key_last($page['objects'])] ?? null;
        if (($page['hasMore'] ?? false) && is_string($lastObject['key'] ?? null)) {
            Cache::put($key, $lastObject['key'], now()->addWeek());

            return;
        }

        Cache::forget($key);
    }

    private function assertCapacity(int $userId): void
    {
        $count = DB::table('background_assets')
            ->where('user_id', $userId)
            ->whereNull('deleted_at')
            ->count();

        if ($count >= self::MAX_ASSETS) {
            throw new BackgroundAssetException(409, 'You can save up to ten backgrounds.');
        }
    }

    private function normalizeTimestamp(string $timestamp): string
    {
        return CarbonImmutable::parse($timestamp)->utc()->format('Y-m-d H:i:s.u');
    }

    private function rowToEntity(array $row): array
    {
        return [
            'id' => (string) $row['id'],
            'title' => (string) $row['title'],
            'mediaType' => (string) $row['media_type'],
            'contentType' => (string) $row['content_type'],
            'sizeBytes' => (int) $row['size_bytes'],
            'createdAt' => $this->toIso($row['created_at']),
            'updatedAt' => $this->toIso($row['updated_at']),
            'deletedAt' => $row['deleted_at'] === null ? null : $this->toIso($row['deleted_at']),
        ];
    }

    private function currentSettings(int $userId): ?array
    {
        $row = DB::table('background_settings')->where('user_id', $userId)->first();
        if (! $row) {
            return null;
        }

        return [
            'activeBackgroundId' => $row->active_background_id,
            'createdAt' => $this->toIso($row->created_at),
            'updatedAt' => $this->toIso($row->updated_at),
        ];
    }

    private function toIso(mixed $value): string
    {
        return CarbonImmutable::parse($value)->utc()->format('Y-m-d\TH:i:s.v\Z');
    }
}
