<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->timestamp('deletion_pending_at')->nullable();
        });

        DB::statement(
            'CREATE UNIQUE INDEX auth_audit_account_deletion_outcome_request_unique '
            .'ON auth_audit_events (request_uuid, outcome) '
            ."WHERE event = 'account_deletion' AND outcome IN ('accepted', 'success') AND request_uuid IS NOT NULL",
        );
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS auth_audit_account_deletion_outcome_request_unique');

        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn('deletion_pending_at');
        });
    }
};
