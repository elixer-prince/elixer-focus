<?php

namespace App\Services;

use App\Models\User;
use App\Services\DatabaseBackup\BackupObjectStore;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Log;
use Throwable;

class AccountDeletionRetentionService
{
    public function __construct(
        private readonly AccountDeletionIntentStore $intents,
        private readonly BackupObjectStore $backups,
    ) {}

    public function prune(): int
    {
        try {
            $manifests = $this->backups->verifiedManifests();
            $intents = $this->intents->all();
        } catch (Throwable $exception) {
            Log::warning('Account deletion suppression retention could not inspect storage.', [
                'user_id' => null,
                'request_uuid' => null,
                'operation' => 'inspect_retention',
                'error_category' => $exception instanceof AccountDeletionStorageException
                    ? $exception->operation
                    : 'backup_listing',
            ]);

            return 0;
        }

        $removed = 0;
        $deadlineSeconds = (int) config('backup.deadline_seconds');

        foreach ($intents as $intent) {
            $userId = $intent['userId'];
            $requestUuid = $intent['requestUuid'];

            if ($intent['completedAt'] === null) {
                continue;
            }

            try {
                if (User::query()->whereKey($userId)->exists()) {
                    continue;
                }

                $safeAfter = CarbonImmutable::parse($intent['completedAt'])->utc()->addSeconds($deadlineSeconds);
                $hasNewerBackup = false;
                $hasOlderBackup = false;

                foreach ($manifests as $manifest) {
                    $completedAt = CarbonImmutable::parse($manifest['completed_at'])->utc();

                    if ($completedAt->gt($safeAfter)) {
                        $hasNewerBackup = true;
                    } else {
                        $hasOlderBackup = true;
                    }
                }

                if (! $hasNewerBackup || $hasOlderBackup) {
                    continue;
                }

                $this->intents->delete($userId);
                $removed++;
            } catch (Throwable $exception) {
                Log::warning('Account deletion suppression record was retained.', [
                    'user_id' => $userId,
                    'request_uuid' => $requestUuid,
                    'operation' => 'prune_intent',
                    'error_category' => $exception instanceof AccountDeletionStorageException
                        ? $exception->operation
                        : 'database',
                ]);
            }
        }

        return $removed;
    }
}
