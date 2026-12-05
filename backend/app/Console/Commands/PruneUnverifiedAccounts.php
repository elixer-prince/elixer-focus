<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Services\AuthAuditLogger;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class PruneUnverifiedAccounts extends Command
{
    protected $signature = 'auth:prune-unverified';

    protected $description = 'Delete unverified accounts older than 30 days';

    public function handle(AuthAuditLogger $auditLogger): int
    {
        $cutoff = now()->subDays(30);

        User::query()
            ->whereNull('email_verified_at')
            ->where('created_at', '<=', $cutoff)
            ->orderBy('id')
            ->chunkById(100, function ($users) use ($auditLogger): void {
                foreach ($users as $user) {
                    DB::transaction(function () use ($user, $auditLogger): void {
                        $auditLogger->record('unverified_account_cleanup', 'success', $user, scheduled: true);
                        $user->tokens()->delete();
                        DB::table('password_reset_tokens')->where('email', $user->email)->delete();
                        $user->delete();
                    });
                }
            });

        return self::SUCCESS;
    }
}
