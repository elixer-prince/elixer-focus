<?php

use App\Services\DatabaseBackup\BackupObjectStore;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('auth:prune-unverified')->daily()->withoutOverlapping();
Schedule::command('sanctum:prune-expired --hours=0')->daily()->withoutOverlapping();
Schedule::command('auth:prune-audit-events')->daily()->withoutOverlapping();
Schedule::command('sync:prune')->daily()->withoutOverlapping();
Schedule::command('queue:prune-failed --hours=168')->daily()->withoutOverlapping();
Schedule::command('backgrounds:cleanup')->hourly()->withoutOverlapping(10);
Schedule::command('account-deletions:reconcile')->hourly()->withoutOverlapping(60);

Schedule::command('backup:database')
    ->everyMinute()
    ->when(function (): bool {
        $now = CarbonImmutable::now('UTC');

        if ($now->format('H:i') < '03:17') {
            return false;
        }

        return ! app(BackupObjectStore::class)->hasVerifiedBackupForDay($now->startOfDay());
    });
