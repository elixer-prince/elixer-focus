<?php

namespace Tests\Feature;

use App\Services\DatabaseBackup\BackupFailure;
use App\Services\DatabaseBackup\BackupResult;
use App\Services\DatabaseBackup\DatabaseBackupService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class BackupDatabaseCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_manual_backup_uses_the_service_and_records_success(): void
    {
        $this->mock(DatabaseBackupService::class)
            ->shouldReceive('createBackup')
            ->once()
            ->withArgs(fn (string $backupId, int $deadline): bool => $deadline > hrtime(true))
            ->andReturnUsing(fn (string $backupId): BackupResult => new BackupResult($backupId, 1234));

        $this->artisan('backup:database')->assertExitCode(0);

        $this->assertSame('completed', Cache::store('database')->get('database-backup:last-result')['status']);
    }

    public function test_transient_failure_retries_once_before_success(): void
    {
        config(['backup.retry_delays' => [0, 0]]);
        $attempts = 0;
        $backupIds = [];

        $this->mock(DatabaseBackupService::class)
            ->shouldReceive('createBackup')
            ->twice()
            ->andReturnUsing(function (string $backupId) use (&$attempts, &$backupIds): BackupResult {
                $attempts++;
                $backupIds[] = $backupId;

                if ($attempts === 1) {
                    throw new BackupFailure('database', true);
                }

                return new BackupResult($backupId, 1234);
            });

        $this->artisan('backup:database')->assertExitCode(0);

        $this->assertSame(2, $attempts);
        $this->assertNotSame($backupIds[0], $backupIds[1]);
        $this->assertSame('completed', Cache::store('database')->get('database-backup:last-result')['status']);
    }

    public function test_deadline_alarm_interrupts_blocked_backup_work(): void
    {
        config(['backup.deadline_seconds' => 1]);

        $this->mock(DatabaseBackupService::class)
            ->shouldReceive('createBackup')
            ->once()
            ->andReturnUsing(function (): never {
                sleep(3);

                throw new BackupFailure('timeout', false);
            });

        $startedAt = hrtime(true);
        $this->artisan('backup:database')->assertExitCode(1);
        $durationSeconds = (hrtime(true) - $startedAt) / 1_000_000_000;

        $this->assertLessThan(2, $durationSeconds);
        $this->assertSame('failed', Cache::store('database')->get('database-backup:last-result')['status']);
    }

    public function test_overlapping_manual_backup_returns_already_running_without_starting_service(): void
    {
        $lock = Cache::store('database')->lock('database-backup', 110);
        $this->assertTrue($lock->get());

        try {
            $this->artisan('backup:database')
                ->expectsOutput('already_running')
                ->assertExitCode(1);

            $this->assertSame('already_running', Cache::store('database')->get('database-backup:last-result')['status']);
        } finally {
            $lock->release();
        }
    }
}
