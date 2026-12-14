<?php

namespace App\Services;

use App\Models\AuthAuditEvent;
use App\Models\User;
use App\Services\Backgrounds\BackgroundAssetService;
use App\Services\Backgrounds\BackgroundStorageException;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class AccountDeletionFinalizer
{
    public function __construct(
        private readonly AccountDeletionIntentStore $intents,
        private readonly BackgroundAssetService $backgroundAssets,
        private readonly AuthEmailService $emailService,
    ) {}

    public function finalize(int $userId, string $requestUuid): void
    {
        $operation = 'read_intent';

        try {
            $intent = $this->intents->find($userId);

            if ($intent === null || ! hash_equals($intent['requestUuid'], $requestUuid)) {
                throw new AccountDeletionStorageException('read');
            }

            $readyAt = CarbonImmutable::parse($intent['requestedAt'])->utc()->addMinutes(10);
            if (CarbonImmutable::now('UTC')->lt($readyAt)) {
                return;
            }

            $operation = 'remove_media';
            $this->backgroundAssets->purgeAccountObjects($userId);

            $operation = 'delete_account';
            DB::transaction(function () use ($userId, $intent, $requestUuid): void {
                $user = User::query()->whereKey($userId)->lockForUpdate()->first();

                if (! $user instanceof User) {
                    $this->ensureAuditEvent('success', null, $requestUuid);

                    return;
                }

                if ($user->deletion_pending_at === null) {
                    $user->forceFill([
                        'deletion_pending_at' => CarbonImmutable::parse($intent['requestedAt'])->utc(),
                    ])->save();
                    DB::table('password_reset_tokens')->where('email', $user->email)->delete();
                    DB::table('sessions')->where('user_id', $user->getKey())->delete();
                    $user->tokens()->delete();

                    $this->ensureAuditEvent('accepted', $user, $requestUuid);
                }

                $successEvent = $this->ensureAuditEvent('success', $user, $requestUuid);

                if ($successEvent->wasRecentlyCreated && $user->hasVerifiedEmail()) {
                    $this->emailService->queueAccountDeleted($user, $successEvent);
                }

                $user->tokens()->delete();
                $user->delete();
            });

            $operation = 'verify_account_absent';
            if (User::query()->whereKey($userId)->exists()) {
                throw new AccountDeletionRetryException;
            }

            $operation = 'complete_intent';
            $this->intents->completed($intent, CarbonImmutable::now('UTC'));
        } catch (Throwable $exception) {
            Log::warning('Account deletion finalization failed.', [
                'user_id' => $userId,
                'request_uuid' => $requestUuid,
                'operation' => $operation,
                'error_category' => match (true) {
                    $exception instanceof AccountDeletionStorageException => $exception->operation,
                    $exception instanceof BackgroundStorageException => 'storage',
                    default => 'database',
                },
            ]);

            throw new AccountDeletionRetryException;
        }
    }

    private function ensureAuditEvent(string $outcome, ?User $user, string $requestUuid): AuthAuditEvent
    {
        $clientLabel = AuthAuditEvent::query()
            ->where('event', 'account_deletion')
            ->where('outcome', 'accepted')
            ->where('request_uuid', $requestUuid)
            ->value('client_label');

        return AuthAuditEvent::query()->firstOrCreate(
            [
                'event' => 'account_deletion',
                'outcome' => $outcome,
                'request_uuid' => $requestUuid,
            ],
            [
                'user_id' => $user?->getKey(),
                'client_label' => in_array($clientLabel, ['web', 'mobile'], true) ? $clientLabel : null,
                'created_at' => now('UTC'),
            ],
        );
    }
}
