<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        DB::statement(<<<'SQL'
            CREATE TABLE active_timers (
                user_id BIGINT NOT NULL PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                status TEXT NOT NULL CHECK (status IN ('idle', 'running', 'paused')),
                current_session_type TEXT NOT NULL CHECK (current_session_type IN ('Focus', 'Short Break', 'Long Break')),
                current_session_count INTEGER NOT NULL,
                session_duration_seconds INTEGER NOT NULL,
                session_progress_seconds INTEGER NOT NULL,
                segment_started_at TIMESTAMPTZ NULL,
                ends_at TIMESTAMPTZ NULL,
                paused_remaining_seconds INTEGER NULL,
                timer_run_id UUID NULL,
                active_run_duration_seconds INTEGER NULL,
                adaptive_break_override_seconds INTEGER NULL,
                transition_id UUID NOT NULL,
                created_at TIMESTAMPTZ NOT NULL,
                updated_at TIMESTAMPTZ NOT NULL,
                synced_at TIMESTAMPTZ NOT NULL,
                CHECK (
                    (status = 'running'
                        AND segment_started_at IS NOT NULL
                        AND ends_at IS NOT NULL
                        AND paused_remaining_seconds IS NULL
                        AND timer_run_id IS NOT NULL)
                    OR (status = 'paused'
                        AND segment_started_at IS NULL
                        AND ends_at IS NULL
                        AND paused_remaining_seconds IS NOT NULL
                        AND timer_run_id IS NOT NULL)
                    OR (status = 'idle'
                        AND segment_started_at IS NULL
                        AND ends_at IS NULL
                        AND paused_remaining_seconds IS NULL
                        AND timer_run_id IS NULL
                        AND active_run_duration_seconds IS NULL)
                )
            )
            SQL);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('active_timers');
    }
};
