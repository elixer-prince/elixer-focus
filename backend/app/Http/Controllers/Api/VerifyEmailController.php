<?php

namespace App\Http\Controllers\Api;

use App\Models\User;
use App\Services\AuthAuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class VerifyEmailController
{
    public function __invoke(
        Request $request,
        string $id,
        string $hash,
        AuthAuditLogger $auditLogger,
    ): RedirectResponse {
        $user = User::query()->find($id);
        $valid = $user
            && $request->hasValidSignature(false)
            && hash_equals(sha1($user->getEmailForVerification()), $hash);

        if (! $valid) {
            $auditLogger->record('verification', 'failure', $user);

            return $this->redirectToFixedPath('/auth/login?verification=failed');
        }

        DB::transaction(function () use ($user, $auditLogger): void {
            if (! $user->hasVerifiedEmail()) {
                $user->markEmailAsVerified();
            }

            $auditLogger->record('verification', 'success', $user);
        });

        $query = http_build_query([
            'verified' => 1,
            'email' => $user->email,
        ], '', '&', PHP_QUERY_RFC3986);

        return $this->redirectToFixedPath('/auth/login?'.$query);
    }

    private function redirectToFixedPath(string $path): RedirectResponse
    {
        return redirect()->away(rtrim(config('auth_api.web_app_url'), '/').$path);
    }
}
