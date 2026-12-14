<?php

namespace App\Services;

use App\Models\AuthAuditEvent;
use App\Models\User;
use App\Services\Backgrounds\BackgroundAssetService;
use App\Services\DatabaseBackup\BackupFailure;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Throwable;

class AccountDeletionRestoreService
{
    public function __construct(
        private readonly AccountDeletionIntentStore $intents,
        private readonly BackgroundAssetService $backgroundAssets,
        private readonly AuthEmailService $emailService,
    ) {}

    public function applyToRestore(): void
    {
        try {
            $intents = $this->intents->all();
        } catch (Throwable) {
            throw new BackupFailure('deletion_suppression', false);
        }

        foreach ($intents as $intent) {
            try {
                $this->backgroundAssets->purgeAccountObjects($intent['userId']);
                $this->applyIntent($intent);
            } catch (Throwable) {
                throw new BackupFailure('deletion_suppression', false);
            }
        }
    }

    private function applyIntent(array $intent): void
    {
        $connection = DB::connection('pgsql_restore');

        $connection->transaction(function () use ($connection, $intent): void {
            $user = $connection->table('users')
                ->where('id', $intent['userId'])
                ->lockForUpdate()
                ->first();

            $event = $connection->table('auth_audit_events')
                ->where('event', 'account_deletion')
                ->where('outcome', 'success')
                ->where('request_uuid', $intent['requestUuid'])
                ->first();

            $eventId = $event?->id;

            if ($eventId === null) {
                $acceptedClientLabel = $connection->table('auth_audit_events')
                    ->where('event', 'account_deletion')
                    ->where('outcome', 'accepted')
                    ->where('request_uuid', $intent['requestUuid'])
                    ->value('client_label');
                $eventId = $connection->table('auth_audit_events')->insertGetId([
                    'event' => 'account_deletion',
                    'outcome' => 'success',
                    'user_id' => $user?->id,
                    'client_label' => in_array($acceptedClientLabel, ['web', 'mobile'], true)
                        ? $acceptedClientLabel
                        : null,
                    'request_uuid' => $intent['requestUuid'],
                    'created_at' => now('UTC'),
                ]);
            }

            if ($user === null) {
                return;
            }

            if ($intent['completedAt'] === null && $user->email_verified_at !== null) {
                $this->queueRestoreEmail($user, (int) $eventId);
            }

            $connection->table('personal_access_tokens')
                ->where('tokenable_type', User::class)
                ->where('tokenable_id', $intent['userId'])
                ->delete();
            $connection->table('password_reset_tokens')->where('email', $user->email)->delete();
            $connection->table('sessions')->where('user_id', $intent['userId'])->delete();
            $connection->table('users')->where('id', $intent['userId'])->delete();
        });
    }

    private function queueRestoreEmail(object $row, int $eventId): void
    {
        $queueConfig = config('queue.connections.database');
        if (! is_array($queueConfig) || ($queueConfig['driver'] ?? null) !== 'database') {
            throw new BackupFailure('deletion_email', false);
        }

        Config::set('queue.connections.database', array_merge($queueConfig, [
            'connection' => 'pgsql_restore',
            'after_commit' => false,
        ]));

        $user = new User;
        $user->setConnection('pgsql_restore');
        $user->forceFill([
            'id' => $row->id,
            'name' => $row->name,
            'email' => $row->email,
            'email_verified_at' => $row->email_verified_at,
        ]);

        $event = new AuthAuditEvent;
        $event->setConnection('pgsql_restore');
        $event->setAttribute('id', $eventId);

        try {
            $this->emailService->queueAccountDeleted($user, $event, 'database');
        } finally {
            Config::set('queue.connections.database', $queueConfig);
        }
    }
}
