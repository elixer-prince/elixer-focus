<?php

namespace App\Services;

use App\Models\AuthAuditEvent;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class AccountDeletionReconciler
{
    public function __construct(
        private readonly AccountDeletionIntentStore $intents,
        private readonly AccountDeletionJobDispatcher $dispatcher,
    ) {}

    public function reconcile(): array
    {
        $queued = 0;
        $failed = 0;

        foreach ($this->intents->all() as $intent) {
            $userId = $intent['userId'];
            $requestUuid = $intent['requestUuid'];

            try {
                $shouldQueue = DB::transaction(function () use ($intent): bool {
                    $user = User::query()->whereKey($intent['userId'])->lockForUpdate()->first();

                    if (! $user instanceof User) {
                        return $intent['completedAt'] === null;
                    }

                    if ($user->deletion_pending_at === null) {
                        $user->forceFill([
                            'deletion_pending_at' => CarbonImmutable::parse($intent['requestedAt'])->utc(),
                        ])->save();
                        DB::table('password_reset_tokens')->where('email', $user->email)->delete();
                        DB::table('sessions')->where('user_id', $user->getKey())->delete();
                        $user->tokens()->delete();
                    }

                    AuthAuditEvent::query()->firstOrCreate(
                        [
                            'event' => 'account_deletion',
                            'outcome' => 'accepted',
                            'request_uuid' => $intent['requestUuid'],
                        ],
                        [
                            'user_id' => $user->getKey(),
                            'client_label' => null,
                            'created_at' => now('UTC'),
                        ],
                    );

                    return true;
                });

                if ($shouldQueue && $this->dispatcher->dispatch($userId, $requestUuid, $intent['requestedAt'])) {
                    $queued++;
                }
            } catch (Throwable $exception) {
                $failed++;
                Log::warning('Account deletion reconciliation failed.', [
                    'user_id' => $userId,
                    'request_uuid' => $requestUuid,
                    'operation' => 'reconcile',
                    'error_category' => $exception instanceof AccountDeletionStorageException
                        ? $exception->operation
                        : 'database',
                ]);
            }
        }

        return ['queued' => $queued, 'failed' => $failed];
    }
}
