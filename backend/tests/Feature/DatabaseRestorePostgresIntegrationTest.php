<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\AccountDeletionIntentStore;
use App\Services\AccountDeletionRestoreService;
use App\Services\AccountDeletionRetentionService;
use App\Services\Backgrounds\BackgroundAssetService;
use App\Services\Backgrounds\BackgroundObjectStore;
use App\Services\DatabaseBackup\BackupObjectStore;
use App\Services\DatabaseBackup\DatabaseRestoreService;
use App\Services\DatabaseBackup\PostgresConnectionInfo;
use App\Services\DatabaseBackup\R2ObjectClient;
use App\Services\DatabaseBackup\SecretStreamArchive;
use Carbon\CarbonImmutable;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Mockery;
use Symfony\Component\Process\Process;
use Tests\TestCase;
use Throwable;

class DatabaseRestorePostgresIntegrationTest extends TestCase
{
    private const USER_OBJECTS_SQL = "select count(*) as count from (select n.oid from pg_catalog.pg_namespace n where n.nspname not in ('pg_catalog', 'information_schema', 'public') and n.nspname not like 'pg_%' union all select c.oid from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f') union all select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' union all select t.oid from pg_catalog.pg_type t join pg_catalog.pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typtype <> 'p') as user_objects";


    private array $temporaryPaths = [];

    public function test_restores_a_disposable_postgresql_dump_with_account_suppression_and_retention_ac_8_ac_10_ac_11(): void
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
            'backup.deadline_seconds' => 90,
            'database.default' => 'pgsql_backup',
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
        Storage::fake('background_r2');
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
            [$user, $requestUuid] = $this->createDeletionFixture();
            $intentStore = new AccountDeletionIntentStore;
            $intent = $this->createDeletionIntent($intentStore, $user->id, $requestUuid);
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
                'schema_migration' => DB::connection('pgsql_backup')
                    ->table('migrations')
                    ->orderByDesc('id')
                    ->value('migration'),
                'manifest_version' => 1,
                'encryption_algorithm' => 'sodium_crypto_secretstream_xchacha20poly1305',
                'encryption_key_id' => 'integration-key-v1',
            ];

            $this->mockObjectStorage();
            $this->mockEmptyBackgroundMedia($user->id);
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

            $result = (new DatabaseRestoreService(
                new SecretStreamArchive,
                $objects,
                app(AccountDeletionRestoreService::class),
            ))
                ->restore($backupId);

            $this->assertSame($backupId, $result->backupId);
            $this->assertSame($sizeBytes, $result->sizeBytes);
            $this->assertSame(
                'restored value',
                DB::connection('pgsql_restore')->table('restore_integration_sentinel')->value('value'),
            );

            $restore = DB::connection('pgsql_restore');
            $this->assertDatabaseMissing('users', ['id' => $user->id], 'pgsql_restore');
            $this->assertDatabaseMissing('personal_access_tokens', ['tokenable_id' => $user->id], 'pgsql_restore');
            $this->assertDatabaseMissing('password_reset_tokens', ['email' => $user->email], 'pgsql_restore');
            $this->assertDatabaseMissing('sessions', ['user_id' => $user->id], 'pgsql_restore');
            $successEvent = $restore->table('auth_audit_events')
                ->where('event', 'account_deletion')
                ->where('outcome', 'success')
                ->where('request_uuid', $requestUuid)
                ->first();
            $this->assertNotNull($successEvent);
            $this->assertNull($successEvent->user_id);
            $this->assertSame('mobile', $successEvent->client_label);
            $this->assertSame(1, $restore->table('jobs')->count());
            $this->assertNull($intentStore->find($user->id)['completedAt']);

            DB::connection('pgsql_backup')->table('users')->where('id', $user->id)->delete();
            $completedAt = CarbonImmutable::now('UTC');
            $intentStore->completed($intent, $completedAt);
            $backups = Mockery::mock(BackupObjectStore::class);
            $backups->shouldReceive('verifiedManifests')->once()->andReturn([
                ['completed_at' => $completedAt->addSeconds(91)->toIso8601String()],
            ]);
            $retention = new AccountDeletionRetentionService($intentStore, $backups);

            $this->assertSame(1, $retention->prune());
            $this->assertNull($intentStore->find($user->id));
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
        $exitCode = Artisan::call('migrate', [
            '--database' => 'pgsql_backup',
            '--force' => true,
            '--no-interaction' => true,
        ]);
        $this->assertSame(0, $exitCode);

        $connection = DB::connection('pgsql_backup');
        $connection->statement('DROP INDEX IF EXISTS auth_audit_account_deletion_outcome_request_unique');
        Schema::connection('pgsql_backup')->table('users', function (Blueprint $table): void {
            $table->dropColumn('deletion_pending_at');
        });
        $connection->table('migrations')
            ->where('migration', '2026_12_14_164900_add_deletion_pending_at_to_users_table')
            ->delete();

        $connection->statement('create table restore_integration_sentinel (id text primary key, value text not null)');
        $connection->table('restore_integration_sentinel')->insert([
            'id' => 'source-row',
            'value' => 'restored value',
        ]);
    }

    private function createDeletionFixture(): array
    {
        $user = User::factory()->create([
            'name' => 'Restore integration account',
            'email' => 'restore-integration@example.test',
            'email_verified_at' => now('UTC'),
        ]);
        $connection = DB::connection('pgsql_backup');
        $requestUuid = (string) Str::uuid();
        $connection->table('personal_access_tokens')->insert([
            'tokenable_type' => User::class,
            'tokenable_id' => $user->id,
            'name' => 'mobile',
            'token' => hash('sha256', Str::random(40)),
            'abilities' => json_encode(['account:delete']),
            'created_at' => now('UTC'),
            'updated_at' => now('UTC'),
        ]);
        $connection->table('password_reset_tokens')->insert([
            'email' => $user->email,
            'token' => hash('sha256', Str::random(40)),
            'created_at' => now('UTC'),
        ]);
        $connection->table('sessions')->insert([
            'id' => (string) Str::uuid(),
            'user_id' => $user->id,
            'ip_address' => '127.0.0.1',
            'user_agent' => 'restore-integration-test',
            'payload' => 'restore-integration-session',
            'last_activity' => now()->timestamp,
        ]);
        $connection->table('auth_audit_events')->insert([
            'event' => 'account_deletion',
            'outcome' => 'accepted',
            'user_id' => $user->id,
            'client_label' => 'mobile',
            'request_uuid' => $requestUuid,
            'created_at' => now('UTC'),
        ]);

        return [$user, $requestUuid];
    }

    private function createDeletionIntent(AccountDeletionIntentStore $intents, int $userId, string $requestUuid): array
    {
        $intent = [
            'userId' => $userId,
            'requestedAt' => CarbonImmutable::now('UTC')->subMinutes(20)->toIso8601String(),
            'requestUuid' => $requestUuid,
            'completedAt' => null,
        ];
        $intents->write($intent);

        return $intent;
    }

    private function mockEmptyBackgroundMedia(int $userId): void
    {
        $pendingPrefix = "pending/{$userId}/";
        $assetPrefix = "assets/{$userId}/";
        $backgroundObjects = Mockery::mock(BackgroundObjectStore::class);
        $backgroundObjects->shouldReceive('pendingPrefix')->once()->with($userId)->andReturn($pendingPrefix);
        $backgroundObjects->shouldReceive('assetsPrefix')->once()->with($userId)->andReturn($assetPrefix);
        $backgroundObjects->shouldReceive('objects')->twice()->with($pendingPrefix)->andReturn([]);
        $backgroundObjects->shouldReceive('objects')->twice()->with($assetPrefix)->andReturn([]);
        $backgroundObjects->shouldReceive('deleteKeys')->once()->with([]);
        $this->app->instance(BackgroundAssetService::class, new BackgroundAssetService($backgroundObjects));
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

            foreach ($database->select("select tablename from pg_catalog.pg_tables where schemaname = 'public'") as $row) {
                $table = str_replace('"', '""', $row->tablename);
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
