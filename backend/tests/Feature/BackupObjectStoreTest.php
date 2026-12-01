<?php

namespace Tests\Feature;

use App\Services\DatabaseBackup\BackupFailure;
use App\Services\DatabaseBackup\BackupObjectStore;
use App\Services\DatabaseBackup\R2ObjectClient;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Mockery;
use Tests\TestCase;

class BackupObjectStoreTest extends TestCase
{
    private BackupObjectStore $objects;

    protected function setUp(): void
    {
        parent::setUp();

        config(['backup.disk' => 'backup_r2', 'backup.prefix' => 'test-backups', 'app.env' => 'testing']);
        Storage::fake('backup_r2');
        $writer = Mockery::mock(R2ObjectClient::class);
        $writer->shouldReceive('putStream')->andReturnUsing(function (string $key, $stream): void {
            Storage::disk('backup_r2')->writeStream($key, $stream);
        });
        $writer->shouldReceive('putString')->andReturnUsing(function (string $key, string $contents): void {
            Storage::disk('backup_r2')->put($key, $contents);
        });
        $this->instance(R2ObjectClient::class, $writer);
        $this->objects = new BackupObjectStore;
    }

    public function test_r2_put_object_parameters_do_not_include_an_acl(): void
    {
        $arguments = R2ObjectClient::putObjectArguments('private-bucket', 'backup/archive', 'ciphertext');

        $this->assertSame(['Bucket', 'Key', 'Body'], array_keys($arguments));
        $this->assertArrayNotHasKey('ACL', $arguments);
    }

    public function test_archive_is_streamed_checked_and_manifest_is_published_separately(): void
    {
        $backupId = (string) Str::uuid();
        $archivePath = tempnam(sys_get_temp_dir(), 'backup-object-');
        file_put_contents($archivePath, 'encrypted archive');
        $key = $this->objects->archiveKey($backupId);
        $digest = hash_file('sha256', $archivePath);
        $size = filesize($archivePath);

        $this->objects->uploadArchive($key, $archivePath);
        $this->objects->verifyUploadedArchive($key, $size, $digest);

        $this->assertFalse(Storage::disk('backup_r2')->exists($this->objects->manifestKey($backupId)));

        $manifest = $this->manifest($backupId, $key, $digest, $size, CarbonImmutable::now('UTC'));
        $this->objects->publishManifest($manifest);

        $this->assertSame($manifest, $this->objects->manifest($backupId));
        $this->assertTrue($this->objects->hasVerifiedBackupForDay(CarbonImmutable::now('UTC')->startOfDay()));

        unlink($archivePath);
    }

    public function test_rejects_an_uploaded_object_whose_digest_does_not_match(): void
    {
        $backupId = (string) Str::uuid();
        $archivePath = tempnam(sys_get_temp_dir(), 'backup-object-');
        file_put_contents($archivePath, 'encrypted archive');
        $key = $this->objects->archiveKey($backupId);
        $digest = hash_file('sha256', $archivePath);
        $size = filesize($archivePath);
        $this->objects->uploadArchive($key, $archivePath);
        Storage::disk('backup_r2')->put($key, 'different archive');

        try {
            $this->objects->verifyUploadedArchive($key, $size, $digest);
            $this->fail('A mismatched uploaded archive was accepted.');
        } catch (BackupFailure $failure) {
            $this->assertSame('checksum', $failure->category);
        } finally {
            unlink($archivePath);
        }
    }

    public function test_retention_keeps_the_newest_verified_backup_and_removes_expired_older_objects(): void
    {
        $oldId = (string) Str::uuid();
        $newId = (string) Str::uuid();
        $oldAt = CarbonImmutable::now('UTC')->subDays(10);
        $newAt = CarbonImmutable::now('UTC');
        $old = $this->storeBackup($oldId, 'older archive', $oldAt);
        $new = $this->storeBackup($newId, 'newer archive', $newAt);

        $this->objects->prune();

        $this->assertFalse(Storage::disk('backup_r2')->exists($old['artifact_key']));
        $this->assertFalse(Storage::disk('backup_r2')->exists($this->objects->manifestKey($oldId)));
        $this->assertTrue(Storage::disk('backup_r2')->exists($new['artifact_key']));
        $this->assertTrue(Storage::disk('backup_r2')->exists($this->objects->manifestKey($newId)));
    }

    public function test_prune_removes_only_orphans_older_than_the_grace_period(): void
    {
        $this->storeBackup(
            (string) Str::uuid(),
            'verified archive',
            CarbonImmutable::now('UTC'),
        );

        $oldOrphan = $this->objects->archiveKey((string) Str::uuid());
        $recentOrphan = $this->objects->archiveKey((string) Str::uuid());
        Storage::disk('backup_r2')->put($oldOrphan, 'old orphan');
        Storage::disk('backup_r2')->put($recentOrphan, 'recent orphan');
        touch(Storage::disk('backup_r2')->path($oldOrphan), time() - (25 * 60 * 60));

        $this->objects->prune();

        $this->assertFalse(Storage::disk('backup_r2')->exists($oldOrphan));
        $this->assertTrue(Storage::disk('backup_r2')->exists($recentOrphan));
    }

    public function test_manifest_with_non_utc_completion_time_is_not_valid(): void
    {
        $backupId = (string) Str::uuid();
        $manifest = $this->manifest(
            $backupId,
            $this->objects->archiveKey($backupId),
            hash('sha256', 'archive'),
            7,
            CarbonImmutable::now('UTC'),
        );
        $manifest['completed_at'] = '2026-12-01T04:00:00+01:00';
        $this->objects->publishManifest($manifest);

        $this->assertNull($this->objects->manifest($backupId));
    }

    private function storeBackup(string $backupId, string $contents, CarbonImmutable $completedAt): array
    {
        $archivePath = tempnam(sys_get_temp_dir(), 'backup-object-');
        file_put_contents($archivePath, $contents);
        $key = $this->objects->archiveKey($backupId);
        $digest = hash_file('sha256', $archivePath);
        $size = filesize($archivePath);
        $this->objects->uploadArchive($key, $archivePath);
        $this->objects->verifyUploadedArchive($key, $size, $digest);
        $manifest = $this->manifest($backupId, $key, $digest, $size, $completedAt);
        $this->objects->publishManifest($manifest);
        unlink($archivePath);

        return $manifest;
    }

    private function manifest(
        string $backupId,
        string $artifactKey,
        string $digest,
        int $size,
        CarbonImmutable $completedAt,
    ): array {
        return [
            'backup_id' => $backupId,
            'completed_at' => $completedAt->toIso8601String(),
            'artifact_key' => $artifactKey,
            'sha256' => $digest,
            'size_bytes' => $size,
            'source_environment' => 'testing',
            'schema_migration' => '2026_12_01_000000_create_users_table',
            'manifest_version' => 1,
            'encryption_algorithm' => 'sodium_crypto_secretstream_xchacha20poly1305',
            'encryption_key_id' => 'key-v1',
        ];
    }
}
