<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuthAuditLogger;
use App\Services\AuthEmailService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    use ApiResponse;

    public function register(
        Request $request,
        AuthAuditLogger $auditLogger,
        AuthEmailService $emailService,
    ): JsonResponse {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', 'min:12', 'max:128', 'confirmed'],
        ]);

        DB::transaction(function () use ($validated, $auditLogger, $emailService): void {
            $user = User::query()->where('email', $validated['email'])->lockForUpdate()->firstOrCreate(
                ['email' => $validated['email']],
                [
                    'name' => $validated['name'],
                    'password' => $validated['password'],
                ],
            );

            if ($user->deletion_pending_at !== null) {
                return;
            }

            $auditLogger->record('registration', 'accepted', $user);

            if (! $user->hasVerifiedEmail()) {
                $emailEvent = $auditLogger->record('verification_email_request', 'accepted', $user);
                $emailService->queueVerification($user, $emailEvent);
            }
        });

        return $this->success(null, 'Registration request received.', 202);
    }

    public function login(Request $request, AuthAuditLogger $auditLogger): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string'],
            'device_name' => ['required', 'string', Rule::in(['web', 'mobile'])],
        ]);

        return DB::transaction(function () use ($validated, $auditLogger): JsonResponse {
            $user = User::query()->where('email', $validated['email'])->lockForUpdate()->first();
            $clientLabel = $validated['device_name'];

            if (! $user || ! Hash::check($validated['password'], $user->password)) {
                $auditLogger->record('login', 'failure', null, $clientLabel);

                return $this->error('Invalid credentials.', null, 401);
            }

            if ($user->deletion_pending_at !== null) {
                $auditLogger->record('login', 'failure', $user, $clientLabel);

                return $this->error('Invalid credentials.', null, 401);
            }

            if (! $user->hasVerifiedEmail()) {
                $auditLogger->record('login', 'failure', $user, $clientLabel);

                return $this->error('Email address is not verified.', null, 403);
            }

            $expiresAt = now()->addDays(30);
            $token = $user->createToken(
                $clientLabel,
                ['account:read', 'account:logout', 'account:delete', 'data:read', 'data:write'],
                $expiresAt,
            );
            $expiresAt = $token->accessToken->expires_at;

            // A separate refresh token (longer lived, refresh ability only)
            // lets the mobile app mint a fresh access token without ever
            // storing the user's password on the device.
            $refreshToken = $user->createToken(
                "refresh:{$clientLabel}",
                ['refresh'],
                now()->addDays(60),
            );

            $auditLogger->record('login', 'success', $user, $clientLabel);

            return $this->success([
                'token' => $token->plainTextToken,
                'expires_at' => $expiresAt->utc()->toISOString(),
                'refresh_token' => $refreshToken->plainTextToken,
                'refresh_expires_at' => $refreshToken->accessToken->expires_at->utc()->toISOString(),
                'user' => $user->only(['id', 'name', 'email', 'email_verified_at']),
            ], 'Signed in.');
        });
    }

    public function refresh(Request $request, AuthAuditLogger $auditLogger): JsonResponse
    {
        $validated = $request->validate([
            'refresh_token' => ['required', 'string'],
        ]);

        return DB::transaction(function () use ($validated, $auditLogger): JsonResponse {
            $presented = PersonalAccessToken::findToken($validated['refresh_token']);

            if (! $presented || ! $presented->can('refresh')) {
                $auditLogger->record('token_refresh', 'failure', null, 'mobile');

                return $this->error('Invalid refresh token.', null, 401);
            }

            $user = $presented->tokenable;
            $user = User::query()->whereKey($user->getKey())->lockForUpdate()->first();

            if (! $user instanceof User || $user->deletion_pending_at !== null) {
                $auditLogger->record('token_refresh', 'failure', $user, 'mobile');

                return $this->error('Invalid refresh token.', null, 401);
            }

            $clientLabel = str_starts_with($presented->name, 'refresh:')
                ? substr($presented->name, 8)
                : 'mobile';

            // Rotate the refresh token so a leaked one is single use.
            $presented->delete();

            $token = $user->createToken(
                $clientLabel,
                ['account:read', 'account:logout', 'account:delete', 'data:read', 'data:write'],
                now()->addDays(30),
            );
            $refreshToken = $user->createToken("refresh:{$clientLabel}", ['refresh'], now()->addDays(60));

            $auditLogger->record('token_refresh', 'success', $user, $clientLabel);

            return $this->success([
                'token' => $token->plainTextToken,
                'expires_at' => $token->accessToken->expires_at->utc()->toISOString(),
                'refresh_token' => $refreshToken->plainTextToken,
                'refresh_expires_at' => $refreshToken->accessToken->expires_at->utc()->toISOString(),
            ], 'Token refreshed.');
        });
    }

    public function user(Request $request): JsonResponse
    {
        return $this->success(
            $request->user()->only(['id', 'name', 'email', 'email_verified_at']),
            'Current user retrieved.',
        );
    }

    public function logout(Request $request, AuthAuditLogger $auditLogger): JsonResponse
    {
        return DB::transaction(function () use ($request, $auditLogger): JsonResponse {
            $user = $request->user();
            $token = $user->currentAccessToken();
            $clientLabel = $token?->name;
            $token?->delete();

            // Also revoke the refresh token paired with this device so a
            // signed out session cannot mint new access tokens.
            if ($clientLabel) {
                $user->tokens()->where('name', "refresh:{$clientLabel}")->delete();
            }

            $auditLogger->record('logout', 'success', $user, $clientLabel);
            $auditLogger->record('token_revocation', 'success', $user, $clientLabel);

            return $this->success(null, 'Signed out.');
        });
    }

    public function resendVerification(
        Request $request,
        AuthAuditLogger $auditLogger,
        AuthEmailService $emailService,
    ): JsonResponse {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
        ]);

        DB::transaction(function () use ($validated, $auditLogger, $emailService): void {
            $user = User::query()->where('email', $validated['email'])->first();
            $event = $auditLogger->record('verification_email_request', 'accepted', $user);

            if ($user && $user->deletion_pending_at === null && ! $user->hasVerifiedEmail()) {
                $emailService->queueVerification($user, $event);
            }
        });

        return $this->success(null, 'If the account is eligible, a message will be sent.');
    }

    public function forgotPassword(
        Request $request,
        AuthAuditLogger $auditLogger,
        AuthEmailService $emailService,
    ): JsonResponse {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
        ]);

        DB::transaction(function () use ($validated, $auditLogger, $emailService): void {
            $user = User::query()->where('email', $validated['email'])->lockForUpdate()->first();
            $event = $auditLogger->record('password_reset_request', 'accepted', $user);

            if ($user && $user->deletion_pending_at === null && $user->hasVerifiedEmail()) {
                $status = Password::broker()->sendResetLink(
                    ['email' => $validated['email']],
                    fn (User $resetUser, string $token) => $emailService->queuePasswordReset($resetUser, $event, $token),
                );

                if ($status === Password::RESET_THROTTLED) {
                    $event->update(['outcome' => 'rate_limited']);
                }
            }
        });

        return $this->success(null, 'If an eligible account exists, reset instructions will be sent.');
    }

    public function resetPassword(
        Request $request,
        AuthAuditLogger $auditLogger,
        AuthEmailService $emailService,
    ): JsonResponse {
        $validator = Validator::make($request->all(), [
            'email' => ['required', 'string', 'email', 'max:255'],
            'token' => ['required', 'string'],
            'password' => ['required', 'string', 'min:12', 'max:128', 'confirmed'],
        ]);

        if ($validator->fails()) {
            $auditLogger->record('password_reset', 'failure');

            return $this->error('The given data was invalid.', $validator->errors()->toArray(), 422);
        }

        $validated = $validator->validated();

        return DB::transaction(function () use ($validated, $auditLogger, $emailService): JsonResponse {
            $user = User::query()->where('email', $validated['email'])->lockForUpdate()->first();

            if ($user?->deletion_pending_at !== null) {
                $auditLogger->record('password_reset', 'failure', $user);

                return $this->error(
                    'The password reset token is invalid or expired.',
                    ['email' => ['The password reset token is invalid or expired.']],
                    422,
                );
            }

            $status = Password::broker()->reset($validated, function (User $resetUser, string $password) use ($auditLogger, $emailService): void {
                $resetUser->forceFill(['password' => $password])->save();
                $resetUser->tokens()->delete();
                DB::table('sessions')->where('user_id', $resetUser->getKey())->delete();

                $event = $auditLogger->record('password_reset', 'success', $resetUser);
                $auditLogger->record('token_revocation', 'success', $resetUser);
                $emailService->queuePasswordChanged($resetUser, $event);
            });

            if ($status !== Password::PASSWORD_RESET) {
                $auditLogger->record('password_reset', 'failure', $user);

                return $this->error(
                    'The password reset token is invalid or expired.',
                    ['email' => ['The password reset token is invalid or expired.']],
                    422,
                );
            }

            return $this->success(null, 'Password reset successfully.');
        });
    }
}
