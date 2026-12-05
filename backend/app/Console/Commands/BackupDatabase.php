<?php

namespace App\Console\Commands;

use App\Services\DatabaseBackup\BackupFailure;
use App\Services\DatabaseBackup\DatabaseBackupService;
use App\Services\DatabaseBackup\DeadlineAlarm;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class BackupDatabase extends Command
{
    protected $signature = 'backup:database';

    protected $description = 'Create and verify an encrypted PostgreSQL database backup';

    public function handle(DatabaseBackupService $backup): int
    {
        $lock = Cache::store('database')->lock('database-backup', config('backup.lock_seconds'));

        if (! $lock->get()) {
            $this->recordStatus('already_running');
            Log::notice('Database backup skipped because another run is active.', [
                'status' => 'already_running',
            ]);
            $this->line('already_running');

            return self::FAILURE;
        }

        $backupId = (string) Str::uuid();
        $startedAt = hrtime(true);
        $deadline = $startedAt + ((int) config('backup.deadline_seconds') * 1_000_000_000);
        $alarm = new DeadlineAlarm((int) config('backup.deadline_seconds'));
        $lastFailureCategory = null;

        try {
            $this->recordStatus('running');

            for ($attempt = 1; $attempt <= 3; $attempt++) {
                $backupId = (string) Str::uuid();

                try {
                    $result = $backup->createBackup($backupId, $deadline);
                    $durationMs = (int) ((hrtime(true) - $startedAt) / 1_000_000);
                    $this->recordStatus('completed');

                    Log::info('Database backup completed.', [
                        'backup_id' => $result->backupId,
                        'duration_ms' => $durationMs,
                        'size_bytes' => $result->sizeBytes,
                        'outcome' => 'completed',
                    ]);
                    $this->line("backup_id={$result->backupId} outcome=completed size_bytes={$result->sizeBytes}");

                    return self::SUCCESS;
                } catch (BackupFailure $failure) {
                    $durationMs = (int) ((hrtime(true) - $startedAt) / 1_000_000);
                    $lastFailureCategory = $failure->category;

                    Log::warning('Database backup attempt failed.', [
                        'backup_id' => $backupId,
                        'duration_ms' => $durationMs,
                        'size_bytes' => null,
                        'error_category' => $failure->category,
                        'attempt' => $attempt,
                    ]);

                    if (! $failure->retryable || $attempt === 3) {
                        break;
                    }

                    $delay = config('backup.retry_delays')[$attempt - 1];
                    $remaining = ($deadline - hrtime(true)) / 1_000_000_000;

                    if ($remaining <= $delay) {
                        break;
                    }

                    sleep((int) $delay);
                }
            }

            Log::error('Database backup failed.', [
                'backup_id' => $backupId,
                'duration_ms' => (int) ((hrtime(true) - $startedAt) / 1_000_000),
                'size_bytes' => null,
                'error_category' => $lastFailureCategory ?? 'unknown',
                'outcome' => 'failed',
            ]);
            $this->recordStatus('failed');
            $this->error("Database backup failed. backup_id={$backupId}");

            return self::FAILURE;
        } catch (BackupFailure $failure) {
            $durationMs = (int) ((hrtime(true) - $startedAt) / 1_000_000);
            $this->recordStatus('failed');

            Log::error('Database backup failed.', [
                'backup_id' => $backupId,
                'duration_ms' => $durationMs,
                'size_bytes' => null,
                'error_category' => $failure->category,
                'outcome' => 'failed',
            ]);
            $this->error("Database backup failed. backup_id={$backupId}");

            return self::FAILURE;
        } finally {
            $alarm->cancel();
            $lock->release();
        }
    }

    private function recordStatus(string $status): void
    {
        Cache::store('database')->put('database-backup:last-result', [
            'day' => now('UTC')->toDateString(),
            'status' => $status,
        ], 86400);
    }
}
