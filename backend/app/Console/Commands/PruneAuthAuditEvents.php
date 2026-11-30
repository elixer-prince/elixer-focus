<?php

namespace App\Console\Commands;

use App\Models\AuthAuditEvent;
use Illuminate\Console\Command;

class PruneAuthAuditEvents extends Command
{
    protected $signature = 'auth:prune-audit-events';

    protected $description = 'Delete authentication audit events older than 90 days';

    public function handle(): int
    {
        AuthAuditEvent::query()
            ->where('created_at', '<', now()->subDays(90))
            ->delete();

        return self::SUCCESS;
    }
}
