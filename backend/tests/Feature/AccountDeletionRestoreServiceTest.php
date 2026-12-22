<?php

namespace Tests\Feature;

use App\Mail\AuthEmail;
use App\Models\User;
use App\Services\AccountDeletionIntentStore;
use App\Services\AccountDeletionRestoreService;
use App\Services\AuthEmailService;
use App\Services\Backgrounds\BackgroundAssetService;
use App\Services\Backgrounds\BackgroundObjectStore;
use App\Services\DatabaseBackup\BackupFailure;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Mockery;
use Tests\TestCase;

class AccountDeletionRestoreServiceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('background_r2');
        config(['database.connections.pgsql_restore' => array_merge(
            config('database.connections.sqlite'),
            ['database' => ':memory:'],
        )]);
        DB::purge('pgsql_restore');
        $this->assertSame(0, Artisan::call('migrate', [
            '--database' => 'pgsql_restore',
            '--force' => true,
            '--no-interaction' => true,
        ]));
    }

    public function test_restore_suppresses_user_and_queues_encrypted_email_in_target_database_ac_10(): void
    {
        $user = $this->createTargetUser();
        $intent = $this->createIntent($user->id);
        $this->mockEmptyMedia($user->id);

        $this->service()->applyToRestore();

        $connection = DB::connection('pgsql_restore');
        $this->assertDatabaseMissing('users', ['id' => $user->id], 'pgsql_restore');
        $this->assertDatabaseMissing('personal_access_tokens', ['tokenable_id' => $user->id], 'pgsql_restore');
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $user->email], 'pgsql_restore');
        $this->assertDatabaseMissing('sessions', ['user_id' => $user->id], 'pgsql_restore');
        $event = $connection->table('auth_audit_events')
            ->where('event', 'account_deletion')
            ->where('outcome', 'success')
            ->where('request_uuid', $intent['requestUuid'])
            ->first();
        $this->assertNotNull($event);
        $this->assertNull($event->user_id);
        $this->assertSame(1, $connection->table('jobs')->count());
        $this->assertDatabaseCount('jobs', 0);
        $this->assertNull($this->intents()->find($user->id)['completedAt']);

        $payload = json_decode($connection->table('jobs')->value('payload'), true);
        $this->assertSame(AuthEmail::class, $payload['displayName']);
        $this->assertStringNotContainsString($user->email, $payload['data']['command']);
        $workerJob = Queue::connection('database')->pop();
        $this->assertNotNull($workerJob);
        $this->assertSame('database', $workerJob->getConnectionName());
    }

    public function test_completed_intent_does_not_queue_another_email_during_restore_ac_10(): void
    {
        $user = $this->createTargetUser();
        $completedAt = CarbonImmutable::now('UTC')->subDay();
        $this->createIntent($user->id, $completedAt);
        $this->mockEmptyMedia($user->id);

        $this->service()->applyToRestore();

        $this->assertDatabaseMissing('users', ['id' => $user->id], 'pgsql_restore');
        $this->assertSame(0, DB::connection('pgsql_restore')->table('jobs')->count());
    }

    public function test_malformed_suppression_record_blocks_restore_ac_10(): void
    {
        Storage::disk('background_r2')->put('account-deletions/1.json', '{"userId":1}');

        try {
            $this->service()->applyToRestore();
            $this->fail('Restore must fail when an intent cannot be parsed.');
        } catch (BackupFailure $failure) {
            $this->assertSame('deletion_suppression', $failure->category);
        }
    }

    private function createTargetUser(): User
    {
        $user = new User;
        $user->setConnection('pgsql_restore');
        $user->forceFill([
            'name' => 'Restore account',
            'email' => 'restore-account@example.test',
            'password' => 'restore-password',
            'email_verified_at' => now('UTC'),
        ]);
        $user->save();

        $connection = DB::connection('pgsql_restore');
        $connection->table('personal_access_tokens')->insert([
            'tokenable_type' => User::class,
            'tokenable_id' => $user->id,
            'name' => 'web',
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
            'id' => Str::uuid()->toString(),
            'user_id' => $user->id,
            'ip_address' => '127.0.0.1',
            'user_agent' => 'restore-test',
            'payload' => 'restore-session',
            'last_activity' => now()->timestamp,
        ]);

        return $user;
    }

    private function createIntent(int $userId, ?CarbonImmutable $completedAt = null): array
    {
        $intent = [
            'userId' => $userId,
            'requestedAt' => CarbonImmutable::now('UTC')->subMinutes(20)->toIso8601String(),
            'requestUuid' => (string) Str::uuid(),
            'completedAt' => $completedAt?->toIso8601String(),
        ];
        $this->intents()->write($intent);

        return $intent;
    }

    private function mockEmptyMedia(int $userId): void
    {
        $pendingPrefix = "pending/{$userId}/";
        $assetPrefix = "assets/{$userId}/";
        $objects = Mockery::mock(BackgroundObjectStore::class);
        $objects->shouldReceive('pendingPrefix')->once()->with($userId)->andReturn($pendingPrefix);
        $objects->shouldReceive('assetsPrefix')->once()->with($userId)->andReturn($assetPrefix);
        $objects->shouldReceive('objects')->twice()->with($pendingPrefix)->andReturn([]);
        $objects->shouldReceive('objects')->twice()->with($assetPrefix)->andReturn([]);
        $objects->shouldReceive('deleteKeys')->once()->with([]);

        app()->instance(BackgroundAssetService::class, new BackgroundAssetService($objects));
    }

    private function service(): AccountDeletionRestoreService
    {
        return new AccountDeletionRestoreService(
            $this->intents(),
            app(BackgroundAssetService::class),
            new AuthEmailService,
        );
    }

    private function intents(): AccountDeletionIntentStore
    {
        return new AccountDeletionIntentStore;
    }
}
