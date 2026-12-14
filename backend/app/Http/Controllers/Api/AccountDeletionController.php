<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AccountDeletionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;

class AccountDeletionController extends Controller
{
    use ApiResponse;

    public function destroy(Request $request, AccountDeletionService $deletions): JsonResponse
    {
        $user = $request->user();
        $token = $user instanceof User ? $user->currentAccessToken() : null;

        if (! $user instanceof User || ! $token instanceof PersonalAccessToken) {
            return $this->error('Forbidden.', null, 403);
        }

        $user->refresh();

        $rules = $user->deletion_pending_at === null
            ? ['password' => ['required', 'string']]
            : ['password' => ['sometimes', 'string']];
        $validated = $request->validate($rules);
        $requestUuid = $request->attributes->get('auth_request_uuid');

        if (! is_string($requestUuid)) {
            return $this->error('Account deletion is temporarily unavailable.', null, 503);
        }

        $result = $deletions->requestDeletion(
            $user,
            $validated['password'] ?? null,
            $requestUuid,
            (int) $token->getKey(),
            $token->name,
        );

        return match ($result['outcome']) {
            'incorrect_password' => $this->error('The current password is incorrect.', null, 403),
            'unavailable' => $this->error('Account deletion is temporarily unavailable.', null, 503),
            default => $this->success([
                'status' => 'pending',
                'requestId' => $result['requestId'],
            ], 'Account deletion accepted.', 202),
        };
    }
}
