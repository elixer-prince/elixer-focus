<?php

namespace App\Console\Commands;

use App\Services\AccountDeletionReconciler;
use App\Services\AccountDeletionStorageException;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Throwable;

class ReconcileAccountDeletions extends Command
{
    protected $signature = 'account-deletions:reconcile';

    protected $description = 'Recover pending account deletion requests';

    public function handle(AccountDeletionReconciler $reconciler): int
    {
        try {
            $result = $reconciler->reconcile();
        } catch (Throwable $exception) {
            Log::warning('Account deletion reconciliation could not list intents.', [
                'user_id' => null,
                'request_uuid' => null,
                'operation' => 'list_intents',
                'error_category' => $exception instanceof AccountDeletionStorageException
                    ? $exception->operation
                    : 'storage',
            ]);

            return self::FAILURE;
        }

        $this->info(sprintf('Queued %d account deletions, %d failed.', $result['queued'], $result['failed']));

        return $result['failed'] === 0 ? self::SUCCESS : self::FAILURE;
    }
}
