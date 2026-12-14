<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('background_assets', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->unsignedBigInteger('user_id');
            $table->text('title');
            $table->string('media_type');
            $table->text('content_type');
            $table->unsignedBigInteger('size_bytes');
            $table->timestampTz('created_at');
            $table->timestampTz('updated_at');
            $table->timestampTz('synced_at');
            $table->timestampTz('deleted_at')->nullable();

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->unique(['user_id', 'id'], 'background_assets_owner_id_unique');
            $table->index(
                ['user_id', 'deleted_at', 'created_at', 'id'],
                'background_assets_owner_collection_index',
            );
        });

        Schema::create('background_settings', function (Blueprint $table): void {
            $table->unsignedBigInteger('user_id')->primary();
            $table->uuid('active_background_id')->nullable();
            $table->timestampTz('created_at');
            $table->timestampTz('updated_at');
            $table->timestampTz('synced_at');

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign(['user_id', 'active_background_id'])
                ->references(['user_id', 'id'])
                ->on('background_assets')
                ->cascadeOnDelete();
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE background_assets ADD CONSTRAINT background_assets_media_type_check CHECK (media_type IN ('image', 'video'))");
            DB::statement('ALTER TABLE background_assets ADD CONSTRAINT background_assets_size_bytes_check CHECK (size_bytes > 0)');
            DB::statement('ALTER TABLE background_assets ADD CONSTRAINT background_assets_title_length_check CHECK (length(title) BETWEEN 1 AND 100)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('background_settings');
        Schema::dropIfExists('background_assets');
    }
};
