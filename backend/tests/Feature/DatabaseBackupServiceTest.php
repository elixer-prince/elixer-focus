<?php

namespace Tests\Feature;

use App\Services\AccountDeletionRetentionService;
use App\Services\DatabaseBackup\BackupFailure;
use App\Services\DatabaseBackup\BackupObjectStore;
use App\Services\DatabaseBackup\DatabaseBackupService;
use App\Services\DatabaseBackup\SecretStreamArchive;
use Illuminate\Support\Facades\DB;
use Mockery;
use Tests\TestCase;

class DatabaseBackupServiceTest extends TestCase
{
    private array $temporaryPaths = [];

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'app.env' => 'testing',
            'backup.encryption_key' => base64_encode(str_repeat('b', SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_KEYBYTES)),
            'backup.encryption_key_id' => 'key-v1',
            'backup.pg_dump_binary' => $this->fakePgDump(),
            'backup.pg_restore_binary' => $this->fakePgRestore(),
            'database.connections.pgsql_backup.url' => 'postgresql://focus_backup:backup-secret@source.example.test/source?sslmode=require',
            'database.connections.pgsql.url' => 'postgresql://runtime:runtime-secret@source.example.test/source?sslmode=require',
            'database.connections.pgsql_migrations.url' => 'postgresql://migration:migration-secret@source.example.test/source?sslmode=require',
        ]);
    }

    protected function tearDown(): void
    {
        foreach ($this->temporaryPaths as $path) {
            if (is_file($path)) {
                unlink($path);
            }
        }

        parent::tearDown();
    }

    public function test_publishes_manifest_only_after_archive_and_uploaded_object_are_verified_ac_2_ac_3(): void
    {
        $backupId = 'c2a00000-0000-4000-8000-000000000001';
        $artifactKey = 'test-backups/archives/'.$backupId.'.dump.enc';
        $uploadedPath = null;
        $uploadedSize = null;
        $uploadedDigest = null;
        $uploadedContents = null;
        $verifiedKey = null;
        $verifiedSize = null;
        $verifiedDigest = null;
        $events = [];
        $publishedManifest = null;
        $this->mockSourceMetadata(['2026_12_01_000000_create_users_table']);
        $objects = Mockery::mock(BackupObjectStore::class);
        $objects->shouldReceive('archiveKey')->once()->with($backupId)->andReturn($artifactKey);
        $objects->shouldReceive('uploadArchive')
            ->once()
            ->andReturnUsing(function (string $key, string $path) use (
                &$events,
                &$uploadedPath,
                &$uploadedSize,
                &$uploadedDigest,
                &$uploadedContents,
            ): void {
                $events[] = 'upload';
                $uploadedPath = $path;
                $uploadedSize = filesize($path);
                $uploadedDigest = hash_file('sha256', $path);
                $uploadedContents = file_get_contents($path);
            });
        $objects->shouldReceive('verifyUploadedArchive')
            ->once()
            ->andReturnUsing(function (string $key, int $size, string $digest) use (
                &$events,
                &$verifiedKey,
                &$verifiedSize,
                &$verifiedDigest,
            ): void {
                $events[] = 'verify';
                $verifiedKey = $key;
                $verifiedSize = $size;
                $verifiedDigest = $digest;
            });
        $objects->shouldReceive('publishManifest')
            ->once()
            ->andReturnUsing(function (array $manifest) use (&$events, &$publishedManifest): void {
                $events[] = 'manifest';
                $publishedManifest = $manifest;
            });
        $objects->shouldReceive('prune')->once()->andReturnUsing(function () use (&$events): void {
            $events[] = 'prune';
        });
        $deletionRetention = Mockery::mock(AccountDeletionRetentionService::class);
        $deletionRetention->shouldReceive('prune')->once()->andReturnUsing(function () use (&$events): int {
            $events[] = 'deletion-prune';

            return 1;
        });

        $result = (new DatabaseBackupService(new SecretStreamArchive, $objects, $deletionRetention))
            ->createBackup($backupId, hrtime(true) + 90_000_000_000);

        $this->assertSame($backupId, $result->backupId);
        $this->assertSame(['upload', 'verify', 'manifest', 'prune', 'deletion-prune'], $events);
        $this->assertSame($artifactKey, $verifiedKey);
        $this->assertSame($uploadedSize, $verifiedSize);
        $this->assertSame($uploadedDigest, $verifiedDigest);
        $this->assertSame($backupId, $publishedManifest['backup_id']);
        $this->assertSame($artifactKey, $publishedManifest['artifact_key']);
        $this->assertSame('2026_12_01_000000_create_users_table', $publishedManifest['schema_migration']);
        $this->assertSame('key-v1', $publishedManifest['encryption_key_id']);
        $this->assertSame(1, $publishedManifest['manifest_version']);
        $this->assertSame($uploadedDigest, $publishedManifest['sha256']);
        $this->assertSame($uploadedSize, $publishedManifest['size_bytes']);
        $this->assertNotSame('custom archive fixture', $uploadedContents);
        $this->assertSame($uploadedSize, $result->sizeBytes);
    }

    public function test_does_not_upload_or_publish_when_custom_archive_validation_fails_ac_2_ac_3(): void
    {
        config(['backup.pg_restore_binary' => $this->fakePgRestore(16, 9)]);
        $this->mockSourceMetadata(['2026_12_01_000000_create_users_table'], 1);
        $objects = Mockery::mock(BackupObjectStore::class);
        $objects->shouldNotReceive('archiveKey');
        $objects->shouldNotReceive('uploadArchive');
        $objects->shouldNotReceive('verifyUploadedArchive');
        $objects->shouldNotReceive('publishManifest');
        $objects->shouldNotReceive('prune');

        $this->assertBackupFailure(
            fn () => (new DatabaseBackupService(new SecretStreamArchive, $objects, $this->mockDeletionRetention()))
                ->createBackup('c2a00000-0000-4000-8000-000000000002', hrtime(true) + 90_000_000_000),
            'archive_validation',
        );
    }

    public function test_does_not_publish_when_uploaded_archive_verification_fails_ac_3_ac_6(): void
    {
        $backupId = 'c2a00000-0000-4000-8000-000000000003';
        $artifactKey = 'test-backups/archives/'.$backupId.'.dump.enc';
        $this->mockSourceMetadata(['2026_12_01_000000_create_users_table']);
        $objects = Mockery::mock(BackupObjectStore::class);
        $objects->shouldReceive('archiveKey')->once()->with($backupId)->andReturn($artifactKey);
        $objects->shouldReceive('uploadArchive')->once()->with($artifactKey, Mockery::type('string'));
        $objects->shouldReceive('verifyUploadedArchive')
            ->once()
            ->andThrow(new BackupFailure('checksum', false));
        $objects->shouldNotReceive('publishManifest');
        $objects->shouldNotReceive('prune');

        $this->assertBackupFailure(
            fn () => (new DatabaseBackupService(new SecretStreamArchive, $objects, $this->mockDeletionRetention()))
                ->createBackup($backupId, hrtime(true) + 90_000_000_000),
            'checksum',
        );
    }

    public function test_does_not_publish_if_source_schema_changes_during_the_dump_ac_1_ac_3(): void
    {
        $this->mockSourceMetadata([
            '2026_12_01_000000_create_users_table',
            '2026_12_02_000000_add_profile_table',
        ]);
        $objects = Mockery::mock(BackupObjectStore::class);
        $objects->shouldNotReceive('archiveKey');
        $objects->shouldNotReceive('uploadArchive');
        $objects->shouldNotReceive('publishManifest');

        $this->assertBackupFailure(
            fn () => (new DatabaseBackupService(new SecretStreamArchive, $objects, $this->mockDeletionRetention()))
                ->createBackup('c2a00000-0000-4000-8000-000000000004', hrtime(true) + 90_000_000_000),
            'database_changed',
        );
    }

    public function test_rejects_a_dump_client_with_a_different_server_major_version_ac_2(): void
    {
        config(['backup.pg_dump_binary' => $this->fakePgDump(15)]);
        $this->mockSourceMetadata(['2026_12_01_000000_create_users_table'], 1);
        $objects = Mockery::mock(BackupObjectStore::class);
        $objects->shouldNotReceive('archiveKey');
        $objects->shouldNotReceive('uploadArchive');
        $objects->shouldNotReceive('publishManifest');

        $this->assertBackupFailure(
            fn () => (new DatabaseBackupService(new SecretStreamArchive, $objects, $this->mockDeletionRetention()))
                ->createBackup('c2a00000-0000-4000-8000-000000000005', hrtime(true) + 90_000_000_000),
            'client_version',
        );
    }

    private function mockSourceMetadata(array $migrations, int $calls = 2): void
    {
        $connection = Mockery::mock();
        $connection->shouldReceive('selectOne')
            ->with("select current_setting('server_version_num') as version")
            ->times($calls)
            ->andReturn((object) ['version' => 160004]);
        $query = Mockery::mock();
        $query->shouldReceive('orderByDesc')->with('id')->times($calls)->andReturnSelf();
        $query->shouldReceive('value')->with('migration')->times($calls)->andReturn(...$migrations);
        $connection->shouldReceive('table')->with('migrations')->times($calls)->andReturn($query);
        DB::shouldReceive('connection')->with('pgsql_backup')->times($calls)->andReturn($connection);
    }

    private function assertBackupFailure(callable $operation, string $category): void
    {
        try {
            $operation();
            $this->fail('The backup operation unexpectedly succeeded.');
        } catch (BackupFailure $failure) {
            $this->assertSame($category, $failure->category);
        }
    }

    private function mockDeletionRetention(): AccountDeletionRetentionService
    {
        $retention = Mockery::mock(AccountDeletionRetentionService::class);
        $retention->shouldReceive('prune')->zeroOrMoreTimes();

        return $retention;
    }

    private function fakePgDump(int $major = 16): string
    {
        $script = <<<'SH'
#!/bin/sh
if [ "$1" = "--version" ]; then
    printf '%s\n' 'pg_dump (PostgreSQL) @@MAJOR@@.4'
    exit 0
fi
for argument in "$@"; do
    case "$argument" in
        --file=*) output="${argument#--file=}" ;;
    esac
done
printf '%s' 'custom archive fixture' > "$output"
SH;

        return $this->writeExecutable(str_replace('@@MAJOR@@', (string) $major, $script));
    }

    private function fakePgRestore(int $major = 16, int $listExitCode = 0): string
    {
        $script = <<<'SH'
#!/bin/sh
if [ "$1" = "--version" ]; then
    printf '%s\n' 'pg_restore (PostgreSQL) @@MAJOR@@.4'
    exit 0
fi
if [ "$1" = "--list" ]; then
    exit @@LIST_EXIT@@
fi
exit 0
SH;
        $script = str_replace(
            ['@@MAJOR@@', '@@LIST_EXIT@@'],
            [(string) $major, (string) $listExitCode],
            $script,
        );

        return $this->writeExecutable($script);
    }

    private function writeExecutable(string $contents): string
    {
        $path = tempnam(sys_get_temp_dir(), 'backup-process-');
        file_put_contents($path, $contents.PHP_EOL);
        chmod($path, 0700);
        $this->temporaryPaths[] = $path;

        return $path;
    }
}
