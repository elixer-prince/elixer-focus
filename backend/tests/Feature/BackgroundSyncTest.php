<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class BackgroundSyncTest extends TestCase
{
    use RefreshDatabase;

    public function test_initial_background_sync_returns_full_owner_state_ahead_of_global_cursor(): void
    {
        $user = User::factory()->create();
        $assetId = (string) Str::uuid();
        $timestamp = '2026-12-14 08:00:00.000000';
        $this->insertAsset($user, $assetId, $timestamp);
        DB::table('background_settings')->insert([
            'user_id' => $user->id,
            'active_background_id' => $assetId,
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
            'synced_at' => $timestamp,
        ]);
        $token = $user->createToken('web', ['data:read', 'data:write'])->plainTextToken;

        $this->withToken($token)
            ->postJson('/api/sync', [
                'lastSyncVersion' => 999,
                'backgroundInitialSync' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.backgroundAssets.0.id', $assetId)
            ->assertJsonPath('data.backgroundSettings.activeBackgroundId', $assetId)
            ->assertJsonMissingPath('data.backgroundAssets.0.objectKey')
            ->assertJsonMissingPath('data.backgroundAssets.0.url');
    }

    public function test_sync_cannot_write_asset_tombstones_or_select_an_unowned_asset(): void
    {
        $user = User::factory()->create();
        $assetId = (string) Str::uuid();
        $timestamp = '2026-12-14T08:00:00.000Z';
        $this->insertAsset($user, $assetId, '2026-12-14 08:00:00.000000');
        $token = $user->createToken('web', ['data:read', 'data:write'])->plainTextToken;

        $this->withToken($token)
            ->postJson('/api/sync', [
                'lastSyncVersion' => 0,
                'backgroundAssets' => [[
                    'id' => $assetId,
                    'title' => 'A background',
                    'mediaType' => 'image',
                    'contentType' => 'image/png',
                    'sizeBytes' => 1024,
                    'createdAt' => $timestamp,
                    'updatedAt' => $timestamp,
                    'deletedAt' => $timestamp,
                ]],
            ])
            ->assertUnprocessable();

        $this->assertDatabaseHas('background_assets', [
            'id' => $assetId,
            'deleted_at' => null,
        ]);

        $this->withToken($token)
            ->postJson('/api/sync', [
                'lastSyncVersion' => 0,
                'backgroundSettings' => [[
                    'activeBackgroundId' => (string) Str::uuid(),
                    'createdAt' => $timestamp,
                    'updatedAt' => $timestamp,
                ]],
            ])
            ->assertUnprocessable();
    }

    private function insertAsset(User $user, string $assetId, string $timestamp): void
    {
        DB::table('background_assets')->insert([
            'id' => $assetId,
            'user_id' => $user->id,
            'title' => 'A background',
            'media_type' => 'image',
            'content_type' => 'image/png',
            'size_bytes' => 1024,
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
            'synced_at' => $timestamp,
            'deleted_at' => null,
        ]);
    }
}
