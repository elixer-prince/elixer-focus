<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureAccountNotPending
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->deletion_pending_at !== null) {
            return response()->json([
                'success' => false,
                'data' => null,
                'message' => 'Account deletion is pending.',
            ], 403);
        }

        return $next($request);
    }
}
