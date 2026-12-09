<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PruneSyncDataTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(): User
    {
        return User::factory()->create();
    }

    public function test_prune_deletes_expired_chunks_and_old_versions(): void
    {
        $user = $this->makeUser();

        DB::table('sync_chunks')->insert([
            'user_id' => $user->id,
            'payload_sha256' => str_repeat('a', 64),
            'chunk_index' => 0,
            'total_chunks' => 2,
            'payload' => '{}',
            'created_at' => now()->subHours(2),
            'expires_at' => now()->subHour(),
        ]);
        DB::table('sync_chunks')->insert([
            'user_id' => $user->id,
            'payload_sha256' => str_repeat('b', 64),
            'chunk_index' => 0,
            'total_chunks' => 2,
            'payload' => '{}',
            'created_at' => now(),
            'expires_at' => now()->addHour(),
        ]);
        DB::table('sync_versions')->insert([
            'timestamp' => now()->subDays(40)->format('Y-m-d H:i:s.u'),
        ]);
        DB::table('sync_versions')->insert([
            'timestamp' => now()->format('Y-m-d H:i:s.u'),
        ]);

        $this->artisan('sync:prune')->assertSuccessful();

        $this->assertDatabaseMissing('sync_chunks', ['payload_sha256' => str_repeat('a', 64)]);
        $this->assertDatabaseHas('sync_chunks', ['payload_sha256' => str_repeat('b', 64)]);
        $this->assertDatabaseCount('sync_versions', 1);
    }

    public function test_prune_respects_the_days_option(): void
    {
        Carbon::setTestNow('2026-12-06 10:00:00.000000');

        DB::table('sync_versions')->insert([
            'timestamp' => '2026-11-26 10:00:00.000000', // 10 days old
        ]);
        DB::table('sync_versions')->insert([
            'timestamp' => '2026-12-05 10:00:00.000000', // 1 day old
        ]);

        $this->artisan('sync:prune --days=5')->assertSuccessful();

        $this->assertDatabaseCount('sync_versions', 1);
        $this->assertDatabaseMissing('sync_versions', [
            'timestamp' => '2026-11-26 10:00:00.000000',
        ]);
        $this->assertDatabaseHas('sync_versions', [
            'timestamp' => '2026-12-05 10:00:00.000000',
        ]);

        Carbon::setTestNow();
    }
}
