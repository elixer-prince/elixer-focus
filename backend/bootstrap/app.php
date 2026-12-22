<?php

use App\Http\Middleware\AuthRateLimit;
use App\Http\Middleware\CaptureAuthRequestUuid;
use App\Http\Middleware\EnsureAccountNotPending;
use App\Http\Middleware\EnsureAuthApiEnabled;
use App\Http\Middleware\NormalizeAuthEmail;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Http\Middleware\CheckAbilities;
use Laravel\Sanctum\Http\Middleware\CheckForAnyAbility;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'auth.api.enabled' => EnsureAuthApiEnabled::class,
            'auth.account.active' => EnsureAccountNotPending::class,
            'auth.email.normalize' => NormalizeAuthEmail::class,
            'auth.request.context' => CaptureAuthRequestUuid::class,
            'auth.rate' => AuthRateLimit::class,
            'abilities' => CheckAbilities::class,
            'ability' => CheckForAnyAbility::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(fn (Request $request, Throwable $exception): bool => $request->is('api/*') || $request->expectsJson()
        );

        $exceptions->render(function (Throwable $exception, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            $status = match (true) {
                $exception instanceof ValidationException => 422,
                $exception instanceof AuthenticationException => 401,
                $exception instanceof AuthorizationException => 403,
                $exception instanceof HttpExceptionInterface => $exception->getStatusCode(),
                default => 500,
            };

            $message = match ($status) {
                401 => 'Unauthenticated.',
                403 => 'Forbidden.',
                404 => 'Not Found.',
                422 => 'The given data was invalid.',
                429 => 'Too Many Requests.',
                default => $status >= 500 ? 'Server Error.' : 'Request failed.',
            };

            $response = [
                'success' => false,
                'message' => $message,
            ];

            if ($exception instanceof ValidationException) {
                $response['errors'] = $exception->errors();
            }

            $headers = $exception instanceof HttpExceptionInterface ? $exception->getHeaders() : [];

            return response()->json($response, $status, $headers);
        });
    })->create();
