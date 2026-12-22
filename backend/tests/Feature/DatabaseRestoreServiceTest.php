<?php

namespace Tests\Feature;

use App\Services\AccountDeletionRestoreService;
use App\Services\DatabaseBackup\BackupFailure;
use App\Services\DatabaseBackup\BackupObjectStore;
use App\Services\DatabaseBackup\DatabaseRestoreService;
use App\Services\DatabaseBackup\SecretStreamArchive;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Mockery;
use Tests\TestCase;

class DatabaseRestoreServiceTest extends TestCase
{
    private const BACKUP_ID = 'c2a00000-0000-4000-8000-000000000010';

    private const MIGRATION = '2026_12_01_000000_create_users_table';

    private const LATEST_MIGRATION = '2026_12_14_164900_add_deletion_pending_at_to_users_table';

    private array $temporaryPaths = [];

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'backup.encryption_key' => base64_encode(str_repeat('r', SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_KEYBYTES)),
            'backup.encryption_key_id' => 'key-v1',
            'backup.restore_url' => 'postgresql://restore:restore-secret@restore.example.test/restore_target?sslmode=require',
            'backup.pg_restore_binary' => $this->fakePgRestore(),
            'backup.restore_deadline_seconds' => 10,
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

    public function test_rejects_a_missing_manifest_before_downloading_ac_8(): void
    {
        $objects = Mockery::mock(BackupObjectStore::class);
        $objects->shouldReceive('manifest')->once()->with(self::BACKUP_ID, true)->andReturnNull();
        $objects->shouldNotReceive('downloadAndVerifyArchive');

        $this->assertRestoreFailure($this->service($objects), 'manifest');
    }

    public function test_rejects_an_unavailable_key_version_before_downloading_ac_7_ac_8(): void
    {
        $manifest = $this->manifest(self::BACKUP_ID);
        $manifest['encryption_key_id'] = 'key-v0';
        $objects = Mockery::mock(BackupObjectStore::class);
        $objects->shouldReceive('manifest')->once()->with(self::BACKUP_ID, true)->andReturn($manifest);
        $objects->shouldNotReceive('downloadAndVerifyArchive');

        $this->assertRestoreFailure($this->service($objects), 'key_version');
    }

    public function test_stops_when_download_checksum_verification_fails_ac_3_ac_8(): void
    {
        $objects = $this->objectsFor(downloadFailure: new BackupFailure('checksum', false));
        DB::shouldReceive('purge')->once()->with('pgsql_restore');
        DB::shouldNotReceive('connection');

        $this->assertRestoreFailure($this->service($objects), 'checksum');
    }

    public function test_stops_before_target_checks_when_ciphertext_cannot_be_decrypted_ac_2_ac_8(): void
    {
        $objects = $this->objectsFor(ciphertext: 'not an encrypted archive');
        DB::shouldReceive('purge')->once()->with('pgsql_restore');
        DB::shouldNotReceive('connection');

        $this->assertRestoreFailure($this->service($objects), 'restore');
    }

    public function test_rejects_the_backup_source_as_a_restore_target_ac_8(): void
    {
        config(['backup.restore_url' => config('database.connections.pgsql_backup.url')]);
        DB::shouldReceive('purge')->once()->with('pgsql_restore');
        DB::shouldNotReceive('connection');

        $this->assertRestoreFailure($this->service($this->objectsFor()), 'restore_target');
    }

    public function test_rejects_the_runtime_source_as_a_restore_target_ac_8(): void
    {
        config(['backup.restore_url' => config('database.connections.pgsql.url')]);
        DB::shouldReceive('purge')->once()->with('pgsql_restore');
        DB::shouldNotReceive('connection');

        $this->assertRestoreFailure($this->service($this->objectsFor()), 'restore_target');
    }

    public function test_rejects_the_migration_source_as_a_restore_target_ac_8(): void
    {
        config(['backup.restore_url' => config('database.connections.pgsql_migrations.url')]);
        DB::shouldReceive('purge')->once()->with('pgsql_restore');
        DB::shouldNotReceive('connection');

        $this->assertRestoreFailure($this->service($this->objectsFor()), 'restore_target');
    }

    public function test_rejects_a_nonempty_restore_target_before_starting_pg_restore_ac_8(): void
    {
        $this->mockRestoreDatabase(objects: 1, connectionCalls: 1);

        $this->assertRestoreFailure($this->service($this->objectsFor()), 'restore_target');
    }

    public function test_rejects_a_pg_restore_client_with_a_different_server_major_version_ac_8(): void
    {
        config(['backup.pg_restore_binary' => $this->fakePgRestore(15)]);
        $this->mockRestoreDatabase(connectionCalls: 1);

        $this->assertRestoreFailure($this->service($this->objectsFor()), 'client_version');
    }

    public function test_rejects_an_archive_that_pg_restore_cannot_inspect_ac_2_ac_8(): void
    {
        config(['backup.pg_restore_binary' => $this->fakePgRestore(16, 8)]);
        $this->mockRestoreDatabase(connectionCalls: 1);

        $this->assertRestoreFailure($this->service($this->objectsFor()), 'archive_validation');
    }

    public function test_fails_when_pg_restore_cannot_restore_the_archive_ac_8_ac_10(): void
    {
        config(['backup.pg_restore_binary' => $this->fakePgRestore(16, 0, 7)]);
        $this->mockRestoreDatabase(connectionCalls: 1);

        $this->assertRestoreFailure($this->service($this->objectsFor()), 'restore');
    }

    public function test_fails_when_the_restored_database_smoke_query_is_not_ready_ac_8(): void
    {
        $this->mockRestoreDatabase(ready: false);

        $this->assertRestoreFailure($this->service($this->objectsFor()), 'smoke_check');
    }

    public function test_fails_when_a_required_application_table_is_missing_ac_8(): void
    {
        $this->mockRestoreDatabase(missingTable: 'users');

        $this->assertRestoreFailure($this->service($this->objectsFor()), 'smoke_check');
    }

    public function test_fails_when_the_restored_migration_marker_differs_from_the_manifest_ac_8(): void
    {
        $this->mockRestoreDatabase(migration: '2026_11_30_000000_old_schema');

        $this->assertRestoreFailure($this->service($this->objectsFor()), 'schema_migration');
    }

    public function test_fails_when_pending_restore_migrations_cannot_be_applied_ac_8(): void
    {
        $this->mockRestoreDatabase(migrationExitCode: 1);

        $this->assertRestoreFailure($this->service($this->objectsFor()), 'restore_migrations');
    }

    public function test_returns_success_only_after_restore_smoke_and_migration_checks_pass_ac_8(): void
    {
        $this->mockRestoreDatabase();
        $deletions = Mockery::mock(AccountDeletionRestoreService::class);
        $deletions->shouldReceive('applyToRestore')->once();
        $restore = new DatabaseRestoreService(new SecretStreamArchive, $this->objectsFor(), $deletions);

        $result = $restore->restore(self::BACKUP_ID);

        $this->assertSame(self::BACKUP_ID, $result->backupId);
        $this->assertSame(123, $result->sizeBytes);
    }

    private function service(BackupObjectStore $objects): DatabaseRestoreService
    {
        $deletions = Mockery::mock(AccountDeletionRestoreService::class);
        $deletions->shouldReceive('applyToRestore')->zeroOrMoreTimes();

        return new DatabaseRestoreService(new SecretStreamArchive, $objects, $deletions);
    }

    private function objectsFor(
        ?string $ciphertext = null,
        ?BackupFailure $downloadFailure = null,
        ?array $manifest = null,
    ): BackupObjectStore {
        $encrypted = $ciphertext ?? $this->encryptedArchive();
        $objects = Mockery::mock(BackupObjectStore::class);
        $objects->shouldReceive('manifest')
            ->once()
            ->with(self::BACKUP_ID, true)
            ->andReturn($manifest ?? $this->manifest(self::BACKUP_ID));
        $objects->shouldReceive('downloadAndVerifyArchive')
            ->once()
            ->withArgs(fn (array $backup, string $destination): bool => $backup['backup_id'] === self::BACKUP_ID
                && is_file($destination))
            ->andReturnUsing(function (array $backup, string $destination) use ($encrypted, $downloadFailure): void {
                if ($downloadFailure !== null) {
                    throw $downloadFailure;
                }

                file_put_contents($destination, $encrypted);
            });

        return $objects;
    }

    private function mockRestoreDatabase(
        int $objects = 0,
        bool $ready = true,
        string $migration = self::MIGRATION,
        ?string $missingTable = null,
        int $connectionCalls = 2,
        int $migrationExitCode = 0,
    ): void {
        $connection = Mockery::mock();
        $connection->shouldReceive('selectOne')->andReturnUsing(function (string $query) use ($objects, $ready): object {
            if (str_contains($query, 'server_version_num')) {
                return (object) ['version' => 160004];
            }

            if (str_contains($query, 'user_objects')) {
                return (object) ['count' => $objects];
            }

            return (object) ['ready' => $ready];
        });
        $query = Mockery::mock();
        $query->shouldReceive('orderByDesc')->with('id')->andReturnSelf();
        $query->shouldReceive('value')->with('migration')->andReturn($migration, self::LATEST_MIGRATION);
        $connection->shouldReceive('table')->with('migrations')->andReturn($query);
        DB::shouldReceive('connection')
            ->with('pgsql_restore')
            ->andReturn($connection);
        DB::shouldReceive('purge')->with('pgsql_restore')->twice();

        if ($connectionCalls === 2) {
            $schema = Mockery::mock();
            $connection->shouldReceive('getSchemaBuilder')->andReturn($schema);
            $schema->shouldReceive('hasTable')
                ->with(Mockery::type('string'))
                ->andReturnUsing(fn (string $table): bool => $table !== $missingTable);
            $schema->shouldReceive('hasColumn')
                ->with('users', 'deletion_pending_at')
                ->andReturn(true);
            if ($migration === self::MIGRATION) {
                Artisan::shouldReceive('call')
                    ->once()
                    ->with('migrate', [
                        '--database' => 'pgsql_restore',
                        '--force' => true,
                        '--no-interaction' => true,
                    ])
                    ->andReturn($migrationExitCode);
            } else {
                Artisan::shouldReceive('call')->never();
            }
        } else {
            Artisan::shouldReceive('call')->never();
        }
    }

    private function assertRestoreFailure(DatabaseRestoreService $restore, string $category): void
    {
        try {
            $restore->restore(self::BACKUP_ID);
            $this->fail('The restore operation unexpectedly succeeded.');
        } catch (BackupFailure $failure) {
            $this->assertSame($category, $failure->category);
        }
    }

    private function encryptedArchive(): string
    {
        $key = base64_decode(config('backup.encryption_key'), true);
        $plaintextPath = tempnam(sys_get_temp_dir(), 'restore-plain-');
        $ciphertextPath = tempnam(sys_get_temp_dir(), 'restore-cipher-');
        file_put_contents($plaintextPath, 'custom archive fixture');
        (new SecretStreamArchive)->encryptFile($plaintextPath, $ciphertextPath, $key);
        $contents = file_get_contents($ciphertextPath);
        $this->temporaryPaths[] = $plaintextPath;
        $this->temporaryPaths[] = $ciphertextPath;

        return $contents;
    }

    private function manifest(string $backupId): array
    {
        return [
            'backup_id' => $backupId,
            'completed_at' => '2026-12-01T00:00:00+00:00',
            'artifact_key' => 'test-backups/archives/'.$backupId.'.dump.enc',
            'sha256' => hash('sha256', 'encrypted archive'),
            'size_bytes' => 123,
            'source_environment' => 'testing',
            'schema_migration' => self::MIGRATION,
            'manifest_version' => 1,
            'encryption_algorithm' => 'sodium_crypto_secretstream_xchacha20poly1305',
            'encryption_key_id' => 'key-v1',
        ];
    }

    private function fakePgRestore(int $major = 16, int $listExitCode = 0, int $restoreExitCode = 0): string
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
exit @@RESTORE_EXIT@@
SH;
        $script = str_replace(
            ['@@MAJOR@@', '@@LIST_EXIT@@', '@@RESTORE_EXIT@@'],
            [(string) $major, (string) $listExitCode, (string) $restoreExitCode],
            $script,
        );

        $path = tempnam(sys_get_temp_dir(), 'restore-process-');
        file_put_contents($path, $script.PHP_EOL);
        chmod($path, 0700);
        $this->temporaryPaths[] = $path;

        return $path;
    }
}
