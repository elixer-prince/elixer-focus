<?php

namespace Tests\Feature;

use App\Services\DatabaseBackup\BackupObjectStore;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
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
        CarbonImmutable::setTestNow('2026-12-01 03:16:00 UTC');

        $this->mock(BackupObjectStore::class)
            ->shouldReceive('hasVerifiedBackupForDay')
            ->once()
            ->withArgs(fn (CarbonImmutable $day): bool => $day->toDateString() === '2026-12-01')
            ->andReturnTrue();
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

        try {
            $this->withHeader('Authorization', 'Bearer '.self::TICK_SECRET)
                ->postJson('/api/system/tick', ['command' => 'migrate'])
                ->assertOk()
                ->assertJsonPath('data.status', 'completed')
                ->assertJsonPath('data.backup_verified', true)
                ->assertJsonPath('data.backup_day', '2026-12-01');
        } finally {
            CarbonImmutable::setTestNow();
        }
    }

    public function test_tick_fails_before_backup_cutoff_when_current_day_backup_is_missing(): void
    {
        CarbonImmutable::setTestNow('2026-12-01 03:16:00 UTC');

        $this->mock(BackupObjectStore::class)
            ->shouldReceive('hasVerifiedBackupForDay')
            ->once()
            ->andReturnFalse();
        Artisan::shouldReceive('call')->twice()->andReturn(0);

        try {
            $this->withHeader('Authorization', 'Bearer '.self::TICK_SECRET)
                ->postJson('/api/system/tick')
                ->assertStatus(500)
                ->assertJsonPath('message', 'Current day backup is not due and no verified backup exists.');
        } finally {
            CarbonImmutable::setTestNow();
        }
    }

    public function test_tick_fails_when_the_scheduled_backup_is_not_verified(): void
    {
        config()->set('backup.disk', 'backup_r2');
        config()->set('backup.prefix', 'test-backups');
        CarbonImmutable::setTestNow('2026-12-01 03:18:00 UTC');
        Storage::fake('backup_r2');
        config()->set('filesystems.disks.backup_r2.endpoint', 'https://r2.example.test');

        Artisan::shouldReceive('call')->twice()->andReturn(0);

        try {
            $this->withHeader('Authorization', 'Bearer '.self::TICK_SECRET)
                ->postJson('/api/system/tick')
                ->assertStatus(500)
                ->assertJsonPath('message', 'Scheduled backup was not verified.');
        } finally {
            CarbonImmutable::setTestNow();
        }
    }

    public function test_tick_returns_retryable_status_when_backup_lock_is_already_running(): void
    {
        config()->set('backup.disk', 'backup_r2');
        config()->set('backup.prefix', 'test-backups');
        CarbonImmutable::setTestNow('2026-12-01 03:18:00 UTC');
        Storage::fake('backup_r2');
        config()->set('filesystems.disks.backup_r2.endpoint', 'https://r2.example.test');
        Cache::store('database')->put('database-backup:last-result', [
            'day' => '2026-12-01',
            'status' => 'already_running',
        ], 86400);

        Artisan::shouldReceive('call')->twice()->andReturn(0);

        try {
            $this->withHeader('Authorization', 'Bearer '.self::TICK_SECRET)
                ->postJson('/api/system/tick')
                ->assertOk()
                ->assertJsonPath('data.status', 'already_running');
        } finally {
            CarbonImmutable::setTestNow();
        }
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
