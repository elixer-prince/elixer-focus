<?php

namespace Tests\Feature;

use App\Mail\AuthEmail;
use App\Mail\AuthResendTransport;
use App\Models\AuthAuditEvent;
use App\Models\User;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\PendingMail;
use Illuminate\Mail\SendQueuedMailable;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Resend\Client as ResendClient;
use Resend\Contracts\Transporter;
use Resend\ValueObjects\Transporter\BaseUri;
use Resend\ValueObjects\Transporter\Headers as ResendHeaders;
use Resend\ValueObjects\Transporter\Payload;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mime\Email as SymfonyEmail;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_verification_email_text_preserves_signed_url_query_separators(): void
    {
        $url = 'http://localhost:8000/email/verify/1/'.str_repeat('a', 40)
            .'?expires='.now()->addDay()->timestamp.'&signature='.str_repeat('b', 64);

        (new AuthEmail(
            auditEventId: 1,
            recipientName: 'Taylor Example',
            purpose: 'verification',
            body: 'Use the secure link below to verify your email address.',
            actionUrl: $url,
            actionLabel: 'Verify email address',
            expiryText: '24 hours',
        ))->assertSeeInText($url);
    }

    public function test_signup_normalizes_email_hashes_password_and_queues_encrypted_verification(): void
    {
        Queue::fake();

        $this->postJson('/api/register', [
            'name' => 'Taylor Example',
            'email' => '  Taylor@Example.COM  ',
            'password' => 'long secure password',
            'password_confirmation' => 'long secure password',
        ])->assertAccepted()
            ->assertJson([
                'success' => true,
                'message' => 'Registration request received.',
                'data' => null,
            ]);

        $user = User::query()->where('email', 'taylor@example.com')->firstOrFail();

        $this->assertNull($user->email_verified_at);
        $this->assertTrue(Hash::check('long secure password', $user->password));
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'registration',
            'outcome' => 'accepted',
            'user_id' => $user->id,
        ]);
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'verification_email_request',
            'outcome' => 'accepted',
            'user_id' => $user->id,
        ]);
        $registrationEvent = AuthAuditEvent::query()
            ->where('event', 'registration')
            ->where('user_id', $user->id)
            ->firstOrFail();
        $this->assertTrue(Str::isUuid($registrationEvent->request_uuid));

        Queue::assertPushed(SendQueuedMailable::class, function (SendQueuedMailable $job): bool {
            return $job->mailable instanceof AuthEmail
                && $job->mailable instanceof ShouldBeEncrypted
                && str_starts_with($job->mailable->actionUrl, rtrim((string) config('auth_api.web_app_url'), '/').'/email/verify/')
                && $job->mailable->headers()->text['Idempotency-Key'] === 'auth-email/'.$job->mailable->auditEventId
                && $job->tries === 3
                && $job->backoff() === [60, 300];
        });
    }

    public function test_existing_unverified_signup_keeps_the_account_and_can_resend_after_cooldown(): void
    {
        Queue::fake();

        $payload = [
            'name' => 'Taylor Example',
            'email' => 'taylor@example.com',
            'password' => 'first secure password',
            'password_confirmation' => 'first secure password',
        ];

        $this->postJson('/api/register', $payload)->assertAccepted();
        $user = User::query()->where('email', 'taylor@example.com')->firstOrFail();

        $this->travel(61)->seconds();

        $this->postJson('/api/register', [
            ...$payload,
            'name' => 'Changed Name',
            'password' => 'second secure password',
            'password_confirmation' => 'second secure password',
        ])->assertAccepted();

        $this->assertSame(1, User::query()->where('email', 'taylor@example.com')->count());
        $this->assertSame('Taylor Example', $user->fresh()->name);
        $this->assertTrue(Hash::check('first secure password', $user->fresh()->password));
        Queue::assertPushed(SendQueuedMailable::class, 2);
    }

    public function test_existing_verified_signup_returns_the_same_generic_response_without_sending_email(): void
    {
        Queue::fake();
        $user = User::factory()->create(['email' => 'verified-signup@example.com']);

        $this->postJson('/api/register', [
            'name' => 'Different Name',
            'email' => ' VERIFIED-SIGNUP@EXAMPLE.COM ',
            'password' => 'different secure password',
            'password_confirmation' => 'different secure password',
        ])->assertAccepted()
            ->assertJsonPath('message', 'Registration request received.')
            ->assertJsonPath('data', null);

        $this->assertSame('verified-signup@example.com', $user->fresh()->email);
        $this->assertSame(1, User::query()->where('email', $user->email)->count());
        Queue::assertNothingPushed();
    }

    public function test_queue_insert_failure_rolls_back_registration_and_audit_events(): void
    {
        $pendingMail = \Mockery::mock(PendingMail::class);

        Mail::shouldReceive('to')
            ->once()
            ->with('queue-failure@example.com')
            ->andReturn($pendingMail);
        $pendingMail->shouldReceive('queue')
            ->once()
            ->with(\Mockery::type(AuthEmail::class))
            ->andThrow(new \RuntimeException('queue storage unavailable'));

        $this->postJson('/api/register', [
            'name' => 'Taylor Example',
            'email' => 'queue-failure@example.com',
            'password' => 'long secure password',
            'password_confirmation' => 'long secure password',
        ])->assertServerError()
            ->assertJsonPath('message', 'Server Error.');

        $this->assertDatabaseMissing('users', ['email' => 'queue-failure@example.com']);
        $this->assertDatabaseCount('auth_audit_events', 0);
    }

    public function test_verification_marks_user_and_redirects_to_the_fixed_web_origin(): void
    {
        $user = User::factory()->unverified()->create(['email' => 'verify@example.com']);
        $url = URL::temporarySignedRoute(
            'auth.email.verify',
            now()->addHours(24),
            ['id' => $user->id, 'hash' => sha1($user->email)],
            false,
        );

        $this->get($url)
            ->assertRedirect('http://localhost:5173/auth/login?verified=1&email=verify%40example.com');

        $this->assertNotNull($user->fresh()->email_verified_at);
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'verification',
            'outcome' => 'success',
            'user_id' => $user->id,
        ]);
    }

    public function test_invalid_verification_link_uses_generic_failure_redirect(): void
    {
        $user = User::factory()->unverified()->create(['email' => 'verify@example.com']);
        $url = URL::temporarySignedRoute(
            'auth.email.verify',
            now()->subMinute(),
            ['id' => $user->id, 'hash' => sha1($user->email)],
            false,
        );

        $this->get($url)->assertRedirect('http://localhost:5173/auth/login?verification=failed');
        $this->assertNull($user->fresh()->email_verified_at);
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'verification',
            'outcome' => 'failure',
        ]);
    }

    public function test_reopening_a_valid_link_for_a_verified_account_is_successful(): void
    {
        $user = User::factory()->create(['email' => 'already-verified@example.com']);
        $url = URL::temporarySignedRoute(
            'auth.email.verify',
            now()->addHours(24),
            ['id' => $user->id, 'hash' => sha1($user->email)],
            false,
        );

        $this->get($url)->assertRedirect('http://localhost:5173/auth/login?verified=1&email=already-verified%40example.com');
        $this->get($url)->assertRedirect('http://localhost:5173/auth/login?verified=1&email=already-verified%40example.com');

        $this->assertSame(2, AuthAuditEvent::query()
            ->where('event', 'verification')
            ->where('outcome', 'success')
            ->where('user_id', $user->id)
            ->count());
    }

    public function test_login_current_user_and_logout_only_revoke_the_current_token(): void
    {
        $user = User::factory()->create([
            'email' => 'login@example.com',
            'password' => 'test secure password',
        ]);
        $login = $this->postJson('/api/login', [
            'email' => ' LOGIN@EXAMPLE.COM ',
            'password' => 'test secure password',
            'device_name' => 'web',
        ])->assertOk()
            ->assertJsonPath('data.user.email', 'login@example.com')
            ->assertJsonMissingPath('data.user.password');

        $token = $login->json('data.token');
        $webToken = $user->tokens()->where('name', 'web')->firstOrFail();

        $this->assertSame($login->json('data.expires_at'), $webToken->expires_at->utc()->toISOString());
        $this->assertStringEndsWith('Z', $login->json('data.expires_at'));
        $this->assertSame(['account:read', 'account:logout', 'account:delete', 'data:read', 'data:write'], $webToken->abilities);

        $mobileLogin = $this->postJson('/api/login', [
            'email' => 'login@example.com',
            'password' => 'test secure password',
            'device_name' => 'mobile',
        ])->assertOk();
        $otherToken = $mobileLogin->json('data.token');
        $mobileToken = $user->tokens()->where('name', 'mobile')->firstOrFail();

        $this->assertSame($mobileLogin->json('data.expires_at'), $mobileToken->expires_at->utc()->toISOString());
        $this->assertSame(['account:read', 'account:logout', 'account:delete', 'data:read', 'data:write'], $mobileToken->abilities);

        foreach ([$webToken, $mobileToken] as $issuedToken) {
            $expectedExpiry = now()->addDays(30);
            $this->assertTrue(
                $issuedToken->expires_at->between($expectedExpiry->copy()->subMinute(), $expectedExpiry->copy()->addMinute()),
                'Token expiry should be 30 days after issuance.'
            );
        }

        $this->withToken($token)->getJson('/api/user')
            ->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.email', 'login@example.com')
            ->assertJsonMissingPath('data.password')
            ->assertJsonMissingPath('data.remember_token');

        $this->withToken($token)->postJson('/api/logout')
            ->assertOk()
            ->assertJsonPath('data', null);

        $this->assertDatabaseMissing('personal_access_tokens', [
            'tokenable_id' => $user->id,
            'name' => 'web',
        ]);
        // The paired refresh token for the signed out device is revoked too.
        $this->assertDatabaseMissing('personal_access_tokens', [
            'tokenable_id' => $user->id,
            'name' => 'refresh:web',
        ]);
        Auth::forgetGuards();
        $this->withToken($token)->getJson('/api/user')->assertUnauthorized();
        $this->withToken($otherToken)->getJson('/api/user')->assertOk();
        // Only the mobile access token and its refresh token remain.
        $this->assertSame(2, $user->tokens()->count());
    }

    public function test_refresh_rotates_the_refresh_token_and_issues_a_new_access_token(): void
    {
        $user = User::factory()->create([
            'email' => 'refresh@example.com',
            'password' => 'test secure password',
        ]);

        $login = $this->postJson('/api/login', [
            'email' => 'refresh@example.com',
            'password' => 'test secure password',
            'device_name' => 'mobile',
        ])->assertOk();

        $refreshToken = $login->json('data.refresh_token');
        $this->assertIsString($refreshToken);
        $this->assertStringEndsWith('Z', $login->json('data.refresh_expires_at'));

        $refresh = $this->postJson('/api/refresh', [
            'refresh_token' => $refreshToken,
        ])->assertOk();

        $newAccess = $refresh->json('data.token');
        $rotatedRefresh = $refresh->json('data.refresh_token');
        $this->assertIsString($newAccess);
        $this->assertNotSame($refreshToken, $rotatedRefresh);

        // The rotated refresh token works; the presented one is now revoked.
        Auth::forgetGuards();
        $this->withToken($newAccess)->getJson('/api/user')->assertOk();

        $this->postJson('/api/refresh', [
            'refresh_token' => $refreshToken,
        ])->assertUnauthorized();
    }

    public function test_refresh_rejects_a_non_refresh_token(): void
    {
        $user = User::factory()->create([
            'email' => 'not-refresh@example.com',
            'password' => 'test secure password',
        ]);

        $login = $this->postJson('/api/login', [
            'email' => 'not-refresh@example.com',
            'password' => 'test secure password',
            'device_name' => 'mobile',
        ])->assertOk();

        $this->postJson('/api/refresh', [
            'refresh_token' => $login->json('data.token'),
        ])->assertUnauthorized();
    }

    // covers: AC-1, AC-4
    public function test_current_user_returns_only_the_shared_identity_fields(): void
    {
        $user = User::factory()->create([
            'name' => 'Shared Identity',
            'email' => 'identity@example.com',
        ]);
        $token = $user->createToken('web', ['account:read', 'account:logout'])->plainTextToken;

        $identity = $this->withToken($token)->getJson('/api/user')
            ->assertOk()
            ->json('data');
        $keys = array_keys($identity);
        sort($keys);

        $this->assertSame(['email', 'email_verified_at', 'id', 'name'], $keys);
        $this->assertSame($user->id, $identity['id']);
        $this->assertSame('Shared Identity', $identity['name']);
        $this->assertSame('identity@example.com', $identity['email']);
        $this->assertNotNull($identity['email_verified_at']);
    }

    public function test_login_rejects_device_names_outside_the_contract(): void
    {
        User::factory()->create([
            'email' => 'device@example.com',
            'password' => 'test secure password',
        ]);

        $this->postJson('/api/login', [
            'email' => 'device@example.com',
            'password' => 'test secure password',
            'device_name' => 'ios',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['device_name']);

        $this->assertDatabaseMissing('personal_access_tokens', ['name' => 'ios']);
    }

    // covers: AC-8
    public function test_login_audit_events_use_device_name_for_success_and_failure(): void
    {
        $user = User::factory()->create([
            'email' => 'audit-login@example.com',
            'password' => 'test secure password',
        ]);

        $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'wrong secure password',
            'device_name' => 'mobile',
        ])->assertUnauthorized();

        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'login',
            'outcome' => 'failure',
            'client_label' => 'mobile',
        ]);

        $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'test secure password',
            'device_name' => 'mobile',
        ])->assertOk();

        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'login',
            'outcome' => 'success',
            'user_id' => $user->id,
            'client_label' => 'mobile',
        ]);

        $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'test secure password',
            'device_name' => 'web',
        ])->assertOk();

        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'login',
            'outcome' => 'success',
            'user_id' => $user->id,
            'client_label' => 'web',
        ]);
    }

    // covers: AC-8
    public function test_logout_audit_events_use_the_current_token_name(): void
    {
        $user = User::factory()->create();
        $webToken = $user->createToken('web', ['account:read', 'account:logout'])->plainTextToken;
        $mobileToken = $user->createToken('mobile', ['account:read', 'account:logout'])->plainTextToken;

        $this->withToken($mobileToken)->postJson('/api/logout')->assertOk();

        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'logout',
            'outcome' => 'success',
            'user_id' => $user->id,
            'client_label' => 'mobile',
        ]);
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'token_revocation',
            'outcome' => 'success',
            'user_id' => $user->id,
            'client_label' => 'mobile',
        ]);

        Auth::forgetGuards();
        $this->withToken($webToken)->postJson('/api/logout')->assertOk();

        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'logout',
            'outcome' => 'success',
            'user_id' => $user->id,
            'client_label' => 'web',
        ]);
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'token_revocation',
            'outcome' => 'success',
            'user_id' => $user->id,
            'client_label' => 'web',
        ]);
    }

    public function test_browser_session_authentication_routes_are_not_available(): void
    {
        $this->postJson('/api/session/login', [
            'email' => 'session@example.com',
            'password' => 'test secure password',
        ])->assertNotFound();

        $this->postJson('/api/session/logout')->assertNotFound();
    }

    public function test_unverified_and_invalid_login_attempts_are_rejected_without_leaking_identity(): void
    {
        $unverified = User::factory()->unverified()->create([
            'email' => 'pending@example.com',
            'password' => 'test secure password',
        ]);

        $this->postJson('/api/login', [
            'email' => $unverified->email,
            'password' => 'test secure password',
            'device_name' => 'web',
        ])->assertForbidden();

        $this->postJson('/api/login', [
            'email' => 'unknown@example.com',
            'password' => 'wrong password',
            'device_name' => 'web',
        ])->assertUnauthorized()
            ->assertJsonPath('message', 'Invalid credentials.');

        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'login',
            'outcome' => 'failure',
            'user_id' => null,
        ]);
        $this->assertNotContains('email', Schema::getColumnListing('auth_audit_events'));
    }

    public function test_auth_api_disabled_returns_generic_503_without_mutating_accounts(): void
    {
        config()->set('auth_api.enabled', false);

        $this->postJson('/api/register', [
            'name' => 'Taylor Example',
            'email' => 'disabled@example.com',
            'password' => 'long secure password',
            'password_confirmation' => 'long secure password',
        ])->assertStatus(503)
            ->assertJson([
                'success' => false,
                'message' => 'Authentication is temporarily unavailable.',
            ]);

        $this->postJson('/api/login', [
            'email' => 'disabled@example.com',
            'password' => 'long secure password',
            'device_name' => 'web',
        ])->assertStatus(503);

        $user = User::factory()->create();
        $token = $user->createToken('web', ['account:logout'])->plainTextToken;
        $this->withToken($token)->postJson('/api/logout')->assertStatus(503);

        $this->assertDatabaseMissing('users', ['email' => 'disabled@example.com']);
        $this->assertDatabaseCount('auth_audit_events', 0);
        $this->getJson('/api/health')->assertOk();
    }

    public function test_signup_rejects_passwords_outside_the_length_range(): void
    {
        $this->postJson('/api/register', [
            'name' => 'Taylor Example',
            'email' => 'short-password@example.com',
            'password' => 'short',
            'password_confirmation' => 'short',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);

        $this->assertDatabaseMissing('users', ['email' => 'short-password@example.com']);
    }

    public function test_signup_limit_is_applied_by_ip_and_audited(): void
    {
        Queue::fake();

        foreach (range(1, 3) as $index) {
            $this->postJson('/api/register', [
                'name' => 'Taylor Example',
                'email' => "signup{$index}@example.com",
                'password' => 'long secure password',
                'password_confirmation' => 'long secure password',
            ])->assertAccepted();
        }

        $this->postJson('/api/register', [
            'name' => 'Taylor Example',
            'email' => 'signup4@example.com',
            'password' => 'long secure password',
            'password_confirmation' => 'long secure password',
        ])->assertStatus(429)->assertHeader('Retry-After');

        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'rate_limit_rejected',
            'outcome' => 'rate_limited',
        ]);
        $this->assertDatabaseMissing('users', ['email' => 'signup4@example.com']);
    }

    public function test_rate_limited_email_requests_return_retry_after_and_audit_without_storing_email(): void
    {
        $payload = ['email' => 'unknown@example.com'];

        $this->postJson('/api/forgot-password', $payload)->assertOk();
        $this->postJson('/api/forgot-password', ['email' => ' UNKNOWN@EXAMPLE.COM '])
            ->assertStatus(429)
            ->assertHeader('Retry-After');

        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'password_reset_request',
            'outcome' => 'rate_limited',
            'user_id' => null,
        ]);
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'rate_limit_rejected',
            'outcome' => 'rate_limited',
        ]);
        $this->postJson('/api/email/verification-notification', ['email' => ' UNKNOWN@EXAMPLE.COM '])
            ->assertStatus(429)
            ->assertHeader('Retry-After');
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'verification_email_request',
            'outcome' => 'rate_limited',
        ]);
        $this->assertNotContains('email', Schema::getColumnListing('auth_audit_events'));
    }

    public function test_login_and_reset_attempts_are_limited_per_normalized_email_and_ip(): void
    {
        foreach (range(1, 5) as $attempt) {
            $this->postJson('/api/login', [
                'email' => 'limited@example.com',
                'password' => 'wrong password',
                'device_name' => 'web',
            ])->assertUnauthorized();
        }

        $this->postJson('/api/login', [
            'email' => ' LIMITED@EXAMPLE.COM ',
            'password' => 'wrong password',
            'device_name' => 'web',
        ])->assertStatus(429)->assertHeader('Retry-After');

        foreach (range(1, 5) as $attempt) {
            $this->postJson('/api/reset-password', [
                'email' => 'reset-limit@example.com',
                'token' => 'invalid-token',
                'password' => 'a long secure password',
                'password_confirmation' => 'a long secure password',
            ])->assertUnprocessable();
        }

        $this->postJson('/api/reset-password', [
            'email' => ' RESET-LIMIT@EXAMPLE.COM ',
            'token' => 'invalid-token',
            'password' => 'a long secure password',
            'password_confirmation' => 'a long secure password',
        ])->assertStatus(429)->assertHeader('Retry-After');
    }

    public function test_verification_resend_and_password_recovery_use_fixed_generic_responses(): void
    {
        Queue::fake();
        $unverified = User::factory()->unverified()->create(['email' => 'pending@example.com']);
        $verified = User::factory()->create(['email' => 'verified@example.com']);

        $verificationMessages = collect([
            $this->postJson('/api/email/verification-notification', ['email' => 'missing@example.com']),
            $this->postJson('/api/email/verification-notification', ['email' => $unverified->email]),
            $this->postJson('/api/email/verification-notification', ['email' => $verified->email]),
        ]);

        $verificationMessages->each(fn ($response) => $response
            ->assertOk()
            ->assertJsonPath('message', 'If the account is eligible, a message will be sent.'));

        $this->travel(61)->seconds();

        $recoveryMessages = collect([
            $this->postJson('/api/forgot-password', ['email' => 'absent@example.com']),
            $this->postJson('/api/forgot-password', ['email' => $unverified->email]),
            $this->postJson('/api/forgot-password', ['email' => $verified->email]),
        ]);

        $recoveryMessages->each(fn ($response) => $response
            ->assertOk()
            ->assertJsonPath('message', 'If an eligible account exists, reset instructions will be sent.'));

        Queue::assertPushed(SendQueuedMailable::class, 2);
    }

    public function test_password_recovery_is_generic_and_reset_revokes_all_tokens(): void
    {
        Queue::fake();
        $user = User::factory()->create([
            'email' => 'reset@example.com',
            'password' => 'old secure password',
        ]);
        $user->createToken('web', ['account:read', 'account:logout']);
        $user->createToken('mobile', ['account:read', 'account:logout']);
        $otherUser = User::factory()->create();
        DB::table('sessions')->insert([
            [
                'id' => 'active-reset-session',
                'user_id' => $user->id,
                'payload' => 'active session payload',
                'last_activity' => now()->timestamp,
            ],
            [
                'id' => 'other-user-session',
                'user_id' => $otherUser->id,
                'payload' => 'other session payload',
                'last_activity' => now()->timestamp,
            ],
        ]);

        $this->postJson('/api/forgot-password', ['email' => $user->email])
            ->assertOk()
            ->assertJsonPath('message', 'If an eligible account exists, reset instructions will be sent.');

        $resetToken = null;

        Queue::assertPushed(SendQueuedMailable::class, function (SendQueuedMailable $job) use (&$resetToken): bool {
            if (! $job->mailable instanceof AuthEmail || $job->mailable->purpose !== 'password_reset') {
                return false;
            }

            parse_str((string) parse_url($job->mailable->actionUrl, PHP_URL_QUERY), $query);
            $resetToken = $query['token'] ?? null;

            return is_string($resetToken)
                && str_starts_with(
                    $job->mailable->actionUrl,
                    rtrim((string) config('auth_api.web_app_url'), '/').'/auth/reset-password?'
                )
                && $job->mailable instanceof ShouldBeEncrypted;
        });

        $this->assertNotEmpty($resetToken);

        $this->postJson('/api/reset-password', [
            'email' => $user->email,
            'token' => $resetToken,
            'password' => 'new secure password',
            'password_confirmation' => 'new secure password',
        ])->assertOk()
            ->assertJsonPath('data', null);

        $this->assertTrue(Hash::check('new secure password', $user->fresh()->password));
        $this->assertSame(0, $user->tokens()->count());
        $this->assertDatabaseMissing('sessions', ['id' => 'active-reset-session']);
        $this->assertDatabaseHas('sessions', ['id' => 'other-user-session']);
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $user->email]);
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'token_revocation',
            'outcome' => 'success',
            'user_id' => $user->id,
        ]);
        Queue::assertPushed(SendQueuedMailable::class, function (SendQueuedMailable $job): bool {
            return $job->mailable instanceof AuthEmail
                && $job->mailable->purpose === 'password_changed'
                && $job->mailable instanceof ShouldBeEncrypted;
        });
    }

    public function test_invalid_reset_token_returns_422_and_is_audited_as_failure(): void
    {
        $user = User::factory()->create(['email' => 'reset@example.com']);

        $this->postJson('/api/reset-password', [
            'email' => $user->email,
            'token' => 'not-a-valid-token',
            'password' => 'new secure password',
            'password_confirmation' => 'new secure password',
        ])->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonPath('errors.email.0', 'The password reset token is invalid or expired.');

        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'password_reset',
            'outcome' => 'failure',
            'user_id' => $user->id,
        ]);
    }

    public function test_password_reset_tokens_expire_after_60_minutes(): void
    {
        $user = User::factory()->create(['email' => 'expired-reset@example.com']);
        $token = Password::broker()->createToken($user);

        $this->travel(61)->minutes();

        $this->postJson('/api/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'a long secure password',
            'password_confirmation' => 'a long secure password',
        ])->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'The password reset token is invalid or expired.');

        $this->assertFalse(Hash::check('a long secure password', $user->fresh()->password));
    }

    public function test_expired_tokens_are_rejected_and_insufficient_abilities_return_403(): void
    {
        $user = User::factory()->create();
        $logoutOnlyToken = $user->createToken('web', ['account:logout'])->plainTextToken;

        $this->withToken($logoutOnlyToken)->getJson('/api/user')
            ->assertForbidden()
            ->assertJsonPath('success', false);

        Auth::forgetGuards();
        $expiredToken = $user->createToken('mobile', ['account:read'], now()->subMinute())->plainTextToken;

        $this->withToken($expiredToken)->getJson('/api/user')->assertUnauthorized();
    }

    public function test_resend_transport_passes_the_stable_key_to_resend_request_headers(): void
    {
        $transporter = new class implements Transporter
        {
            public array $requestHeaders = [];

            public function request(Payload $payload): array
            {
                $request = $payload->toRequest(
                    BaseUri::from('api.resend.com'),
                    new ResendHeaders(['Authorization' => 'Bearer test-key']),
                );
                $this->requestHeaders[] = $request->getHeaders();

                return ['id' => 'resend-message-id'];
            }
        };

        $transport = new AuthResendTransport(new ResendClient($transporter));
        $email = (new SymfonyEmail)
            ->from('hello@example.com')
            ->to('user@example.com')
            ->subject('Test message')
            ->text('Test message body');
        $email->getHeaders()->addTextHeader('Idempotency-Key', 'auth-email/123');

        $transport->send($email);
        $transport->send($email);

        $this->assertSame('auth-email/123', $transporter->requestHeaders[0]['Idempotency-Key'][0]);
        $this->assertSame('auth-email/123', $transporter->requestHeaders[1]['Idempotency-Key'][0]);
    }

    public function test_resend_mailer_uses_the_backend_secret_and_three_attempt_worker_setting(): void
    {
        $this->assertSame('test-key', config('services.resend.key'));
        $this->assertInstanceOf(AuthResendTransport::class, Mail::mailer('resend')->getSymfonyTransport());

        $composer = json_decode(file_get_contents(base_path('composer.json')), true, flags: JSON_THROW_ON_ERROR);
        $this->assertStringContainsString('--tries=3', $composer['scripts']['dev'][1]);
    }

    public function test_auth_email_failure_logging_excludes_provider_message_and_secrets(): void
    {
        Log::shouldReceive('warning')
            ->once()
            ->with('Auth email delivery failed.', [
                'audit_event_id' => 42,
                'provider_error_code' => 429,
            ]);

        $email = new AuthEmail(42, 'Taylor', 'password_reset', 'Reset your password.', null, null, null);
        $email->failed(new TransportException('provider error contains secret reset token', 429));
    }

    public function test_token_pruning_removes_only_expired_sanctum_tokens(): void
    {
        $user = User::factory()->create();
        $user->createToken('expired', ['account:read'], now()->subMinute());
        $user->createToken('valid', ['account:read'], now()->addDay());

        $this->artisan('sanctum:prune-expired --hours=0')->assertExitCode(0);

        $this->assertDatabaseMissing('personal_access_tokens', ['name' => 'expired']);
        $this->assertDatabaseHas('personal_access_tokens', ['name' => 'valid']);
    }

    public function test_cleanup_deletes_expired_unverified_accounts_and_preserves_audit_history(): void
    {
        $oldUser = User::factory()->unverified()->create([
            'created_at' => now()->subDays(31),
            'updated_at' => now()->subDays(31),
        ]);
        $boundaryUser = User::factory()->unverified()->create([
            'created_at' => now()->subDays(30),
            'updated_at' => now()->subDays(30),
        ]);
        $oldUser->createToken('web', ['account:read']);
        DB::table('password_reset_tokens')->insert([
            'email' => $oldUser->email,
            'token' => Hash::make('reset-token'),
            'created_at' => now()->subDays(1),
        ]);
        $existingEvent = AuthAuditEvent::create([
            'event' => 'registration',
            'outcome' => 'accepted',
            'user_id' => $oldUser->id,
            'created_at' => now()->subDays(20),
        ]);
        $recentUnverified = User::factory()->unverified()->create();
        $verifiedOld = User::factory()->create([
            'created_at' => now()->subDays(31),
            'updated_at' => now()->subDays(31),
        ]);

        $this->artisan('auth:prune-unverified')->assertExitCode(0);
        $this->artisan('auth:prune-unverified')->assertExitCode(0);

        $this->assertDatabaseMissing('users', ['id' => $oldUser->id]);
        $this->assertDatabaseMissing('users', ['id' => $boundaryUser->id]);
        $this->assertDatabaseHas('users', ['id' => $recentUnverified->id]);
        $this->assertDatabaseHas('users', ['id' => $verifiedOld->id]);
        $this->assertDatabaseMissing('personal_access_tokens', ['tokenable_id' => $oldUser->id]);
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $oldUser->email]);
        $this->assertNull($existingEvent->fresh()->user_id);
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'unverified_account_cleanup',
            'outcome' => 'success',
            'user_id' => null,
            'request_uuid' => null,
        ]);
    }

    public function test_audit_and_failed_job_retention_use_the_configured_cutoffs(): void
    {
        $expiredEvent = AuthAuditEvent::create([
            'event' => 'login',
            'outcome' => 'failure',
            'created_at' => now()->subDays(91),
        ]);
        $recentEvent = AuthAuditEvent::create([
            'event' => 'login',
            'outcome' => 'success',
            'created_at' => now()->subDays(89),
        ]);

        DB::table('failed_jobs')->insert([
            'uuid' => (string) Str::uuid(),
            'connection' => 'database',
            'queue' => 'default',
            'payload' => 'encrypted-payload',
            'exception' => 'safe failure',
            'failed_at' => now()->subDays(8),
        ]);
        DB::table('failed_jobs')->insert([
            'uuid' => (string) Str::uuid(),
            'connection' => 'database',
            'queue' => 'default',
            'payload' => 'encrypted-payload',
            'exception' => 'safe failure',
            'failed_at' => now()->subDays(6),
        ]);

        $this->artisan('auth:prune-audit-events')->assertExitCode(0);
        $this->artisan('queue:prune-failed --hours=168')->assertExitCode(0);

        $this->assertDatabaseMissing('auth_audit_events', ['id' => $expiredEvent->id]);
        $this->assertDatabaseHas('auth_audit_events', ['id' => $recentEvent->id]);
        $this->assertDatabaseCount('failed_jobs', 1);
    }

    public function test_daily_cleanup_and_token_pruning_commands_are_scheduled(): void
    {
        $commands = collect(Schedule::events())
            ->pluck('command')
            ->filter()
            ->values();

        $this->assertTrue($commands->contains(fn (string $command): bool => str_contains($command, 'auth:prune-unverified')));
        $this->assertTrue($commands->contains(fn (string $command): bool => str_contains($command, 'sanctum:prune-expired --hours=0')));
        $this->assertTrue($commands->contains(fn (string $command): bool => str_contains($command, 'auth:prune-audit-events')));
        $this->assertTrue($commands->contains(fn (string $command): bool => str_contains($command, 'queue:prune-failed --hours=168')));

        $overlapEvents = collect(Schedule::events())
            ->filter(fn ($event): bool => str_contains($event->command, 'auth:prune-'));

        $this->assertCount(2, $overlapEvents);

        foreach ($overlapEvents as $event) {
            $this->assertFalse($event->shouldSkipDueToOverlapping());
            $this->assertTrue($event->shouldSkipDueToOverlapping());
            $event->mutex->forget($event);
        }
    }
}
