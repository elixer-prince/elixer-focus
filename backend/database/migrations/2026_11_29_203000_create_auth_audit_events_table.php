<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('auth_audit_events', function (Blueprint $table) {
            $table->id();
            $table->string('event', 64);
            $table->string('outcome', 32);
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('client_label', 16)->nullable();
            $table->uuid('request_uuid')->nullable();
            $table->timestamp('created_at');
            $table->index('created_at');
            $table->index(['user_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('auth_audit_events');
    }
};
