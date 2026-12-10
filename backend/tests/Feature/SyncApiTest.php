<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class SyncApiTest extends TestCase
{
    use RefreshDatabase;

    private function token(User $user, array $abilities = ['data:read', 'data:write']): string
    {
        return $user->createToken('web', $abilities)->plainTextToken;
    }

    private function chunkFields(array $subset, string $groupSha, int $index, int $total, int $lastSyncVersion = 0): array
    {
        $chunkJson = json_encode($subset);

        return [
            'lastSyncVersion' => $lastSyncVersion,
            'chunkIndex' => $index,
            'totalChunks' => $total,
            'payloadSha256' => $groupSha,
            'chunkJson' => $chunkJson,
            'chunkSha256' => hash('sha256', $chunkJson),
        ];
    }

    public function test_sync_requires_data_abilities(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user, ['account:read']);

        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
        ])->assertForbidden();
    }

    public function test_first_sync_uploads_and_returns_full_state_with_server_version(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);

        $taskId = (string) Str::uuid();
        $now = now()->toIso8601String();

        $response = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'tasks' => [
                [
                    'id' => $taskId,
                    'title' => 'Ship sync',
                    'category' => 'work',
                    'isCompleted' => false,
                    'isSelected' => true,
                    'createdAt' => $now,
                    'updatedAt' => $now,
                ],
            ],
        ])->assertOk();

        $serverVersion = $response->json('data.serverVersion');
        $this->assertIsInt($serverVersion);
        $this->assertGreaterThanOrEqual(1, $serverVersion);
        $this->assertStringEndsWith('Z', $response->json('data.serverTime'));
        $this->assertCount(1, $response->json('data.tasks'));
        $this->assertSame('Ship sync', $response->json('data.tasks.0.title'));
        $this->assertTrue($response->json('data.tasks.0.isSelected'));
        $this->assertStringEndsWith('Z', $response->json('data.tasks.0.updatedAt'));

        $this->assertDatabaseHas('tasks', [
            'id' => $taskId,
            'user_id' => $user->id,
            'title' => 'Ship sync',
        ]);
    }

    public function test_empty_string_entity_fields_are_not_converted_to_null(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);

        $entryId = (string) Str::uuid();
        $now = now()->toIso8601String();

        // ConvertEmptyStringsToNull middleware rewrites "" to null in the
        // input bag; the sync payload must be read from the raw body so
        // NOT NULL columns like journal_entries.content still receive ''.
        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'journalEntries' => [
                [
                    'id' => $entryId,
                    'date' => '2026-12-07',
                    'content' => '',
                    'createdAt' => $now,
                    'updatedAt' => $now,
                ],
            ],
        ])->assertOk();

        $this->assertDatabaseHas('journal_entries', [
            'id' => $entryId,
            'user_id' => $user->id,
            'content' => '',
        ]);
    }

    public function test_incremental_pull_returns_only_changes_since_last_version(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->toIso8601String();

        $first = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'tasks' => [[
                'id' => (string) Str::uuid(),
                'title' => 'First',
                'category' => 'work',
                'isCompleted' => false,
                'isSelected' => false,
                'createdAt' => $now,
                'updatedAt' => $now,
            ]],
        ])->assertOk();

        $version = $first->json('data.serverVersion');

        $second = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => $version,
        ])->assertOk();

        $this->assertCount(0, $second->json('data.tasks'));
        $this->assertGreaterThan($version, $second->json('data.serverVersion'));
    }

    public function test_last_write_wins_keeps_newer_server_value_and_reports_conflict(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $taskId = (string) Str::uuid();

        $newer = now()->addMinute()->toIso8601String();
        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'tasks' => [[
                'id' => $taskId,
                'title' => 'Newer',
                'category' => 'work',
                'isCompleted' => false,
                'isSelected' => false,
                'createdAt' => now()->toIso8601String(),
                'updatedAt' => $newer,
            ]],
        ])->assertOk();

        $older = now()->subMinute()->toIso8601String();
        $response = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'tasks' => [[
                'id' => $taskId,
                'title' => 'Older',
                'category' => 'work',
                'isCompleted' => false,
                'isSelected' => false,
                'createdAt' => now()->toIso8601String(),
                'updatedAt' => $older,
            ]],
        ])->assertOk();

        $this->assertCount(1, $response->json('data.conflicts'));
        $this->assertSame('tasks', $response->json('data.conflicts.0.feature'));
        $this->assertSame('Newer', $response->json('data.tasks.0.title'));
    }

    public function test_category_move_does_not_overwrite_newer_task_edit_in_the_same_second(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $taskId = (string) Str::uuid();
        $createdAt = '2026-12-09T12:34:00.000000Z';

        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'tasks' => [[
                'id' => $taskId,
                'title' => 'Remote edit',
                'category' => 'urgent-important',
                'isCompleted' => false,
                'isSelected' => false,
                'description' => 'Remote notes',
                'createdAt' => $createdAt,
                'updatedAt' => '2026-12-09T12:34:56.900000Z',
            ]],
        ])->assertOk();

        $response = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'tasks' => [[
                'id' => $taskId,
                'title' => 'Stale local title',
                'category' => 'not-urgent-important',
                'isCompleted' => false,
                'isSelected' => false,
                'description' => 'Stale local notes',
                'createdAt' => $createdAt,
                'updatedAt' => '2026-12-09T12:34:56.800000Z',
            ]],
        ])->assertOk();

        $this->assertCount(1, $response->json('data.conflicts'));
        $this->assertSame('Remote edit', $response->json('data.tasks.0.title'));
        $this->assertSame('urgent-important', $response->json('data.tasks.0.category'));
        $this->assertSame('Remote notes', $response->json('data.tasks.0.description'));
    }

    public function test_soft_delete_syncs_and_removes_locally(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $taskId = (string) Str::uuid();
        $now = now()->toIso8601String();

        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'tasks' => [[
                'id' => $taskId,
                'title' => 'Delete me',
                'category' => 'work',
                'isCompleted' => false,
                'isSelected' => false,
                'createdAt' => $now,
                'updatedAt' => $now,
            ]],
        ])->assertOk();

        $deletedAt = now()->addMinute()->toIso8601String();
        $response = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'tasks' => [[
                'id' => $taskId,
                'deletedAt' => $deletedAt,
            ]],
        ])->assertOk();

        $this->assertNotNull($response->json('data.tasks.0.deletedAt'));
        $this->assertDatabaseHas('tasks', [
            'id' => $taskId,
            'user_id' => $user->id,
        ]);
        $this->assertNotNull(DB::table('tasks')->where('id', $taskId)->value('deleted_at'));
    }

    public function test_singleton_timer_settings_upsert_by_user_without_id(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->toIso8601String();

        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'timerSettings' => [[
                'focusDuration' => 25,
                'shortBreakDuration' => 5,
                'longBreakDuration' => 15,
                'sessionCountLimit' => 4,
                'attributeSessionOverrun' => false,
                'timerMode' => 'pomodoro',
                'adaptiveBreakRatio' => 0.3333,
                'createdAt' => $now,
                'updatedAt' => $now,
            ]],
        ])->assertOk();

        $this->assertDatabaseCount('timer_settings', 1);
        $this->assertDatabaseHas('timer_settings', [
            'user_id' => $user->id,
            'focus_duration' => 25,
        ]);
    }

    public function test_theme_initial_sync_seeds_once_and_returns_existing_theme_past_cursor(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $createdAt = now()->toIso8601String();
        $firstUpdatedAt = now()->toIso8601String();

        $firstResponse = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'themeSettings' => [[
                'theme' => 'cupcake',
                'createdAt' => $createdAt,
                'updatedAt' => $firstUpdatedAt,
                'initialSync' => true,
            ]],
        ])->assertOk();

        $this->assertSame('cupcake', $firstResponse->json('data.themeSettings.theme'));
        $this->assertDatabaseHas('theme_settings', [
            'user_id' => $user->id,
            'theme' => 'cupcake',
        ]);

        $cursorVersion = DB::table('sync_versions')->insertGetId([
            'timestamp' => Carbon::parse($firstResponse->json('data.serverTime'))
                ->addMinute()
                ->format('Y-m-d H:i:s.u'),
        ], 'version');

        $reconcileResponse = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => $cursorVersion,
            'themeSettings' => [[
                'theme' => 'forest',
                'createdAt' => $createdAt,
                'updatedAt' => Carbon::parse($firstUpdatedAt)->addSeconds(5)->toIso8601String(),
                'initialSync' => true,
            ]],
        ])->assertOk();

        $this->assertSame('cupcake', $reconcileResponse->json('data.themeSettings.theme'));
        $this->assertDatabaseHas('theme_settings', [
            'user_id' => $user->id,
            'theme' => 'cupcake',
        ]);

        $normalUpdate = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => $reconcileResponse->json('data.serverVersion'),
            'themeSettings' => [[
                'theme' => 'forest',
                'createdAt' => $createdAt,
                'updatedAt' => Carbon::parse($firstUpdatedAt)->addSeconds(10)->toIso8601String(),
            ]],
        ])->assertOk();

        $this->assertSame('forest', $normalUpdate->json('data.themeSettings.theme'));
    }

    public function test_theme_sync_rejects_malformed_values_without_creating_a_row(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->toIso8601String();

        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'themeSettings' => [[
                'theme' => '',
                'createdAt' => $now,
                'updatedAt' => $now,
                'initialSync' => true,
            ]],
        ])->assertUnprocessable();

        $this->assertDatabaseCount('theme_settings', 0);
    }

    public function test_theme_settings_are_isolated_and_removed_with_the_account(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $token = $this->token($user);
        $otherToken = $this->token($otherUser);
        $now = now()->toIso8601String();

        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'themeSettings' => [[
                'theme' => 'forest',
                'createdAt' => $now,
                'updatedAt' => $now,
                'initialSync' => true,
            ]],
        ])->assertOk();

        Auth::forgetGuards();
        $otherAccountResponse = $this->withToken($otherToken)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
        ])->assertOk();

        $this->assertNull($otherAccountResponse->json('data.themeSettings'));
        $this->assertDatabaseCount('theme_settings', 1);

        $user->delete();

        $this->assertDatabaseMissing('theme_settings', ['user_id' => $user->id]);
    }

    public function test_active_timer_singleton_round_trips_and_is_isolated_by_user(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $token = $this->token($user);
        $otherToken = $this->token($otherUser, ['data:read', 'data:write', 'account:read']);
        $now = now()->toIso8601String();
        $stopwatchState = [
            'status' => 'running',
            'elapsedMilliseconds' => 123456,
            'segmentStartedAt' => $now,
            'resumeOnModeReturn' => false,
            'resumeCountdownOnReturn' => false,
        ];
        $activeTimer = [
            'status' => 'running',
            'currentSessionType' => 'Focus',
            'currentSessionCount' => 2,
            'sessionDurationSeconds' => 1500,
            'sessionProgressSeconds' => 300,
            'segmentStartedAt' => $now,
            'endsAt' => now()->addMinutes(20)->toIso8601String(),
            'pausedRemainingSeconds' => null,
            'timerRunId' => (string) Str::uuid(),
            'activeRunDurationSeconds' => 1500,
            'adaptiveBreakOverrideSeconds' => null,
            'stopwatchState' => $stopwatchState,
            'transitionId' => (string) Str::uuid(),
            'createdAt' => $now,
            'updatedAt' => $now,
        ];

        $response = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'activeTimer' => [$activeTimer],
        ])->assertOk();

        foreach (['createdAt', 'updatedAt', 'segmentStartedAt', 'endsAt'] as $field) {
            if ($activeTimer[$field] !== null) {
                $activeTimer[$field] = Carbon::parse($activeTimer[$field])
                    ->utc()
                    ->format('Y-m-d\\TH:i:s.v\\Z');
            }
        }

        $this->assertSame($activeTimer, $response->json('data.activeTimer'));
        $this->assertDatabaseHas('active_timers', [
            'user_id' => $user->id,
            'status' => 'running',
            'timer_run_id' => $activeTimer['timerRunId'],
            'updated_at' => Carbon::parse($activeTimer['updatedAt'])
                ->utc()
                ->format('Y-m-d H:i:s.u'),
        ]);
        $storedStopwatchState = DB::table('active_timers')
            ->where('user_id', $user->id)
            ->value('stopwatch_state');
        $this->assertSame(
            $stopwatchState,
            json_decode((string) $storedStopwatchState, true, 512, JSON_THROW_ON_ERROR),
        );
        $this->assertDatabaseCount('active_timers', 1);

        Auth::forgetGuards();
        $identityResponse = $this->withToken($otherToken)->getJson('/api/user');
        $this->assertSame(200, $identityResponse->status(), $identityResponse->getContent());
        $identityResponse->assertJsonPath('data.id', $otherUser->id);

        $otherResponse = $this->withToken($otherToken)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
        ])->assertOk();

        $this->assertNotSame($user->id, $otherUser->id);
        $this->assertNull($otherResponse->json('data.activeTimer'), $otherResponse->getContent());
        $this->assertDatabaseCount('active_timers', 1);

        $user->delete();

        $this->assertDatabaseMissing('active_timers', [
            'user_id' => $user->id,
        ]);
    }

    public function test_active_timer_accepts_legacy_payload_without_stopwatch_state(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->toIso8601String();

        $response = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'activeTimer' => [[
                'status' => 'idle',
                'currentSessionType' => 'Focus',
                'currentSessionCount' => 0,
                'sessionDurationSeconds' => 1500,
                'sessionProgressSeconds' => 0,
                'segmentStartedAt' => null,
                'endsAt' => null,
                'pausedRemainingSeconds' => null,
                'timerRunId' => null,
                'activeRunDurationSeconds' => null,
                'adaptiveBreakOverrideSeconds' => null,
                'transitionId' => (string) Str::uuid(),
                'createdAt' => $now,
                'updatedAt' => $now,
            ]],
        ])->assertOk();

        $this->assertNull($response->json('data.activeTimer.stopwatchState'));
        $this->assertDatabaseHas('active_timers', [
            'user_id' => $user->id,
            'stopwatch_state' => null,
        ]);
    }

    public function test_active_timer_rejects_invalid_states(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->toIso8601String();
        $timer = [
            'status' => 'running',
            'currentSessionType' => 'Focus',
            'currentSessionCount' => 0,
            'sessionDurationSeconds' => 1500,
            'sessionProgressSeconds' => 0,
            'segmentStartedAt' => $now,
            'endsAt' => now()->addMinutes(25)->toIso8601String(),
            'pausedRemainingSeconds' => null,
            'timerRunId' => (string) Str::uuid(),
            'activeRunDurationSeconds' => 1500,
            'adaptiveBreakOverrideSeconds' => null,
            'transitionId' => (string) Str::uuid(),
            'createdAt' => $now,
            'updatedAt' => $now,
        ];

        foreach ([
            ['status' => 'complete'],
            ['status' => 'running', 'endsAt' => null],
            ['status' => 'paused', 'pausedRemainingSeconds' => null],
            ['status' => 'idle', 'timerRunId' => (string) Str::uuid()],
        ] as $invalidState) {
            $this->withToken($token)->postJson('/api/sync', [
                'lastSyncVersion' => 0,
                'activeTimer' => [[...$timer, ...$invalidState]],
            ])->assertUnprocessable();
        }

        $validStopwatchState = [
            'status' => 'paused',
            'elapsedMilliseconds' => 1_234,
            'segmentStartedAt' => null,
            'resumeOnModeReturn' => false,
            'resumeCountdownOnReturn' => true,
        ];
        foreach ([
            ['status' => 'invalid'],
            ['elapsedMilliseconds' => -1],
            ['status' => 'running', 'segmentStartedAt' => null],
            ['unexpectedField' => true],
            ['resumeOnModeReturn' => 'invalid'],
        ] as $invalidStopwatchState) {
            $this->withToken($token)->postJson('/api/sync', [
                'lastSyncVersion' => 0,
                'activeTimer' => [[
                    ...$timer,
                    'stopwatchState' => [
                        ...$validStopwatchState,
                        ...$invalidStopwatchState,
                    ],
                ]],
            ])->assertUnprocessable();
        }
    }

    public function test_active_timer_uses_client_updated_at_for_last_write_wins(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $activeTimer = [
            'status' => 'idle',
            'currentSessionType' => 'Focus',
            'currentSessionCount' => 0,
            'sessionDurationSeconds' => 1500,
            'sessionProgressSeconds' => 0,
            'segmentStartedAt' => null,
            'endsAt' => null,
            'pausedRemainingSeconds' => null,
            'timerRunId' => null,
            'activeRunDurationSeconds' => null,
            'adaptiveBreakOverrideSeconds' => null,
            'stopwatchState' => [
                'status' => 'stopped',
                'elapsedMilliseconds' => 12_345,
                'segmentStartedAt' => null,
                'resumeOnModeReturn' => false,
                'resumeCountdownOnReturn' => false,
            ],
            'transitionId' => (string) Str::uuid(),
            'createdAt' => '2026-12-01T00:00:00.000Z',
            'updatedAt' => '2026-12-02T00:00:00.000Z',
        ];

        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'activeTimer' => [$activeTimer],
        ])->assertOk();

        $staleTimer = [
            ...$activeTimer,
            'sessionDurationSeconds' => 900,
            'stopwatchState' => [
                ...$activeTimer['stopwatchState'],
                'elapsedMilliseconds' => 1,
            ],
            'updatedAt' => '2026-12-01T12:00:00.000Z',
        ];
        $response = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'activeTimer' => [$staleTimer],
        ])->assertOk();

        $this->assertSame(1500, $response->json('data.activeTimer.sessionDurationSeconds'));
        $this->assertSame(
            $activeTimer['stopwatchState'],
            $response->json('data.activeTimer.stopwatchState'),
        );
        $this->assertSame(
            '2026-12-02T00:00:00.000Z',
            $response->json('data.activeTimer.updatedAt'),
        );
        $this->assertDatabaseHas('active_timers', [
            'user_id' => $user->id,
            'session_duration_seconds' => 1500,
            'updated_at' => '2026-12-02 00:00:00.000000',
        ]);
    }

    public function test_append_only_deduplicates_by_idempotency_key(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->toIso8601String();
        $key = (string) Str::uuid();

        $payload = [
            'lastSyncVersion' => 0,
            'completedSessions' => [[
                'id' => (string) Str::uuid(),
                'sessionType' => 'Focus',
                'durationInSeconds' => 1500,
                'completedAt' => $now,
                'createdAt' => $now,
                'updatedAt' => $now,
                'idempotencyKey' => $key,
            ]],
        ];

        $this->withToken($token)->postJson('/api/sync', $payload)->assertOk();

        $payload['completedSessions'][0]['id'] = (string) Str::uuid();
        $this->withToken($token)->postJson('/api/sync', $payload)->assertOk();

        $this->assertDatabaseCount('completed_sessions', 1);
    }

    public function test_chunked_upload_reassembles_and_processes(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->toIso8601String();

        $taskA = ['id' => (string) Str::uuid(), 'title' => 'A', 'category' => 'work', 'isCompleted' => false, 'isSelected' => false, 'createdAt' => $now, 'updatedAt' => $now];
        $taskB = ['id' => (string) Str::uuid(), 'title' => 'B', 'category' => 'work', 'isCompleted' => false, 'isSelected' => false, 'createdAt' => $now, 'updatedAt' => $now];

        $full = ['tasks' => [$taskA, $taskB]];
        $sha = hash('sha256', json_encode($full));

        $first = $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['tasks' => [$taskA]], $sha, 0, 2))
            ->assertOk();
        $this->assertFalse($first->json('data.complete'));

        $second = $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['tasks' => [$taskB]], $sha, 1, 2))
            ->assertOk();

        $this->assertCount(2, $second->json('data.tasks'));
        $this->assertDatabaseCount('tasks', 2);
        $this->assertDatabaseCount('sync_chunks', 0);
    }

    public function test_singleton_split_across_chunks_merges_fields(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->toIso8601String();

        // A singleton settings object is split across two chunks. The server must
        // merge the fields instead of letting the second chunk replace the first.
        // Singletons travel as an array with one entity element. The combined
        // chunks must cover every NOT NULL column, otherwise no valid row can be
        // inserted at all.
        $first = [
            'focusDuration' => 25,
            'sessionCountLimit' => 4,
            'adaptiveBreakRatio' => 0.3333,
            'createdAt' => $now,
            'updatedAt' => $now,
        ];
        $second = [
            'shortBreakDuration' => 5,
            'longBreakDuration' => 15,
            'timerMode' => 'pomodoro',
            'attributeSessionOverrun' => false,
            'adaptiveBreakRatio' => 0.3333,
            'createdAt' => $now,
            'updatedAt' => $now,
        ];
        $sha = hash('sha256', 'group-a');

        $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['timerSettings' => [$first]], $sha, 0, 2))
            ->assertOk();

        $response = $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['timerSettings' => [$second]], $sha, 1, 2))
            ->assertOk();

        $settings = $response->json('data.timerSettings');
        $this->assertSame(25, $settings['focusDuration']);
        $this->assertSame(5, $settings['shortBreakDuration']);
        $this->assertSame(15, $settings['longBreakDuration']);
        $this->assertSame(4, $settings['sessionCountLimit']);
        $this->assertSame('pomodoro', $settings['timerMode']);
        $this->assertSame(0.3333, $settings['adaptiveBreakRatio']);
        $this->assertFalse($settings['attributeSessionOverrun']);

        $this->assertDatabaseHas('timer_settings', [
            'user_id' => $user->id,
            'focus_duration' => 25,
            'short_break_duration' => 5,
            'long_break_duration' => 15,
            'session_count_limit' => 4,
            'timer_mode' => 'pomodoro',
            'adaptive_break_ratio' => 0.3333,
        ]);
        $this->assertDatabaseCount('sync_chunks', 0);
    }

    public function test_rate_limit_returns_429_after_60_requests(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);

        for ($i = 0; $i < 60; $i++) {
            $this->withToken($token)->postJson('/api/sync', ['lastSyncVersion' => 0])->assertOk();
        }

        $this->withToken($token)->postJson('/api/sync', ['lastSyncVersion' => 0])
            ->assertStatus(429)
            ->assertHeader('Retry-After');
    }

    public function test_sync_is_scoped_to_the_authenticated_user(): void
    {
        $owner = User::factory()->create();
        $other = User::factory()->create();
        $now = now()->toIso8601String();
        $taskId = (string) Str::uuid();

        $this->withToken($this->token($owner))->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'tasks' => [[
                'id' => $taskId,
                'title' => 'Owner task',
                'category' => 'work',
                'isCompleted' => false,
                'isSelected' => false,
                'createdAt' => $now,
                'updatedAt' => $now,
            ]],
        ])->assertOk();

        Auth::forgetGuards();
        $response = $this->withToken($this->token($other))->postJson('/api/sync', [
            'lastSyncVersion' => 0,
        ])->assertOk();

        $this->assertCount(0, $response->json('data.tasks'));
    }

    public function test_two_users_can_sync_the_same_custom_song_video_id(): void
    {
        $owner = User::factory()->create();
        $other = User::factory()->create();
        $now = now()->toIso8601String();

        $song = [
            'id' => 'jfKfPfyJRdk',
            'title' => 'Popular focus stream',
            'src' => 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
            'isCustom' => true,
            'createdAt' => $now,
            'updatedAt' => $now,
        ];

        $this->withToken($this->token($owner))->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'musicSongs' => [$song],
        ])->assertOk();

        Auth::forgetGuards();

        $this->withToken($this->token($other))->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'musicSongs' => [$song],
        ])->assertOk();

        $this->assertDatabaseCount('music_songs', 2);
    }

    public function test_delete_of_unknown_entity_is_a_no_op(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);

        $response = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'tasks' => [[
                'id' => (string) Str::uuid(),
                'deletedAt' => now()->toIso8601String(),
                'updatedAt' => now()->toIso8601String(),
            ]],
            'trackedIntervals' => [[
                'id' => (string) Str::uuid(),
                'deletedAt' => now()->toIso8601String(),
                'updatedAt' => now()->toIso8601String(),
            ]],
        ])->assertOk();

        $this->assertCount(0, $response->json('data.tasks'));
        $this->assertCount(0, $response->json('data.trackedIntervals'));
        $this->assertDatabaseCount('tasks', 0);
        $this->assertDatabaseCount('tracked_intervals', 0);
    }

    public function test_duplicate_chunk_index_is_idempotent_on_retry(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->toIso8601String();

        $taskA = ['id' => (string) Str::uuid(), 'title' => 'A', 'category' => 'work', 'isCompleted' => false, 'isSelected' => false, 'createdAt' => $now, 'updatedAt' => $now];
        $taskB = ['id' => (string) Str::uuid(), 'title' => 'B', 'category' => 'work', 'isCompleted' => false, 'isSelected' => false, 'createdAt' => $now, 'updatedAt' => $now];
        $sha = hash('sha256', 'group-a');

        $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['tasks' => [$taskA]], $sha, 0, 2))
            ->assertOk();

        // Retry chunk 0 the way a client does after a dropped response.
        $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['tasks' => [$taskA]], $sha, 0, 2))
            ->assertOk();

        $second = $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['tasks' => [$taskB]], $sha, 1, 2))
            ->assertOk();

        $this->assertCount(2, $second->json('data.tasks'));
        $this->assertDatabaseCount('tasks', 2);
        $this->assertDatabaseCount('sync_chunks', 0);
    }

    public function test_chunk_requires_total_chunks_and_payload_sha256(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);

        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'chunkIndex' => 0,
        ])->assertStatus(422);
    }

    public function test_chunk_index_must_be_below_total_chunks(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);

        $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['tasks' => []], hash('sha256', 'group-a'), 2, 2))
            ->assertStatus(422);
    }

    public function test_chunk_with_mismatched_hash_is_rejected_and_stores_nothing(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->toIso8601String();

        $fields = $this->chunkFields(['tasks' => [[
            'id' => (string) Str::uuid(),
            'title' => 'Tampered',
            'category' => 'work',
            'isCompleted' => false,
            'isSelected' => false,
            'createdAt' => $now,
            'updatedAt' => $now,
        ]]], hash('sha256', 'group-a'), 0, 2);

        // Corrupt the body after the hash was computed, the way a bad client would.
        $fields['chunkSha256'] = hash('sha256', 'something-else');

        $this->withToken($token)->postJson('/api/sync', $fields)->assertStatus(422);

        $this->assertDatabaseCount('sync_chunks', 0);
        $this->assertDatabaseCount('tasks', 0);
        $this->assertDatabaseHas('auth_audit_events', [
            'event' => 'sync',
            'outcome' => 'chunk_integrity_rejected',
            'user_id' => $user->id,
        ]);
    }

    public function test_chunk_with_empty_object_payload_is_accepted(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);

        // An empty object is the shape a PHP re hash would wrongly reject; the
        // raw byte hash verifies it, so the chunk is accepted.
        $response = $this->withToken($token)->postJson('/api/sync', $this->chunkFields(
            ['profile' => new \stdClass],
            hash('sha256', 'group-a'),
            0,
            2,
        ))->assertOk();

        $this->assertFalse($response->json('data.complete'));
        $this->assertDatabaseCount('sync_chunks', 1);
    }

    public function test_chunk_built_by_the_js_client_verifies_in_php(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);

        // A real chunk produced by the JavaScript buildSyncChunkBody helper, with
        // an empty object, a slash, non ASCII text, and an emoji. PHP must hash
        // the exact bytes the JS client hashed, or a real client is rejected.
        $chunkJson = '{"profile":{},"tasks":[{"id":"a/b","title":"héllo 🌍"}]}';
        $chunkSha256 = '7bc95ff72240a319993154f6e5c712b8c66beeac8ec5bf4066bc350cb07cd0a6';

        $response = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'chunkIndex' => 0,
            'totalChunks' => 2,
            'payloadSha256' => hash('sha256', 'group-key'),
            'chunkJson' => $chunkJson,
            'chunkSha256' => $chunkSha256,
        ])->assertOk();

        $this->assertFalse($response->json('data.complete'));
        $this->assertDatabaseCount('sync_chunks', 1);
    }

    public function test_one_character_change_to_chunk_json_fails_verification(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);

        // Same group key and hash as a valid chunk, but the body was edited after
        // the hash was computed, so the hash no longer binds the content.
        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'chunkIndex' => 0,
            'totalChunks' => 2,
            'payloadSha256' => hash('sha256', 'group-key'),
            'chunkJson' => '{"profile":{},"tasks":[{"id":"a/b","title":"hello"}]}',
            'chunkSha256' => '7bc95ff72240a319993154f6e5c712b8c66beeac8ec5bf4066bc350cb07cd0a6',
        ])->assertStatus(422);

        $this->assertDatabaseCount('sync_chunks', 0);
        $this->assertDatabaseCount('tasks', 0);
    }

    public function test_chunk_requires_chunk_json_and_chunk_sha256(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);

        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'chunkIndex' => 0,
            'totalChunks' => 2,
            'payloadSha256' => hash('sha256', 'group-a'),
        ])->assertStatus(422);
    }

    public function test_incomplete_chunk_group_never_processes(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->toIso8601String();

        $response = $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['tasks' => [[
            'id' => (string) Str::uuid(),
            'title' => 'A',
            'category' => 'work',
            'isCompleted' => false,
            'isSelected' => false,
            'createdAt' => $now,
            'updatedAt' => $now,
        ]]], hash('sha256', 'group-a'), 0, 3))->assertOk();

        $this->assertFalse($response->json('data.complete'));
        $this->assertDatabaseCount('tasks', 0);
        $this->assertDatabaseCount('sync_chunks', 1);
    }

    public function test_interleaved_chunk_groups_stay_isolated(): void
    {
        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->toIso8601String();

        $makeTask = function (string $title) use ($now): array {
            return ['id' => (string) Str::uuid(), 'title' => $title, 'category' => 'work', 'isCompleted' => false, 'isSelected' => false, 'createdAt' => $now, 'updatedAt' => $now];
        };

        $shaA = hash('sha256', 'group-a');
        $shaB = hash('sha256', 'group-b');

        $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['tasks' => [$makeTask('A1')]], $shaA, 0, 2))
            ->assertOk();
        $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['tasks' => [$makeTask('B1')]], $shaB, 0, 2))
            ->assertOk();

        $doneA = $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['tasks' => [$makeTask('A2')]], $shaA, 1, 2))
            ->assertOk();
        $this->assertCount(2, $doneA->json('data.tasks'));

        $doneB = $this->withToken($token)->postJson('/api/sync', $this->chunkFields(['tasks' => [$makeTask('B2')]], $shaB, 1, 2))
            ->assertOk();
        // Full state pull (lastSyncVersion 0) now sees both groups, four tasks,
        // with no group's tasks duplicated into the other.
        $this->assertCount(4, $doneB->json('data.tasks'));

        $this->assertDatabaseCount('tasks', 4);
        $this->assertDatabaseCount('sync_chunks', 0);
    }

    public function test_same_second_write_after_version_is_pulled(): void
    {
        Carbon::setTestNow('2026-12-06 10:00:00.900000');

        $user = User::factory()->create();
        $token = $this->token($user);
        $now = now()->format('Y-m-d\TH:i:s.v\Z');

        $first = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            'tasks' => [[
                'id' => (string) Str::uuid(),
                'title' => 'A',
                'category' => 'work',
                'isCompleted' => false,
                'isSelected' => false,
                'createdAt' => $now,
                'updatedAt' => $now,
            ]],
        ])->assertOk();

        $version = $first->json('data.serverVersion');

        Carbon::setTestNow('2026-12-06 10:00:00.950000');
        $later = now()->format('Y-m-d\TH:i:s.v\Z');

        $second = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => $version,
            'tasks' => [[
                'id' => (string) Str::uuid(),
                'title' => 'B',
                'category' => 'work',
                'isCompleted' => false,
                'isSelected' => false,
                'createdAt' => $later,
                'updatedAt' => $later,
            ]],
        ])->assertOk();

        $titles = array_column($second->json('data.tasks'), 'title');
        $this->assertContains('B', $titles);

        Carbon::setTestNow();
    }

    public function test_entity_written_after_cursor_with_older_client_timestamp_is_pulled(): void
    {
        Carbon::setTestNow('2026-12-06 10:00:00');

        $user = User::factory()->create();
        $token = $this->token($user);

        // Client A establishes a sync cursor.
        $first = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
        ])->assertOk();
        $version = $first->json('data.serverVersion');

        // A day later another device pushes an entity last edited before the
        // cursor: an offline edit flushed late, or first sign in migration of
        // old local data. The row lands in the DB after the cursor version.
        Carbon::setTestNow('2026-12-07 10:00:00');
        $oldStamp = '2026-12-05T10:00:00.000Z';
        $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => $version,
            'tasks' => [[
                'id' => (string) Str::uuid(),
                'title' => 'Late arrival',
                'category' => 'work',
                'isCompleted' => false,
                'isSelected' => false,
                'createdAt' => $oldStamp,
                'updatedAt' => $oldStamp,
            ]],
        ])->assertOk();

        $this->assertDatabaseHas('tasks', [
            'user_id' => $user->id,
            'title' => 'Late arrival',
        ]);

        // Client A pulls again. The row exists but its client updatedAt
        // predates the cursor, so incremental pull must still return it.
        $pull = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => $version,
        ])->assertOk();

        $titles = array_column($pull->json('data.tasks'), 'title');
        $this->assertContains('Late arrival', $titles);

        Carbon::setTestNow();
    }

    public function test_sync_prune_removes_expired_chunks_and_old_versions(): void
    {
        $user = User::factory()->create();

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
}
