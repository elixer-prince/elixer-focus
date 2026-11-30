<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class CaptureAuthRequestUuid
{
    public function handle(Request $request, Closure $next): Response
    {
        $request->attributes->set('auth_request_uuid', (string) Str::uuid());

        return $next($request);
    }
}
