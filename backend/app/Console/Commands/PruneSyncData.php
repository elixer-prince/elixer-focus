<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class PruneSyncData extends Command
{
    protected $signature = 'sync:prune {--days=30 : Drop sync versions older than this many days}';

    protected $description = 'Delete expired sync chunks and old sync version rows';

    public function handle(): int
    {
        $expiredChunks = DB::table('sync_chunks')
            ->where('expires_at', '<', now())
            ->delete();

        $oldVersions = DB::table('sync_versions')
            ->where('timestamp', '<', now()->subDays((int) $this->option('days')))
            ->delete();

        $this->info("Pruned {$expiredChunks} expired chunks and {$oldVersions} old sync versions.");

        return self::SUCCESS;
    }
}