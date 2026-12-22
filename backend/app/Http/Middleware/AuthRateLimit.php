<?php

namespace App\Http\Middleware;

use App\Models\User;
use App\Services\AuthAuditLogger;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class AuthRateLimit
{
    public function __construct(private AuthAuditLogger $auditLogger) {}

    public function handle(Request $request, Closure $next, string $policy): Response
    {
        $email = $request->input('email');
        $normalizedEmail = is_string($email) ? Str::lower(trim($email)) : '';
        $ip = (string) $request->ip();
        $keySecret = (string) config('app.key');
        $emailDigest = hash_hmac('sha256', $normalizedEmail, $keySecret);
        $ipDigest = hash_hmac('sha256', $ip, $keySecret);
        $emailIpDigest = hash_hmac('sha256', serialize([$normalizedEmail, $ip]), $keySecret);
        $userIpDigest = hash_hmac(
            'sha256',
            serialize([$request->user()?->getAuthIdentifier(), $ip]),
            $keySecret,
        );

        if (
            $policy === 'account-deletion'
            && ($request->user()?->deletion_pending_at !== null
                || ! is_string($request->input('password'))
                || $request->input('password') === '')
        ) {
            return $next($request);
        }

        [$key, $maximum, $auditEvent] = match ($policy) {
            'signup' => ['auth:signup:'.$ipDigest, 3, null],
            'login' => ['auth:login:'.$emailIpDigest, 5, null],
            'verification-email' => ['auth:email:'.$emailDigest, 1, 'verification_email_request'],
            'password-reset-email' => ['auth:email:'.$emailDigest, 1, 'password_reset_request'],
            'register-email' => ['auth:email:'.$emailDigest, 1, 'verification_email_request'],
            'password-reset' => ['auth:reset:'.$emailIpDigest, 5, null],
            'account-deletion' => ['auth:account-deletion:'.$userIpDigest, 5, null],
            default => throw new \InvalidArgumentException('Unknown auth rate limit policy.'),
        };

        if (RateLimiter::tooManyAttempts($key, $maximum)) {
            $retryAfter = max(1, RateLimiter::availableIn($key));

            if ($auditEvent !== null) {
                $this->auditLogger->record($auditEvent, 'rate_limited');
            }

            $user = $policy === 'account-deletion' ? $request->user() : null;
            $this->auditLogger->record(
                'rate_limit_rejected',
                'rate_limited',
                $user instanceof User ? $user : null,
                $user instanceof User ? $user->currentAccessToken()?->name : null,
            );

            return response()->json([
                'success' => false,
                'data' => null,
                'message' => 'Too Many Requests.',
            ], 429, ['Retry-After' => (string) $retryAfter]);
        }

        RateLimiter::hit($key, 60);

        return $next($request);
    }
}
