<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuthAuditLogger;
use App\Services\AuthEmailService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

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
            $user = User::query()->firstOrCreate(
                ['email' => $validated['email']],
                [
                    'name' => $validated['name'],
                    'password' => $validated['password'],
                ],
            );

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
            $user = User::query()->where('email', $validated['email'])->first();
            $clientLabel = $validated['device_name'];

            if (! $user || ! Hash::check($validated['password'], $user->password)) {
                $auditLogger->record('login', 'failure', null, $clientLabel);

                return $this->error('Invalid credentials.', null, 401);
            }

            if (! $user->hasVerifiedEmail()) {
                $auditLogger->record('login', 'failure', $user, $clientLabel);

                return $this->error('Email address is not verified.', null, 403);
            }

            $expiresAt = now()->addDays(30);
            $token = $user->createToken(
                $clientLabel,
                ['account:read', 'account:logout'],
                $expiresAt,
            );
            $expiresAt = $token->accessToken->expires_at;

            $auditLogger->record('login', 'success', $user, $clientLabel);

            return $this->success([
                'token' => $token->plainTextToken,
                'expires_at' => $expiresAt->utc()->toISOString(),
                'user' => $user->only(['id', 'name', 'email', 'email_verified_at']),
            ], 'Signed in.');
        });
    }

    public function user(Request $request): JsonResponse
    {
        return $this->success(
            $request->user()->only(['id', 'name', 'email', 'email_verified_at']),
            'Current user retrieved.',
        );
    }

    public function sessionLogin(Request $request, AuthAuditLogger $auditLogger): JsonResponse
    {
        if (! $request->hasSession()) {
            return $this->error('Browser session authentication is unavailable.', null, 403);
        }

        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string'],
        ]);

        return DB::transaction(function () use ($request, $validated, $auditLogger): JsonResponse {
            $user = User::query()->where('email', $validated['email'])->first();

            if (! $user || ! Hash::check($validated['password'], $user->password)) {
                $auditLogger->record('login', 'failure', null, 'web');

                return $this->error('Invalid credentials.', null, 401);
            }

            if (! $user->hasVerifiedEmail()) {
                $auditLogger->record('login', 'failure', $user, 'web');

                return $this->error('Email address is not verified.', null, 403);
            }

            Auth::guard('web')->login($user);
            $request->session()->regenerate();
            $auditLogger->record('login', 'success', $user, 'web');

            return $this->success(
                $user->only(['id', 'name', 'email', 'email_verified_at']),
                'Signed in.',
            );
        });
    }

    public function sessionLogout(Request $request, AuthAuditLogger $auditLogger): JsonResponse
    {
        return DB::transaction(function () use ($request, $auditLogger): JsonResponse {
            if ($request->hasSession()) {
                $user = Auth::guard('web')->user();
                Auth::guard('web')->logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();

                if ($user) {
                    $auditLogger->record('logout', 'success', $user, 'web');
                }
            }

            return $this->success(null, 'Signed out.');
        });
    }

    public function logout(Request $request, AuthAuditLogger $auditLogger): JsonResponse
    {
        return DB::transaction(function () use ($request, $auditLogger): JsonResponse {
            $user = $request->user();
            $clientLabel = $request->user()->currentAccessToken()?->name;
            $request->user()->currentAccessToken()?->delete();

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

            if ($user && ! $user->hasVerifiedEmail()) {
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
            $user = User::query()->where('email', $validated['email'])->first();
            $event = $auditLogger->record('password_reset_request', 'accepted', $user);

            if ($user && $user->hasVerifiedEmail()) {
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
            $user = User::query()->where('email', $validated['email'])->first();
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
