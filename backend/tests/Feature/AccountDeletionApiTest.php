<?php

namespace Tests\Feature;

use App\Jobs\AccountDeletion\FinalizeAccountDeletion;
use App\Models\AuthAuditEvent;
use App\Models\User;
use App\Services\AccountDeletionIntentStore;
use App\Services\AccountDeletionJobDispatcher;
use App\Services\AccountDeletionReconciler;
use App\Services\AccountDeletionStorageException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class AccountDeletionApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_account_owner_can_start_deletion_with_their_current_password_ac_1_ac_2_ac_4_ac_5(): void
    {
        Storage::fake('background_r2');
        Queue::fake();

        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $accessToken = $user->createToken('web', ['account:delete'], now()->addDays(30));
        $refreshToken = $user->createToken('refresh:web', ['refresh'], now()->addDays(60));
        $otherAccessToken = $user->createToken('mobile', ['account:read'], now()->addDays(30));
        $otherUserToken = $otherUser->createToken('web', ['account:read'], now()->addDays(30));
        DB::table('password_reset_tokens')->insert([
            'email' => $user->email,
            'token' => 'hashed-reset-token',
            'created_at' => now(),
        ]);
        DB::table('sessions')->insert([
            'id' => Str::uuid()->toString(),
            'user_id' => $user->id,
            'ip_address' => '127.0.0.1',
            'user_agent' => 'test',
            'payload' => 'session-payload',
            'last_activity' => now()->timestamp,
        ]);

        $response = $this->withToken($accessToken->plainTextToken)
            ->deleteJson('/api/account', [
                'password' => 'password',
                'user_id' => $otherUser->id,
                'email' => $otherUser->email,
            ])
            ->assertAccepted()
            ->assertJsonPath('success', true)
            ->assertJsonPath('message', 'Account deletion accepted.')
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.requestId', fn (string $requestId): bool => Str::isUuid($requestId));

        $requestId = $response->json('data.requestId');
        $intent = json_decode(Storage::disk('background_r2')->get("account-deletions/{$user->id}.json"), true);

        $this->assertSame($user->id, $intent['userId']);
        $this->assertSame($requestId, $intent['requestUuid']);
        $this->assertNull($intent['completedAt']);
        $this->assertNotNull($user->fresh()->deletion_pending_at);
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'account_deletion',
            'outcome' => 'accepted',
            'user_id' => $user->id,
            'request_uuid' => $requestId,
        ]);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $accessToken->accessToken->id]);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $refreshToken->accessToken->id]);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $otherAccessToken->accessToken->id]);
        $this->assertDatabaseHas('users', ['id' => $otherUser->id, 'deletion_pending_at' => null]);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $otherUserToken->accessToken->id]);
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $user->email]);
        $this->assertDatabaseMissing('sessions', ['user_id' => $user->id]);
        Queue::assertPushed(FinalizeAccountDeletion::class, fn (FinalizeAccountDeletion $job): bool => $job->userId === $user->id && $job->requestUuid === $requestId);
    }

    public function test_wrong_password_is_audited_without_creating_an_intent_ac_2_ac_8(): void
    {
        Storage::fake('background_r2');
        Queue::fake();
        $user = User::factory()->create();
        $accessToken = $user->createToken('web', ['account:delete'], now()->addDays(30));

        $this->withToken($accessToken->plainTextToken)
            ->deleteJson('/api/account', ['password' => 'incorrect'])
            ->assertForbidden()
            ->assertJsonPath('message', 'The current password is incorrect.');

        $this->assertNull($user->fresh()->deletion_pending_at);
        Storage::disk('background_r2')->assertMissing("account-deletions/{$user->id}.json");
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'account_deletion',
            'outcome' => 'failure',
            'user_id' => $user->id,
        ]);
        Queue::assertNothingPushed();
    }

    public function test_missing_or_malformed_password_is_rejected_before_writing_an_intent_ac_2(): void
    {
        Storage::fake('background_r2');
        $user = User::factory()->create();
        $accessToken = $user->createToken('web', ['account:delete'], now()->addDays(30));

        $this->withToken($accessToken->plainTextToken)
            ->deleteJson('/api/account')
            ->assertUnprocessable();
        $this->withToken($accessToken->plainTextToken)
            ->deleteJson('/api/account', ['password' => ['not', 'a', 'string']])
            ->assertUnprocessable();

        $this->assertNull($user->fresh()->deletion_pending_at);
        Storage::disk('background_r2')->assertMissing("account-deletions/{$user->id}.json");
        $this->assertDatabaseMissing('auth_audit_events', ['event' => 'account_deletion']);
    }

    public function test_missing_delete_ability_is_rejected_ac_1(): void
    {
        Storage::fake('background_r2');
        $user = User::factory()->create();
        $accessToken = $user->createToken('web', ['account:read'], now()->addDays(30));

        $this->withToken($accessToken->plainTextToken)
            ->deleteJson('/api/account', ['password' => 'password'])
            ->assertForbidden();

        $this->assertNull($user->fresh()->deletion_pending_at);
        Storage::disk('background_r2')->assertMissing("account-deletions/{$user->id}.json");
    }

    public function test_pending_delete_retry_reuses_request_id_without_another_job_or_audit_event_ac_5_ac_7(): void
    {
        Storage::fake('background_r2');
        Queue::fake();
        $user = User::factory()->create();
        $accessToken = $user->createToken('web', ['account:delete'], now()->addDays(30));
        $headers = ['Authorization' => 'Bearer '.$accessToken->plainTextToken];

        $first = $this->deleteJson('/api/account', ['password' => 'password'], $headers)
            ->assertAccepted();
        $requestId = $first->json('data.requestId');
        $this->deleteJson('/api/account', [], $headers)
            ->assertAccepted()
            ->assertJsonPath('data.requestId', $requestId);

        $this->assertSame(1, AuthAuditEvent::query()
            ->where('event', 'account_deletion')
            ->where('outcome', 'accepted')
            ->where('request_uuid', $requestId)
            ->count());
        Queue::assertPushed(FinalizeAccountDeletion::class, 1);
    }

    public function test_r2_write_failure_leaves_the_account_unchanged_and_returns_503_ac_4(): void
    {
        Queue::fake();
        $user = User::factory()->create();
        $accessToken = $user->createToken('web', ['account:delete'], now()->addDays(30));
        $this->mock(AccountDeletionIntentStore::class, function ($mock): void {
            $mock->shouldReceive('find')->once()->andReturnNull();
            $mock->shouldReceive('write')->once()->andThrow(new AccountDeletionStorageException('write'));
        });

        $this->withToken($accessToken->plainTextToken)
            ->deleteJson('/api/account', ['password' => 'password'])
            ->assertServiceUnavailable()
            ->assertJsonPath('success', false);

        $this->assertNull($user->fresh()->deletion_pending_at);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $accessToken->accessToken->id]);
        $this->assertDatabaseMissing('auth_audit_events', [
            'event' => 'account_deletion',
            'outcome' => 'accepted',
        ]);
        Queue::assertNothingPushed();
    }

    public function test_database_failure_after_intent_write_keeps_intent_for_reconciliation_ac_4_ac_7(): void
    {
        Storage::fake('background_r2');
        Queue::fake();
        $user = User::factory()->create();
        $accessToken = $user->createToken('web', ['account:delete'], now()->addDays(30));
        DB::unprepared(<<<'SQL'
CREATE TRIGGER fail_account_deletion_audit
BEFORE INSERT ON auth_audit_events
WHEN NEW.event = 'account_deletion' AND NEW.outcome = 'accepted'
BEGIN
    SELECT RAISE(FAIL, 'test database failure');
END
SQL);

        $this->withToken($accessToken->plainTextToken)
            ->deleteJson('/api/account', ['password' => 'password'])
            ->assertServiceUnavailable();

        $intentKey = "account-deletions/{$user->id}.json";
        Storage::disk('background_r2')->assertExists($intentKey);
        $this->assertNull($user->fresh()->deletion_pending_at);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $accessToken->accessToken->id]);
        Queue::assertNothingPushed();

        DB::unprepared('DROP TRIGGER fail_account_deletion_audit');
        $result = (new AccountDeletionReconciler(
            new AccountDeletionIntentStore,
            new AccountDeletionJobDispatcher,
        ))->reconcile();

        $this->assertSame(['queued' => 1, 'failed' => 0], $result);
        $this->assertNotNull($user->fresh()->deletion_pending_at);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $accessToken->accessToken->id]);
        Queue::assertPushed(FinalizeAccountDeletion::class, 1);
    }

    public function test_queue_failure_keeps_accepted_state_and_reconciler_requeues_work_ac_7(): void
    {
        Storage::fake('background_r2');
        Queue::fake();
        $user = User::factory()->create();
        $accessToken = $user->createToken('web', ['account:delete'], now()->addDays(30));
        $this->mock(AccountDeletionJobDispatcher::class, function ($mock): void {
            $mock->shouldReceive('dispatch')->once()->andReturnFalse();
        });

        $response = $this->withToken($accessToken->plainTextToken)
            ->deleteJson('/api/account', ['password' => 'password'])
            ->assertAccepted();

        $this->assertNotNull($user->fresh()->deletion_pending_at);
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'account_deletion',
            'outcome' => 'accepted',
            'request_uuid' => $response->json('data.requestId'),
        ]);

        $result = (new AccountDeletionReconciler(
            new AccountDeletionIntentStore,
            new AccountDeletionJobDispatcher,
        ))->reconcile();

        $this->assertSame(['queued' => 1, 'failed' => 0], $result);
        Queue::assertPushed(FinalizeAccountDeletion::class, 1);
    }

    public function test_audit_uniqueness_index_does_not_restrict_other_event_types_ac_8(): void
    {
        $requestUuid = (string) Str::uuid();
        $event = [
            'event' => 'login',
            'outcome' => 'success',
            'request_uuid' => $requestUuid,
            'created_at' => now(),
        ];
        DB::table('auth_audit_events')->insert([$event, $event]);

        $this->assertSame(2, AuthAuditEvent::query()
            ->where('event', 'login')
            ->where('request_uuid', $requestUuid)
            ->count());
    }

    public function test_pending_users_cannot_sign_in_refresh_or_read_account_data_ac_5(): void
    {
        $user = User::factory()->create();
        $user->forceFill(['deletion_pending_at' => now()])->save();
        $accessToken = $user->createToken('web', [
            'account:read', 'account:logout', 'account:delete', 'data:read', 'data:write',
        ], now()->addDays(30));
        $refreshToken = $user->createToken('refresh:mobile', ['refresh'], now()->addDays(60));

        $this->withToken($accessToken->plainTextToken)
            ->getJson('/api/user')
            ->assertForbidden()
            ->assertJsonPath('data', null);
        $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'password',
            'device_name' => 'web',
        ])->assertUnauthorized();
        $this->postJson('/api/refresh', ['refresh_token' => $refreshToken->plainTextToken])
            ->assertUnauthorized();
        $this->postJson('/api/forgot-password', ['email' => $user->email])
            ->assertOk();

        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $user->email]);
        $this->assertSame(1, User::query()->where('email', $user->email)->count());
    }

    public function test_deletion_password_checks_are_limited_to_five_per_minute_and_audited_ac_3_ac_8(): void
    {
        Storage::fake('background_r2');
        $user = User::factory()->create();
        $accessToken = $user->createToken('web', ['account:delete'], now()->addDays(30));
        $key = 'auth:account-deletion:'.hash_hmac(
            'sha256',
            serialize([$user->id, '127.0.0.1']),
            (string) config('app.key'),
        );
        RateLimiter::clear($key);

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->withToken($accessToken->plainTextToken)
                ->deleteJson('/api/account', ['password' => 'incorrect'])
                ->assertForbidden();
        }

        $this->withToken($accessToken->plainTextToken)
            ->deleteJson('/api/account', ['password' => 'incorrect'])
            ->assertTooManyRequests()
            ->assertHeader('Retry-After')
            ->assertJsonPath('data', null);

        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'rate_limit_rejected',
            'outcome' => 'rate_limited',
            'user_id' => $user->id,
            'client_label' => 'web',
        ]);
        $this->assertNull($user->fresh()->deletion_pending_at);
        Storage::disk('background_r2')->assertMissing("account-deletions/{$user->id}.json");
    }

    public function test_login_issues_delete_ability_only_on_access_tokens_ac_3(): void
    {
        $user = User::factory()->create();

        $response = $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'password',
            'device_name' => 'web',
        ])->assertOk();

        $accessToken = PersonalAccessToken::findToken($response->json('data.token'));
        $refreshToken = PersonalAccessToken::findToken($response->json('data.refresh_token'));

        $this->assertNotNull($accessToken);
        $this->assertTrue($accessToken->can('account:delete'));
        $this->assertNotNull($refreshToken);
        $this->assertSame(['refresh'], $refreshToken->abilities);
    }

    public function test_disabled_auth_api_gate_rejects_deletion_ac_1_ac_13(): void
    {
        config(['auth_api.enabled' => false]);
        $user = User::factory()->create();
        $accessToken = $user->createToken('web', ['account:delete'], now()->addDays(30));

        $this->withToken($accessToken->plainTextToken)
            ->deleteJson('/api/account', ['password' => 'password'])
            ->assertServiceUnavailable();

        $this->assertNull($user->fresh()->deletion_pending_at);
    }
}
