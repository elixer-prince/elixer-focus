<?php

namespace App\Console\Commands;

use App\Services\DatabaseBackup\BackupFailure;
use App\Services\DatabaseBackup\DatabaseRestoreService;
use App\Services\DatabaseBackup\DeadlineAlarm;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class RestoreDatabaseBackup extends Command
{
    protected $signature = 'backup:restore {backupId}';

    protected $description = 'Restore a verified database backup into a new empty PostgreSQL database';

    public function handle(DatabaseRestoreService $restore): int
    {
        $backupId = (string) $this->argument('backupId');
        $startedAt = hrtime(true);
        $alarm = new DeadlineAlarm((int) config('backup.restore_deadline_seconds'));

        try {
            $result = $restore->restore($backupId);
            $durationMs = (int) ((hrtime(true) - $startedAt) / 1_000_000);

            Log::info('Database backup restore completed.', [
                'backup_id' => $result->backupId,
                'duration_ms' => $durationMs,
                'size_bytes' => $result->sizeBytes,
                'outcome' => 'completed',
            ]);
            $this->line("backup_id={$result->backupId} outcome=restored size_bytes={$result->sizeBytes}");

            return self::SUCCESS;
        } catch (BackupFailure $failure) {
            $durationMs = (int) ((hrtime(true) - $startedAt) / 1_000_000);

            Log::error('Database backup restore failed.', [
                'backup_id' => $backupId,
                'duration_ms' => $durationMs,
                'size_bytes' => null,
                'error_category' => $failure->category,
                'outcome' => 'failed',
            ]);
            $this->error("Database backup restore failed. backup_id={$backupId}");

            return self::FAILURE;
        } finally {
            $alarm->cancel();
        }
    }
}
