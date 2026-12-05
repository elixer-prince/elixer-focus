<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureAuthApiEnabled
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! config('auth_api.enabled', false)) {
            return response()->json([
                'success' => false,
                'message' => 'Authentication is temporarily unavailable.',
            ], 503);
        }

        return $next($request);
    }
}
