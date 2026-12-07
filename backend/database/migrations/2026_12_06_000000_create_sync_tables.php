<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tasks', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->string('category');
            $table->boolean('is_completed')->default(false);
            $table->boolean('is_selected')->default(false);
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->text('description')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->integer('default_duration_minutes')->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->timestamp('due_at')->nullable();
            $table->timestamp('deleted_at')->nullable();
            $table->unique(['user_id', 'id']);
            $table->index('user_id');
        });

        Schema::create('subtasks', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('task_id');
            $table->string('title');
            $table->boolean('is_completed')->default(false);
            $table->integer('position')->default(0);
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->uuid('parent_subtask_id')->nullable();
            $table->timestamp('deleted_at')->nullable();
            $table->unique(['user_id', 'id']);
            $table->index('user_id');
            $table->index('task_id');
        });

        Schema::create('journal_entries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('date');
            $table->text('content');
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->timestamp('deleted_at')->nullable();
            $table->unique(['user_id', 'id']);
            $table->index('user_id');
        });

        Schema::create('journal_notes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('daily_entry_id');
            $table->string('title');
            $table->text('content');
            $table->string('note_type');
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->uuid('session_id')->nullable();
            $table->string('mood')->nullable();
            $table->json('image_urls')->nullable();
            $table->timestamp('deleted_at')->nullable();
            $table->unique(['user_id', 'id']);
            $table->index('user_id');
            $table->index('daily_entry_id');
        });

        Schema::create('calendar_recurrence_series', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('task_id');
            $table->date('start_date');
            $table->boolean('is_active')->default(true);
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->timestamp('deleted_at')->nullable();
            $table->unique(['user_id', 'id']);
            $table->index('user_id');
            $table->index('task_id');
        });

        Schema::create('calendar_recurrence_rule_segments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('series_id');
            $table->date('effective_from');
            $table->string('frequency');
            $table->integer('interval');
            $table->json('weekdays')->nullable();
            $table->string('monthly_mode')->nullable();
            $table->integer('month_day')->nullable();
            $table->integer('weekday')->nullable();
            $table->text('weekday_ordinal')->nullable();
            $table->string('start_time')->nullable();
            $table->integer('duration_minutes')->nullable();
            $table->date('effective_through')->nullable();
            $table->date('end_date')->nullable();
            $table->integer('occurrence_count')->nullable();
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->timestamp('deleted_at')->nullable();
            $table->unique(['user_id', 'id']);
            $table->index('user_id');
            $table->index('series_id');
        });

        Schema::create('calendar_scheduled_occurrences', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('task_id');
            $table->uuid('series_id')->nullable();
            $table->uuid('segment_id')->nullable();
            $table->date('date');
            $table->string('start_time')->nullable();
            $table->integer('duration_minutes')->nullable();
            $table->string('title');
            $table->text('description')->nullable();
            $table->string('category');
            $table->boolean('is_completed')->default(false);
            $table->timestamp('completed_at')->nullable();
            $table->boolean('is_skipped')->default(false);
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->timestamp('deleted_at')->nullable();
            $table->unique(['user_id', 'id']);
            $table->index('user_id');
            $table->index('task_id');
            $table->index('series_id');
        });

        Schema::create('sleep_schedule_settings', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->integer('target_sleep_duration_minutes');
            $table->string('wake_time')->nullable();
            $table->string('bed_time_override')->nullable();
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->timestamp('deleted_at')->nullable();
        });

        Schema::create('sleep_actual_records', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('sleep_date');
            $table->bigInteger('bed_at');
            $table->bigInteger('wake_at')->nullable();
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->timestamp('deleted_at')->nullable();
            $table->unique(['user_id', 'id']);
            $table->index('user_id');
        });

        Schema::create('sleep_recovery_entries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->json('legacy_event');
            $table->string('reason');
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->timestamp('deleted_at')->nullable();
            $table->unique(['user_id', 'id']);
            $table->index('user_id');
        });

        Schema::create('brain_dump_thoughts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->text('content');
            $table->string('last_mutation_id');
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->timestamp('deleted_at')->nullable();
            $table->unique(['user_id', 'id']);
            $table->index('user_id');
        });

        Schema::create('timer_settings', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->integer('focus_duration');
            $table->integer('short_break_duration');
            $table->integer('long_break_duration');
            $table->integer('session_count_limit');
            $table->boolean('attribute_session_overrun')->default(false);
            $table->string('timer_mode');
            // JS numbers are doubles; decimal precision would corrupt ratios like 1/3.
            $table->double('adaptive_break_ratio');
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->timestamp('deleted_at')->nullable();
        });

        Schema::create('completed_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('session_type');
            $table->integer('duration_in_seconds');
            $table->timestamp('completed_at');
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->string('idempotency_key')->nullable();
            $table->timestamp('deleted_at')->nullable();
            $table->unique(['user_id', 'id']);
            $table->index('user_id');
            $table->index('idempotency_key');
        });

        Schema::create('tracked_intervals', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('kind');
            $table->timestamp('started_at');
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->timestamp('ended_at')->nullable();
            $table->uuid('session_id')->nullable();
            $table->string('idempotency_key')->nullable();
            $table->timestamp('deleted_at')->nullable();
            $table->unique(['user_id', 'id']);
            $table->index('user_id');
            $table->index('idempotency_key');
        });

        Schema::create('profiles', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->string('display_name');
            $table->text('bio')->nullable();
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
        });

        Schema::create('music_songs', function (Blueprint $table) {
            // Client song ids are YouTube video ids, not UUIDs, so the same id
            // can appear for many users. The primary key must be scoped to the
            // user or a second user's sync collides on the global id.
            $table->string('id');
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->string('src');
            $table->boolean('is_custom')->default(false);
            $table->timestamp('created_at');
            $table->timestamp('updated_at');
            $table->timestamp('deleted_at')->nullable();
            $table->primary(['user_id', 'id']);
            $table->index('user_id');
        });

        Schema::create('sync_versions', function (Blueprint $table) {
            $table->bigIncrements('version');
            $table->timestamp('timestamp');
        });

        Schema::create('sync_chunks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('payload_sha256', 64);
            $table->integer('chunk_index');
            $table->integer('total_chunks');
            $table->json('payload');
            $table->timestamp('created_at');
            $table->timestamp('expires_at');
            // A retried chunk must reuse its row, never duplicate it, or the
            // merged payload doubles and the upload can never complete.
            $table->unique(['user_id', 'payload_sha256', 'chunk_index']);
            $table->index('expires_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sync_chunks');
        Schema::dropIfExists('sync_versions');
        Schema::dropIfExists('music_songs');
        Schema::dropIfExists('profiles');
        Schema::dropIfExists('tracked_intervals');
        Schema::dropIfExists('completed_sessions');
        Schema::dropIfExists('timer_settings');
        Schema::dropIfExists('brain_dump_thoughts');
        Schema::dropIfExists('sleep_recovery_entries');
        Schema::dropIfExists('sleep_actual_records');
        Schema::dropIfExists('sleep_schedule_settings');
        Schema::dropIfExists('calendar_scheduled_occurrences');
        Schema::dropIfExists('calendar_recurrence_rule_segments');
        Schema::dropIfExists('calendar_recurrence_series');
        Schema::dropIfExists('journal_notes');
        Schema::dropIfExists('journal_entries');
        Schema::dropIfExists('subtasks');
        Schema::dropIfExists('tasks');
    }
};
