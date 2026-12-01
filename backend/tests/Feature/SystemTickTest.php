<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class SystemTickTest extends TestCase
{
    use RefreshDatabase;

    private const TICK_SECRET = 'test-system-tick-secret-long-enough';

    protected function setUp(): void
    {
        parent::setUp();

        config()->set('services.system_tick.secret', self::TICK_SECRET);
    }

    public function test_tick_rejects_missing_and_invalid_authorization(): void
    {
        $this->postJson('/api/system/tick')->assertUnauthorized();

        $this->withHeader('Authorization', 'Bearer wrong-secret')
            ->postJson('/api/system/tick')
            ->assertUnauthorized();
    }

    public function test_tick_fails_closed_when_the_secret_is_not_configured(): void
    {
        config()->set('services.system_tick.secret', null);

        $this->postJson('/api/system/tick')
            ->assertStatus(503)
            ->assertJsonPath('message', 'System tick is not configured.');
    }

    public function test_tick_fails_closed_when_the_configured_secret_is_too_short(): void
    {
        config()->set('services.system_tick.secret', 'short-secret');

        $this->withHeader('Authorization', 'Bearer short-secret')
            ->postJson('/api/system/tick')
            ->assertStatus(503)
            ->assertJsonPath('message', 'System tick is not configured.');
    }

    public function test_tick_rate_limits_failed_authorization_attempts(): void
    {
        for ($attempt = 0; $attempt < 10; $attempt++) {
            $this->withHeader('Authorization', 'Bearer wrong-secret')
                ->postJson('/api/system/tick')
                ->assertUnauthorized();
        }

        $this->withHeader('Authorization', 'Bearer wrong-secret')
            ->postJson('/api/system/tick')
            ->assertTooManyRequests();
    }

    public function test_valid_tick_runs_only_the_bounded_queue_and_scheduler_commands(): void
    {
        config()->set('auth_api.enabled', false);

        Artisan::shouldReceive('call')
            ->once()
            ->with('queue:work', [
                'connection' => 'database',
                '--stop-when-empty' => true,
                '--max-jobs' => 10,
                '--max-time' => 20,
                '--sleep' => 1,
                '--timeout' => 20,
            ])
            ->andReturn(0);
        Artisan::shouldReceive('call')
            ->once()
            ->with('schedule:run')
            ->andReturn(0);

        $this->withHeader('Authorization', 'Bearer '.self::TICK_SECRET)
            ->postJson('/api/system/tick', ['command' => 'migrate'])
            ->assertOk()
            ->assertJsonPath('data.status', 'completed');
    }

    public function test_overlapping_ticks_skip_work_when_the_shared_lock_is_held(): void
    {
        $lock = Cache::store('database')->lock('system-tick', 120);
        $this->assertTrue($lock->get());

        Artisan::shouldReceive('call')->never();

        $this->withHeader('Authorization', 'Bearer '.self::TICK_SECRET)
            ->postJson('/api/system/tick')
            ->assertOk()
            ->assertJsonPath('data.status', 'already_running');

        $lock->release();
    }

    public function test_tick_releases_the_shared_lock_when_queue_work_fails(): void
    {
        Artisan::shouldReceive('call')
            ->once()
            ->andThrow(new \RuntimeException('queue unavailable'));

        $this->withHeader('Authorization', 'Bearer '.self::TICK_SECRET)
            ->postJson('/api/system/tick')
            ->assertServerError();

        $lock = Cache::store('database')->lock('system-tick', 120);
        $this->assertTrue($lock->get());
        $lock->release();
    }
}
