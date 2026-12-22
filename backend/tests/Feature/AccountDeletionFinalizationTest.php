<?php

namespace Tests\Feature;

use App\Jobs\AccountDeletion\FinalizeAccountDeletion;
use App\Mail\AuthEmail;
use App\Models\AuthAuditEvent;
use App\Models\User;
use App\Services\AccountDeletionFinalizer;
use App\Services\AccountDeletionIntentStore;
use App\Services\AccountDeletionJobDispatcher;
use App\Services\AccountDeletionReconciler;
use App\Services\AccountDeletionRetryException;
use App\Services\AuthEmailService;
use App\Services\Backgrounds\BackgroundAssetService;
use App\Services\Backgrounds\BackgroundObjectStore;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Mockery;
use RuntimeException;
use Tests\TestCase;

class AccountDeletionFinalizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_finalizer_removes_media_and_user_then_records_and_queues_completion_ac_6_ac_8_ac_9(): void
    {
        Storage::fake('background_r2');
        Mail::fake();
        $user = User::factory()->create();
        $token = $user->createToken('web', ['account:delete'], now()->addDays(30));
        $assetId = (string) Str::uuid();
        $timestamp = now('UTC')->format('Y-m-d H:i:s.u');
        DB::table('background_assets')->insert([
            'id' => $assetId,
            'user_id' => $user->id,
            'title' => 'A background',
            'media_type' => 'image',
            'content_type' => 'image/png',
            'size_bytes' => 1024,
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
            'synced_at' => $timestamp,
            'deleted_at' => null,
        ]);
        DB::table('background_settings')->insert([
            'user_id' => $user->id,
            'active_background_id' => $assetId,
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
            'synced_at' => $timestamp,
        ]);
        $intent = $this->createIntent($user, CarbonImmutable::now('UTC')->subMinutes(11));
        $this->mockEmptyMedia($user->id);

        $this->finalizer()->finalize($user->id, $intent['requestUuid']);

        $this->assertDatabaseMissing('users', ['id' => $user->id]);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $token->accessToken->id]);
        $this->assertDatabaseMissing('background_assets', ['id' => $assetId]);
        $this->assertDatabaseMissing('background_settings', ['user_id' => $user->id]);
        $success = AuthAuditEvent::query()
            ->where('event', 'account_deletion')
            ->where('outcome', 'success')
            ->where('request_uuid', $intent['requestUuid'])
            ->firstOrFail();
        $this->assertNull($success->user_id);
        $this->assertSame('web', $success->client_label);
        $this->assertNotNull($this->intents()->find($user->id)['completedAt']);

        Mail::assertQueued(AuthEmail::class, function (AuthEmail $email) use ($success): bool {
            $this->assertInstanceOf(ShouldBeEncrypted::class, $email);

            return $email->purpose === 'account_deleted'
                && $email->auditEventId === $success->id
                && $email->actionUrl === null
                && str_contains($email->body, 'Encrypted recovery backups');
        });
    }

    public function test_finalizer_is_idempotent_and_does_not_queue_a_second_email_ac_7_ac_8_ac_9(): void
    {
        Storage::fake('background_r2');
        Mail::fake();
        $user = User::factory()->create();
        $intent = $this->createIntent($user, CarbonImmutable::now('UTC')->subMinutes(11));
        $this->mockEmptyMedia($user->id, times: 2);
        $finalizer = $this->finalizer();

        $finalizer->finalize($user->id, $intent['requestUuid']);
        $finalizer->finalize($user->id, $intent['requestUuid']);

        $this->assertSame(1, AuthAuditEvent::query()
            ->where('event', 'account_deletion')
            ->where('outcome', 'success')
            ->where('request_uuid', $intent['requestUuid'])
            ->count());
        Mail::assertQueued(AuthEmail::class, 1);
    }

    public function test_media_failure_keeps_the_account_pending_without_success_event_or_email_ac_6_ac_7(): void
    {
        Storage::fake('background_r2');
        Mail::fake();
        $user = User::factory()->create();
        $intent = $this->createIntent($user, CarbonImmutable::now('UTC')->subMinutes(11));
        $pendingPrefix = "pending/{$user->id}/";
        $assetPrefix = "assets/{$user->id}/";
        $pendingKey = $pendingPrefix.'asset/attempt';
        $objects = Mockery::mock(BackgroundObjectStore::class);
        $objects->shouldReceive('pendingPrefix')->once()->with($user->id)->andReturn($pendingPrefix);
        $objects->shouldReceive('assetsPrefix')->once()->with($user->id)->andReturn($assetPrefix);
        $objects->shouldReceive('objects')->with($pendingPrefix)->twice()->andReturn(
            [['key' => $pendingKey]],
            [['key' => $pendingKey]],
        );
        $objects->shouldReceive('objects')->with($assetPrefix)->once()->andReturn([]);
        $objects->shouldReceive('deleteKeys')->once()->with([$pendingKey]);

        try {
            (new AccountDeletionFinalizer(
                $this->intents(),
                new BackgroundAssetService($objects),
                new AuthEmailService,
            ))->finalize($user->id, $intent['requestUuid']);
            $this->fail('Finalization should stop while R2 still lists account media.');
        } catch (AccountDeletionRetryException) {
            $this->assertNotNull($user->fresh()->deletion_pending_at);
            $this->assertDatabaseHas('users', ['id' => $user->id]);
            $this->assertNull($this->intents()->find($user->id)['completedAt']);
            $this->assertDatabaseMissing('auth_audit_events', [
                'event' => 'account_deletion',
                'outcome' => 'success',
                'request_uuid' => $intent['requestUuid'],
            ]);
            Mail::assertNothingQueued();
        }
    }

    public function test_completion_queue_failure_keeps_the_pending_account_for_retry_ac_7_ac_9(): void
    {
        Storage::fake('background_r2');
        $user = User::factory()->create();
        $intent = $this->createIntent($user, CarbonImmutable::now('UTC')->subMinutes(11));
        $this->mockEmptyMedia($user->id);
        $emailService = Mockery::mock(AuthEmailService::class);
        $emailService->shouldReceive('queueAccountDeleted')
            ->once()
            ->andThrow(new RuntimeException('Queue unavailable.'));

        try {
            (new AccountDeletionFinalizer(
                $this->intents(),
                app(BackgroundAssetService::class),
                $emailService,
            ))->finalize($user->id, $intent['requestUuid']);
            $this->fail('Finalization should be retried when the completion email cannot be queued.');
        } catch (AccountDeletionRetryException) {
            $this->assertDatabaseHas('users', ['id' => $user->id]);
            $this->assertNotNull($user->fresh()->deletion_pending_at);
            $this->assertDatabaseMissing('auth_audit_events', [
                'event' => 'account_deletion',
                'outcome' => 'success',
                'request_uuid' => $intent['requestUuid'],
            ]);
            $this->assertNull($this->intents()->find($user->id)['completedAt']);
        }
    }

    public function test_reconciler_repairs_an_intent_without_pending_state_and_revokes_all_tokens_ac_7(): void
    {
        Storage::fake('background_r2');
        Queue::fake();
        $user = User::factory()->create();
        $accessToken = $user->createToken('web', ['account:read'], now()->addDays(30));
        $refreshToken = $user->createToken('refresh:web', ['refresh'], now()->addDays(60));
        $intent = [
            'userId' => $user->id,
            'requestedAt' => CarbonImmutable::now('UTC')->subMinutes(11)->toIso8601String(),
            'requestUuid' => (string) Str::uuid(),
            'completedAt' => null,
        ];
        $this->intents()->write($intent);

        $result = (new AccountDeletionReconciler($this->intents(), new AccountDeletionJobDispatcher))
            ->reconcile();

        $this->assertSame(['queued' => 1, 'failed' => 0], $result);
        $this->assertNotNull($user->fresh()->deletion_pending_at);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $accessToken->accessToken->id]);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $refreshToken->accessToken->id]);
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'account_deletion',
            'outcome' => 'accepted',
            'request_uuid' => $intent['requestUuid'],
        ]);
        Queue::assertPushed(FinalizeAccountDeletion::class, 1);
    }

    private function createIntent(User $user, CarbonImmutable $requestedAt): array
    {
        $requestUuid = (string) Str::uuid();
        $user->forceFill(['deletion_pending_at' => $requestedAt])->save();
        AuthAuditEvent::query()->create([
            'event' => 'account_deletion',
            'outcome' => 'accepted',
            'user_id' => $user->id,
            'client_label' => 'web',
            'request_uuid' => $requestUuid,
            'created_at' => now('UTC'),
        ]);

        $intent = [
            'userId' => $user->id,
            'requestedAt' => $requestedAt->toIso8601String(),
            'requestUuid' => $requestUuid,
            'completedAt' => null,
        ];
        $this->intents()->write($intent);

        return $intent;
    }

    private function mockEmptyMedia(int $userId, int $times = 1): void
    {
        $pendingPrefix = "pending/{$userId}/";
        $assetPrefix = "assets/{$userId}/";
        $objects = Mockery::mock(BackgroundObjectStore::class);
        $objects->shouldReceive('pendingPrefix')->times($times)->with($userId)->andReturn($pendingPrefix);
        $objects->shouldReceive('assetsPrefix')->times($times)->with($userId)->andReturn($assetPrefix);
        $objects->shouldReceive('objects')->times($times * 2)->with($pendingPrefix)->andReturn([]);
        $objects->shouldReceive('objects')->times($times * 2)->with($assetPrefix)->andReturn([]);
        $objects->shouldReceive('deleteKeys')->times($times)->with([]);
        app()->instance(BackgroundAssetService::class, new BackgroundAssetService($objects));
    }

    private function finalizer(): AccountDeletionFinalizer
    {
        return new AccountDeletionFinalizer(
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
