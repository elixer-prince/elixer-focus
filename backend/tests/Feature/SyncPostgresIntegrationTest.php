<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Tests\TestCase;

class SyncPostgresIntegrationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        $url = getenv('SYNC_PGSQL_TEST_URL');

        if (! $url) {
            self::markTestSkipped('Set SYNC_PGSQL_TEST_URL to a disposable PostgreSQL URL to run the sync integration check.');
        }

        config([
            'database.connections.pgsql_sync' => [
                'driver' => 'pgsql',
                'url' => $url,
                'host' => '127.0.0.1',
                'port' => '5432',
                'database' => 'laravel',
                'username' => 'root',
                'password' => '',
                'charset' => 'utf8',
                'prefix' => '',
                'prefix_indexes' => true,
                'search_path' => 'public',
                'sslmode' => 'require',
            ],
            'database.default' => 'pgsql_sync',
        ]);

        DB::purge('pgsql_sync');

        if (Schema::hasTable('users') && DB::table('users')->count() !== 0) {
            self::markTestSkipped('SYNC_PGSQL_TEST_URL must point to an empty disposable database.');
        }

        $this->artisan('migrate', [
            '--database' => 'pgsql_sync',
            '--force' => true,
        ])->assertExitCode(0);
    }

    public function test_sync_records_versions_on_postgres(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('web', ['data:read', 'data:write'])->plainTextToken;

        $now = now()->toIso8601String();

        $first = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'tasks' => [
                [
                    'id' => (string) Str::uuid(),
                    'title' => 'Postgres sync probe',
                    'category' => 'work',
                    'isCompleted' => false,
                    'isSelected' => false,
                    'createdAt' => $now,
                    'updatedAt' => $now,
                ],
            ],
        ]);

        $first->assertOk();
        $this->assertSame(1, (int) $first->json('data.serverVersion'));
        $this->assertSame(1, DB::table('sync_versions')->count());
        $this->assertSame(1, DB::table('tasks')->where('user_id', $user->id)->count());

        $second = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 1,
        ]);

        $second->assertOk();
        $this->assertSame(2, (int) $second->json('data.serverVersion'));
        $this->assertSame(2, DB::table('sync_versions')->count());
    }
}
