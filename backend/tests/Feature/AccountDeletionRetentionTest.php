<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\AccountDeletionIntentStore;
use App\Services\AccountDeletionRetentionService;
use App\Services\DatabaseBackup\BackupFailure;
use App\Services\DatabaseBackup\BackupObjectStore;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Mockery;
use Tests\TestCase;

class AccountDeletionRetentionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('background_r2');
        config(['backup.deadline_seconds' => 90]);
    }

    public function test_prunes_only_after_newer_verified_backup_and_no_older_backup_remain_ac_11(): void
    {
        $intent = $this->createIntent();
        $safeAfter = CarbonImmutable::parse($intent['completedAt'])->addSeconds(90);
        $backups = Mockery::mock(BackupObjectStore::class);
        $backups->shouldReceive('verifiedManifests')->once()->andReturn([
            ['completed_at' => $safeAfter->addSecond()->toIso8601String()],
        ]);

        $removed = (new AccountDeletionRetentionService($this->intents(), $backups))->prune();

        $this->assertSame(1, $removed);
        Storage::disk('background_r2')->assertMissing($this->intents()->key($intent['userId']));
    }

    public function test_retains_intent_when_any_older_verified_backup_remains_ac_11(): void
    {
        $intent = $this->createIntent();
        $safeAfter = CarbonImmutable::parse($intent['completedAt'])->addSeconds(90);
        $backups = Mockery::mock(BackupObjectStore::class);
        $backups->shouldReceive('verifiedManifests')->once()->andReturn([
            ['completed_at' => $safeAfter->addSecond()->toIso8601String()],
            ['completed_at' => $safeAfter->subSecond()->toIso8601String()],
        ]);

        $removed = (new AccountDeletionRetentionService($this->intents(), $backups))->prune();

        $this->assertSame(0, $removed);
        Storage::disk('background_r2')->assertExists($this->intents()->key($intent['userId']));
    }

    public function test_retains_intent_when_active_user_still_exists_ac_11(): void
    {
        $user = User::factory()->create();
        $intent = $this->createIntent($user->id);
        $backups = Mockery::mock(BackupObjectStore::class);
        $backups->shouldReceive('verifiedManifests')->once()->andReturn([
            ['completed_at' => CarbonImmutable::parse($intent['completedAt'])->addMinutes(10)->toIso8601String()],
        ]);

        $removed = (new AccountDeletionRetentionService($this->intents(), $backups))->prune();

        $this->assertSame(0, $removed);
        Storage::disk('background_r2')->assertExists($this->intents()->key($intent['userId']));
    }

    public function test_retains_intent_when_verified_backup_listing_fails_ac_11(): void
    {
        $intent = $this->createIntent();
        $backups = Mockery::mock(BackupObjectStore::class);
        $backups->shouldReceive('verifiedManifests')->once()->andThrow(new BackupFailure('storage', true));

        $removed = (new AccountDeletionRetentionService($this->intents(), $backups))->prune();

        $this->assertSame(0, $removed);
        Storage::disk('background_r2')->assertExists($this->intents()->key($intent['userId']));
    }

    private function createIntent(?int $userId = null): array
    {
        $userId ??= 987654;
        $completedAt = CarbonImmutable::now('UTC')->subHours(2);
        $intent = [
            'userId' => $userId,
            'requestedAt' => $completedAt->subMinutes(10)->toIso8601String(),
            'requestUuid' => (string) Str::uuid(),
            'completedAt' => null,
        ];
        $this->intents()->write($intent);

        return $this->intents()->completed($intent, $completedAt);
    }

    private function intents(): AccountDeletionIntentStore
    {
        return new AccountDeletionIntentStore;
    }
}
