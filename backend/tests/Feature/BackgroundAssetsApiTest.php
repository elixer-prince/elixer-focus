<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\Backgrounds\BackgroundObjectStore;
use App\Services\Backgrounds\BackgroundStorageException;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class BackgroundAssetsApiTest extends TestCase
{
    use RefreshDatabase;

    private function token(User $user, array $abilities = ['data:read', 'data:write']): string
    {
        return $user->createToken('web', $abilities)->plainTextToken;
    }

    public function test_guest_cannot_request_a_signed_upload_url(): void
    {
        $this->postJson('/api/background-assets/upload-url', [
            'assetId' => (string) Str::uuid(),
            'contentType' => 'image/png',
            'sizeBytes' => 100,
        ])->assertUnauthorized();
    }

    public function test_upload_url_is_issued_for_the_authenticated_owner(): void
    {
        $user = User::factory()->create();
        $assetId = (string) Str::uuid();
        $storage = \Mockery::mock(BackgroundObjectStore::class);
        $storage->shouldReceive('uploadUrl')
            ->once()
            ->with($user->id, $assetId, \Mockery::type('string'), 'image/png')
            ->andReturn([
                'uploadUrl' => 'https://private.example/upload',
                'expiresAt' => '2026-12-14T08:30:00.000Z',
            ]);
        $this->app->instance(BackgroundObjectStore::class, $storage);

        $response = $this->withToken($this->token($user))
            ->postJson('/api/background-assets/upload-url', [
                'assetId' => $assetId,
                'contentType' => 'image/png',
                'sizeBytes' => 1024,
            ])
            ->assertOk()
            ->assertJsonPath('data.uploadUrl', 'https://private.example/upload');

        $this->assertTrue(Str::isUuid($response->json('data.uploadAttemptId')));

        $this->assertDatabaseMissing('background_assets', ['id' => $assetId]);
    }

    public function test_completion_registers_only_server_verified_image_metadata(): void
    {
        $user = User::factory()->create();
        $assetId = (string) Str::uuid();
        $attemptId = (string) Str::uuid();
        $createdAt = '2026-12-14T08:00:00.000Z';
        $updatedAt = '2026-12-14T08:01:00.000Z';
        $storage = \Mockery::mock(BackgroundObjectStore::class);
        $storage->shouldReceive('inspectPendingObject')
            ->once()
            ->with($user->id, $assetId, $attemptId)
            ->andReturn([
                'sizeBytes' => 2048,
                'contentType' => 'image/png',
                'width' => 1200,
                'height' => 800,
                'matchesStoredLength' => true,
            ]);
        $storage->shouldReceive('copyToFinal')->once();
        $storage->shouldReceive('deletePendingObject')->once();
        $storage->shouldReceive('readUrl')->once()->andReturn([
            'url' => 'https://private.example/read',
            'expiresAt' => '2026-12-14T09:00:00.000Z',
        ]);
        $this->app->instance(BackgroundObjectStore::class, $storage);

        $this->withToken($this->token($user))
            ->postJson("/api/background-assets/{$assetId}/complete", [
                'uploadAttemptId' => $attemptId,
                'title' => 'Quiet morning',
                'createdAt' => $createdAt,
                'updatedAt' => $updatedAt,
            ])
            ->assertOk()
            ->assertJsonPath('data.asset.id', $assetId)
            ->assertJsonPath('data.asset.mediaType', 'image')
            ->assertJsonPath('data.asset.contentType', 'image/png')
            ->assertJsonPath('data.asset.sizeBytes', 2048)
            ->assertJsonPath('data.previewUrl', 'https://private.example/read');

        $this->assertDatabaseHas('background_assets', [
            'id' => $assetId,
            'user_id' => $user->id,
            'title' => 'Quiet morning',
            'size_bytes' => 2048,
        ]);
        $cursorTime = CarbonImmutable::parse(
            DB::table('sync_versions')->orderByDesc('timestamp')->value('timestamp'),
        );
        $changeTime = CarbonImmutable::parse(
            DB::table('background_assets')->where('id', $assetId)->value('synced_at'),
        );
        $this->assertTrue($changeTime->greaterThan($cursorTime));
    }

    public function test_completion_rejects_unverified_content_without_registering_it(): void
    {
        $user = User::factory()->create();
        $assetId = (string) Str::uuid();
        $attemptId = (string) Str::uuid();
        $storage = \Mockery::mock(BackgroundObjectStore::class);
        $storage->shouldReceive('inspectPendingObject')->once()->andReturn([
            'sizeBytes' => 2048,
            'contentType' => 'application/octet-stream',
            'matchesStoredLength' => true,
        ]);
        $this->app->instance(BackgroundObjectStore::class, $storage);

        $this->withToken($this->token($user))
            ->postJson("/api/background-assets/{$assetId}/complete", [
                'uploadAttemptId' => $attemptId,
                'title' => 'Not an image',
                'createdAt' => now()->toIso8601String(),
                'updatedAt' => now()->toIso8601String(),
            ])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Choose a JPEG, PNG, WebP, MP4, or WebM file.');

        $this->assertDatabaseMissing('background_assets', ['id' => $assetId]);
    }

    public function test_completion_accepts_a_verified_video_without_server_duration_parsing(): void
    {
        $user = User::factory()->create();
        $assetId = (string) Str::uuid();
        $attemptId = (string) Str::uuid();
        $storage = \Mockery::mock(BackgroundObjectStore::class);
        $storage->shouldReceive('inspectPendingObject')->once()->andReturn([
            'sizeBytes' => 2048,
            'contentType' => 'video/mp4',
            'matchesStoredLength' => true,
        ]);
        $storage->shouldReceive('copyToFinal')->once();
        $storage->shouldReceive('deletePendingObject')->once();
        $storage->shouldReceive('readUrl')->once()->andReturn([
            'url' => 'https://private.example/video',
            'expiresAt' => '2026-12-14T09:00:00.000Z',
        ]);
        $this->app->instance(BackgroundObjectStore::class, $storage);

        $this->withToken($this->token($user))
            ->postJson("/api/background-assets/{$assetId}/complete", [
                'uploadAttemptId' => $attemptId,
                'title' => 'A short clip',
                'createdAt' => now()->toIso8601String(),
                'updatedAt' => now()->toIso8601String(),
            ])
            ->assertOk()
            ->assertJsonPath('data.asset.mediaType', 'video')
            ->assertJsonPath('data.asset.contentType', 'video/mp4');

        $this->assertDatabaseHas('background_assets', [
            'id' => $assetId,
            'media_type' => 'video',
            'content_type' => 'video/mp4',
        ]);
    }

    public function test_completion_rechecks_capacity_after_an_upload_url_was_issued(): void
    {
        $user = User::factory()->create();
        for ($index = 0; $index < 9; $index++) {
            $this->insertAsset($user, (string) Str::uuid());
        }

        $assetId = (string) Str::uuid();
        $storage = \Mockery::mock(BackgroundObjectStore::class);
        $storage->shouldReceive('uploadUrl')->once()->andReturn([
            'uploadUrl' => 'https://private.example/upload',
            'expiresAt' => '2026-12-14T08:30:00.000Z',
            'uploadAttemptId' => (string) Str::uuid(),
        ]);
        $storage->shouldReceive('inspectPendingObject')->once()->andReturn([
            'sizeBytes' => 1024,
            'contentType' => 'image/png',
            'width' => 100,
            'height' => 100,
            'matchesStoredLength' => true,
        ]);
        $storage->shouldReceive('copyToFinal')->once();
        $storage->shouldReceive('deletePendingObject')->once();
        $storage->shouldNotReceive('readUrl');
        $this->app->instance(BackgroundObjectStore::class, $storage);
        $token = $this->token($user);

        $upload = $this->withToken($token)
            ->postJson('/api/background-assets/upload-url', [
                'assetId' => $assetId,
                'contentType' => 'image/png',
                'sizeBytes' => 1024,
            ])
            ->assertOk();

        $this->insertAsset($user, (string) Str::uuid());

        $this->withToken($token)
            ->postJson("/api/background-assets/{$assetId}/complete", [
                'uploadAttemptId' => $upload->json('data.uploadAttemptId'),
                'title' => 'Last slot race',
                'createdAt' => now()->toIso8601String(),
                'updatedAt' => now()->toIso8601String(),
            ])
            ->assertStatus(409)
            ->assertJsonPath('message', 'You can save up to ten backgrounds.');

        $this->assertSame(10, DB::table('background_assets')->where('user_id', $user->id)->count());
        $this->assertDatabaseMissing('background_assets', ['id' => $assetId]);
    }

    public function test_completion_retry_returns_the_existing_asset_without_copying_again(): void
    {
        $user = User::factory()->create();
        $assetId = (string) Str::uuid();
        $this->insertAsset($user, $assetId);
        $storage = \Mockery::mock(BackgroundObjectStore::class);
        $storage->shouldReceive('readUrl')->once()->andReturn([
            'url' => 'https://private.example/read',
            'expiresAt' => '2026-12-14T09:00:00.000Z',
        ]);
        $this->app->instance(BackgroundObjectStore::class, $storage);

        $this->withToken($this->token($user))
            ->postJson("/api/background-assets/{$assetId}/complete", [
                'uploadAttemptId' => (string) Str::uuid(),
                'title' => 'A different retry title',
                'createdAt' => now()->toIso8601String(),
                'updatedAt' => now()->toIso8601String(),
            ])
            ->assertOk()
            ->assertJsonPath('data.asset.title', 'A background')
            ->assertJsonPath('data.previewUrl', 'https://private.example/read');

        $this->assertDatabaseCount('background_assets', 1);
    }

    public function test_another_account_cannot_read_an_asset(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $assetId = (string) Str::uuid();
        $this->insertAsset($owner, $assetId);
        $this->app->instance(BackgroundObjectStore::class, \Mockery::mock(BackgroundObjectStore::class));

        $this->withToken($this->token($otherUser))
            ->getJson("/api/background-assets/{$assetId}/read-url")
            ->assertNotFound();
    }

    public function test_r2_delete_failure_keeps_the_asset_and_active_choice_until_retry(): void
    {
        $user = User::factory()->create();
        $assetId = (string) Str::uuid();
        $this->insertAsset($user, $assetId);
        $this->insertSettings($user, $assetId);
        $storage = \Mockery::mock(BackgroundObjectStore::class);
        $attempt = 0;
        $storage->shouldReceive('deleteObject')
            ->twice()
            ->andReturnUsing(static function () use (&$attempt): void {
                $attempt++;
                if ($attempt === 1) {
                    throw new BackgroundStorageException('R2 unavailable.');
                }
            });
        $this->app->instance(BackgroundObjectStore::class, $storage);
        $token = $this->token($user);
        $timestamps = [
            'updatedAt' => '2026-12-14T08:00:00.000Z',
            'deletedAt' => '2026-12-14T08:00:00.000Z',
        ];

        $this->withToken($token)
            ->deleteJson("/api/background-assets/{$assetId}", $timestamps)
            ->assertStatus(503);

        $this->assertDatabaseHas('background_assets', [
            'id' => $assetId,
            'deleted_at' => null,
        ]);
        $this->assertDatabaseHas('background_settings', [
            'user_id' => $user->id,
            'active_background_id' => $assetId,
        ]);

        $this->withToken($token)
            ->deleteJson("/api/background-assets/{$assetId}", $timestamps)
            ->assertOk()
            ->assertJsonPath('data.backgroundSettings.activeBackgroundId', null);

        $this->assertDatabaseHas('background_assets', [
            'id' => $assetId,
            'deleted_at' => '2026-12-14 08:00:00.000000',
        ]);
        $this->assertDatabaseHas('background_settings', [
            'user_id' => $user->id,
            'active_background_id' => null,
        ]);
    }

    private function insertAsset(User $user, string $assetId): void
    {
        $timestamp = '2026-12-14 08:00:00.000000';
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

    private function insertSettings(User $user, string $assetId): void
    {
        $timestamp = '2026-12-14 08:00:00.000000';
        DB::table('background_settings')->insert([
            'user_id' => $user->id,
            'active_background_id' => $assetId,
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
            'synced_at' => $timestamp,
        ]);
    }
}
