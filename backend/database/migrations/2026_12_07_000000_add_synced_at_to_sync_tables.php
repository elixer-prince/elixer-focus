<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * synced_at is stamped by the server on every upsert and drives the
     * incremental pull cursor. updated_at stays client owned for last write
     * wins, so rows written after a client's cursor with an older client
     * timestamp (late offline flushes, first sign in migration) would
     * otherwise never be pulled.
     */
    private const TABLES = [
        'tasks',
        'subtasks',
        'journal_entries',
        'journal_notes',
        'calendar_recurrence_series',
        'calendar_recurrence_rule_segments',
        'calendar_scheduled_occurrences',
        'sleep_schedule_settings',
        'sleep_actual_records',
        'sleep_recovery_entries',
        'brain_dump_thoughts',
        'timer_settings',
        'completed_sessions',
        'tracked_intervals',
        'profiles',
        'music_songs',
    ];

    public function up(): void
    {
        foreach (self::TABLES as $tableName) {
            Schema::table($tableName, function (Blueprint $table) {
                $table->timestamp('synced_at')->nullable()->after('updated_at');
            });

            // Backfill with the migration time so the next sync re delivers
            // every row once. Clients merge by id, so the replay is
            // idempotent, and accounts stuck on the old cursor heal.
            DB::table($tableName)->update(['synced_at' => now()]);
        }
    }

    public function down(): void
    {
        foreach (self::TABLES as $tableName) {
            Schema::table($tableName, function (Blueprint $table) {
                $table->dropColumn('synced_at');
            });
        }
    }
};
