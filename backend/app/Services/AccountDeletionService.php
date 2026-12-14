<?php

namespace App\Services;

use App\Models\AuthAuditEvent;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Throwable;

class AccountDeletionService
{
    public function __construct(
        private readonly AccountDeletionIntentStore $intents,
        private readonly AuthAuditLogger $auditLogger,
        private readonly AccountDeletionJobDispatcher $dispatcher,
    ) {}

    public function requestDeletion(
        User $authenticatedUser,
        ?string $password,
        string $requestUuid,
        int $currentTokenId,
        string $clientLabel,
    ): array {
        try {
            $result = DB::transaction(function () use (
                $authenticatedUser,
                $password,
                $requestUuid,
                $currentTokenId,
                $clientLabel,
            ): array {
                $user = User::query()->whereKey($authenticatedUser->getKey())->lockForUpdate()->first();

                if (! $user instanceof User) {
                    return ['outcome' => 'unavailable'];
                }

                if ($user->deletion_pending_at !== null) {
                    $intent = $this->intents->find((int) $user->getKey());

                    if ($intent === null || $intent['completedAt'] !== null) {
                        throw new AccountDeletionStorageException('read');
                    }

                    return ['outcome' => 'pending', 'requestId' => $intent['requestUuid']];
                }

                if (! is_string($password) || ! Hash::check($password, $user->password)) {
                    $this->auditLogger->record('account_deletion', 'failure', $user, $clientLabel);

                    return ['outcome' => 'incorrect_password'];
                }

                $intent = $this->intents->find((int) $user->getKey());

                if ($intent === null) {
                    $requestedAt = CarbonImmutable::now('UTC');
                    $intent = [
                        'userId' => (int) $user->getKey(),
                        'requestedAt' => $requestedAt->toIso8601String(),
                        'requestUuid' => $requestUuid,
                        'completedAt' => null,
                    ];
                    $this->intents->write($intent);
                } elseif ($intent['completedAt'] !== null) {
                    throw new AccountDeletionStorageException('read');
                }

                $user->forceFill([
                    'deletion_pending_at' => CarbonImmutable::parse($intent['requestedAt'])->utc(),
                ])->save();

                DB::table('password_reset_tokens')->where('email', $user->email)->delete();
                DB::table('sessions')->where('user_id', $user->getKey())->delete();
                $user->tokens()->where('id', '!=', $currentTokenId)->delete();

                AuthAuditEvent::query()->firstOrCreate(
                    [
                        'event' => 'account_deletion',
                        'outcome' => 'accepted',
                        'request_uuid' => $intent['requestUuid'],
                    ],
                    [
                        'user_id' => $user->getKey(),
                        'client_label' => in_array($clientLabel, ['web', 'mobile'], true) ? $clientLabel : null,
                        'created_at' => now('UTC'),
                    ],
                );

                return [
                    'outcome' => 'accepted',
                    'requestId' => $intent['requestUuid'],
                    'requestedAt' => $intent['requestedAt'],
                ];
            });
        } catch (Throwable $exception) {
            Log::warning('Account deletion request failed.', [
                'user_id' => $authenticatedUser->getKey(),
                'request_uuid' => $requestUuid,
                'operation' => 'accept',
                'error_category' => $exception instanceof AccountDeletionStorageException
                    ? $exception->operation
                    : 'database',
            ]);

            return ['outcome' => 'unavailable'];
        }

        if ($result['outcome'] === 'accepted') {
            $this->dispatcher->dispatch(
                (int) $authenticatedUser->getKey(),
                $result['requestId'],
                $result['requestedAt'],
            );
        }

        return $result;
    }
}
