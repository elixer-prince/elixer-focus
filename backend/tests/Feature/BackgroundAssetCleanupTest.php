<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\Backgrounds\BackgroundAssetService;
use App\Services\Backgrounds\BackgroundObjectStore;
use App\Services\Backgrounds\BackgroundStorageException;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class BackgroundAssetCleanupTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['cache.default' => 'array']);
        Cache::flush();
    }

    public function test_sweep_removes_only_pending_and_unreferenced_objects_older_than_a_day(): void
    {
        $user = User::factory()->create();
        $liveAssetId = (string) Str::uuid();
        $this->insertAsset($user, $liveAssetId);
        $old = CarbonImmutable::now('UTC')->subHours(25);
        $recent = CarbonImmutable::now('UTC')->subHours(1);
        $storage = \Mockery::mock(BackgroundObjectStore::class);
        $storage->shouldReceive('page')->with('pending/', null, 250)->once()->andReturn([
            'objects' => [
                ['key' => "pending/{$user->id}/old/attempt", 'lastModified' => $old],
                ['key' => "pending/{$user->id}/recent/attempt", 'lastModified' => $recent],
            ],
            'hasMore' => false,
        ]);
        $storage->shouldReceive('page')->with('assets/', null, 250)->once()->andReturn([
            'objects' => [
                ['key' => "assets/{$user->id}/{$liveAssetId}", 'lastModified' => $old],
                ['key' => 'assets/'.$user->id.'/'.Str::uuid(), 'lastModified' => $old],
                ['key' => 'assets/not-an-account/invalid', 'lastModified' => $old],
            ],
            'hasMore' => false,
        ]);
        $storage->shouldReceive('deleteKeys')->once()->with([
            "pending/{$user->id}/old/attempt",
        ]);
        $storage->shouldReceive('deleteKeys')->once()->withArgs(function (array $keys) use ($user): bool {
            return count($keys) === 1 && str_starts_with($keys[0], "assets/{$user->id}/");
        });

        $result = (new BackgroundAssetService($storage))->sweepUnreferencedObjects();

        $this->assertSame(['pending' => 1, 'unreferenced' => 1], $result);
        $this->assertDatabaseHas('background_assets', ['id' => $liveAssetId]);
    }

    public function test_cleanup_resumes_from_the_last_key_and_resets_after_the_final_page(): void
    {
        $old = CarbonImmutable::now('UTC')->subHours(25);
        $storage = \Mockery::mock(BackgroundObjectStore::class);
        $storage->shouldReceive('page')->with('pending/', null, 250)->once()->andReturn([
            'objects' => [['key' => 'pending/1/first', 'lastModified' => $old]],
            'hasMore' => true,
        ]);
        $storage->shouldReceive('page')->with('assets/', null, 250)->once()->andReturn([
            'objects' => [],
            'hasMore' => false,
        ]);
        $storage->shouldReceive('deleteKeys')->once()->with(['pending/1/first']);

        (new BackgroundAssetService($storage))->sweepUnreferencedObjects();

        $this->assertSame(
            'pending/1/first',
            Cache::get('backgrounds:cleanup:pending-cursor'),
        );

        $nextStorage = \Mockery::mock(BackgroundObjectStore::class);
        $nextStorage->shouldReceive('page')->with('pending/', 'pending/1/first', 250)->once()->andReturn([
            'objects' => [['key' => 'pending/1/second', 'lastModified' => $old]],
            'hasMore' => false,
        ]);
        $nextStorage->shouldReceive('page')->with('assets/', null, 250)->once()->andReturn([
            'objects' => [],
            'hasMore' => false,
        ]);
        $nextStorage->shouldReceive('deleteKeys')->once()->with(['pending/1/second']);

        (new BackgroundAssetService($nextStorage))->sweepUnreferencedObjects();

        $this->assertNull(Cache::get('backgrounds:cleanup:pending-cursor'));
    }

    public function test_account_purge_deletes_r2_objects_before_local_metadata(): void
    {
        $user = User::factory()->create();
        $assetId = (string) Str::uuid();
        $this->insertAsset($user, $assetId);
        DB::table('background_settings')->insert([
            'user_id' => $user->id,
            'active_background_id' => $assetId,
            'created_at' => now(),
            'updated_at' => now(),
            'synced_at' => now(),
        ]);
        $storage = \Mockery::mock(BackgroundObjectStore::class);
        $storage->shouldReceive('pendingPrefix')->once()->with($user->id)->andReturn("pending/{$user->id}/");
        $storage->shouldReceive('assetsPrefix')->once()->with($user->id)->andReturn("assets/{$user->id}/");
        $storage->shouldReceive('objects')->with("pending/{$user->id}/")->twice()->andReturn([
            ['key' => "pending/{$user->id}/{$assetId}/attempt"],
        ], []);
        $storage->shouldReceive('objects')->with("assets/{$user->id}/")->twice()->andReturn([
            ['key' => "assets/{$user->id}/{$assetId}"],
        ], []);
        $storage->shouldReceive('deleteKeys')->once()->with([
            "pending/{$user->id}/{$assetId}/attempt",
            "assets/{$user->id}/{$assetId}",
        ]);

        (new BackgroundAssetService($storage))->purgeAccountMedia($user->id);

        $this->assertDatabaseMissing('background_assets', ['id' => $assetId]);
        $this->assertDatabaseMissing('background_settings', ['user_id' => $user->id]);
    }

    public function test_account_purge_keeps_metadata_when_object_deletion_fails(): void
    {
        $user = User::factory()->create();
        $assetId = (string) Str::uuid();
        $this->insertAsset($user, $assetId);
        $storage = \Mockery::mock(BackgroundObjectStore::class);
        $storage->shouldReceive('pendingPrefix')->once()->with($user->id)->andReturn("pending/{$user->id}/");
        $storage->shouldReceive('assetsPrefix')->once()->with($user->id)->andReturn("assets/{$user->id}/");
        $storage->shouldReceive('objects')->with("pending/{$user->id}/")->once()->andReturn([]);
        $storage->shouldReceive('objects')->with("assets/{$user->id}/")->once()->andReturn([
            ['key' => "assets/{$user->id}/{$assetId}"],
        ]);
        $storage->shouldReceive('deleteKeys')->once()->andThrow(
            new BackgroundStorageException('R2 unavailable.'),
        );

        try {
            (new BackgroundAssetService($storage))->purgeAccountMedia($user->id);
            $this->fail('The purge should stop when object deletion fails.');
        } catch (BackgroundStorageException) {
            $this->assertDatabaseHas('background_assets', ['id' => $assetId]);
        }
    }

    public function test_ac_11_account_purge_keeps_metadata_until_r2_confirms_all_objects_are_gone(): void
    {
        $user = User::factory()->create();
        $assetId = (string) Str::uuid();
        $this->insertAsset($user, $assetId);
        $pendingPrefix = "pending/{$user->id}/";
        $assetsPrefix = "assets/{$user->id}/";
        $pendingKey = $pendingPrefix.$assetId.'/'.Str::uuid();
        $storage = \Mockery::mock(BackgroundObjectStore::class);
        $storage->shouldReceive('pendingPrefix')->once()->with($user->id)->andReturn($pendingPrefix);
        $storage->shouldReceive('assetsPrefix')->once()->with($user->id)->andReturn($assetsPrefix);
        $storage->shouldReceive('objects')
            ->with($pendingPrefix)
            ->andReturn([['key' => $pendingKey]], [['key' => $pendingKey]]);
        $storage->shouldReceive('objects')->with($assetsPrefix)->andReturn([], []);
        $storage->shouldReceive('deleteKeys')->once()->with([$pendingKey]);

        $failed = false;
        try {
            (new BackgroundAssetService($storage))->purgeAccountMedia($user->id);
        } catch (BackgroundStorageException) {
            $failed = true;
        }

        $this->assertTrue($failed, 'The purge should fail when R2 still lists account media.');
        $this->assertDatabaseHas('background_assets', ['id' => $assetId]);
    }

    private function insertAsset(User $user, string $assetId): void
    {
        $timestamp = now()->utc()->format('Y-m-d H:i:s.u');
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
