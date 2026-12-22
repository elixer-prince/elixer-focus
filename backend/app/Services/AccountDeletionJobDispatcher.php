<?php

namespace App\Services;

use App\Jobs\AccountDeletion\FinalizeAccountDeletion;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Log;
use Throwable;

class AccountDeletionJobDispatcher
{
    public function dispatch(int $userId, string $requestUuid, string $requestedAt): bool
    {
        try {
            $readyAt = CarbonImmutable::parse($requestedAt)->utc()->addMinutes(10);
            FinalizeAccountDeletion::dispatch($userId, $requestUuid)->delay($readyAt);

            return true;
        } catch (Throwable) {
            Log::warning('Account deletion finalization could not be queued.', [
                'user_id' => $userId,
                'request_uuid' => $requestUuid,
                'operation' => 'enqueue',
                'error_category' => 'queue',
            ]);

            return false;
        }
    }
}
