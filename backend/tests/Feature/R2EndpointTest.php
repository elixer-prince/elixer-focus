<?php

namespace Tests\Feature;

use App\Services\DatabaseBackup\BackupFailure;
use App\Services\DatabaseBackup\BackupObjectStore;
use App\Services\DatabaseBackup\R2Endpoint;
use App\Services\DatabaseBackup\R2ObjectClient;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class R2EndpointTest extends TestCase
{
    public function test_writer_rejects_http_endpoint(): void
    {
        $this->configureWriter('http://127.0.0.1:1');

        try {
            (new R2ObjectClient)->putString('backup/manifest.json', '{}');
            $this->fail('An HTTP R2 endpoint was accepted.');
        } catch (BackupFailure $failure) {
            $this->assertSame('configuration', $failure->category);
            $this->assertFalse($failure->retryable);
        }
    }

    public function test_endpoint_validator_accepts_https_endpoint(): void
    {
        $this->assertSame(
            'https://r2.example.test',
            R2Endpoint::validate('https://r2.example.test'),
        );
    }

    public function test_endpoint_validator_rejects_malformed_and_non_https_urls(): void
    {
        // Covers AC-7: protect bucket-scoped R2 access credentials in transit.
        foreach ([null, 'not-a-url', 'ftp://r2.example.test', 'https:///missing-host'] as $endpoint) {
            try {
                R2Endpoint::validate($endpoint);
                $this->fail('An invalid R2 endpoint was accepted.');
            } catch (BackupFailure $failure) {
                $this->assertSame('configuration', $failure->category);
                $this->assertFalse($failure->retryable);
            }
        }
    }

    public function test_restore_disk_rejects_http_endpoint(): void
    {
        Storage::fake('backup_r2_restore');
        config([
            'backup.restore_disk' => 'backup_r2_restore',
            'filesystems.disks.backup_r2_restore.endpoint' => 'http://r2.example.test',
        ]);

        try {
            (new BackupObjectStore)->manifest((string) Str::uuid(), true);
            $this->fail('An HTTP R2 restore endpoint was accepted.');
        } catch (BackupFailure $failure) {
            $this->assertSame('configuration', $failure->category);
            $this->assertFalse($failure->retryable);
        }
    }

    public function test_restore_disk_accepts_https_endpoint(): void
    {
        Storage::fake('backup_r2_restore');
        config([
            'backup.restore_disk' => 'backup_r2_restore',
            'filesystems.disks.backup_r2_restore.endpoint' => 'https://r2.example.test',
        ]);

        $this->assertNull((new BackupObjectStore)->manifest((string) Str::uuid(), true));
    }

    private function configureWriter(string $endpoint): void
    {
        config([
            'filesystems.disks.backup_r2' => [
                'key' => 'test-access-key',
                'secret' => 'test-secret-key',
                'region' => 'auto',
                'bucket' => 'test-bucket',
                'endpoint' => $endpoint,
                'use_path_style_endpoint' => false,
            ],
        ]);
    }
}
