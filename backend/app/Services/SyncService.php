<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class SyncService
{
    /**
     * Feature registry: request key => table, identity, and field maps.
     *
     * Each entry:
     *  - table:        database table name
     *  - singleton:    upserted by user_id (no client id)
     *  - map:          request camelCase field => database snake_case column
     *  - booleans:     snake_case columns stored as booleans
     *  - decimals:     snake_case columns stored as decimals
     *  - timestamps:   snake_case columns serialized as ISO 8601 UTC on pull
     *  - json:         snake_case columns stored as JSON and decoded on pull
     *  - bigints:      snake_case columns returned as integers on pull
     *  - integerStrings: snake_case columns returned as int when numeric
     *  - append_only:  deduplicated by idempotency_key within 24 hours
     */
    private const FEATURES = [
        'tasks' => [
            'table' => 'tasks',
            'singleton' => false,
            'map' => [
                'id' => 'id', 'title' => 'title', 'category' => 'category',
                'isCompleted' => 'is_completed', 'isSelected' => 'is_selected',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at',
                'description' => 'description', 'completedAt' => 'completed_at',
                'defaultDurationMinutes' => 'default_duration_minutes',
                'archivedAt' => 'archived_at', 'dueAt' => 'due_at', 'deletedAt' => 'deleted_at',
            ],
            'booleans' => ['is_completed', 'is_selected'],
            'timestamps' => ['created_at', 'updated_at', 'completed_at', 'archived_at', 'due_at', 'deleted_at'],
        ],
        'subtasks' => [
            'table' => 'subtasks',
            'singleton' => false,
            'map' => [
                'id' => 'id', 'taskId' => 'task_id', 'title' => 'title',
                'isCompleted' => 'is_completed', 'position' => 'position',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at',
                'parentSubtaskId' => 'parent_subtask_id', 'deletedAt' => 'deleted_at',
            ],
            'booleans' => ['is_completed'],
            'timestamps' => ['created_at', 'updated_at', 'deleted_at'],
        ],
        'journalEntries' => [
            'table' => 'journal_entries',
            'singleton' => false,
            'map' => [
                'id' => 'id', 'date' => 'date', 'content' => 'content',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at', 'deletedAt' => 'deleted_at',
            ],
            'timestamps' => ['created_at', 'updated_at', 'deleted_at'],
        ],
        'journalNotes' => [
            'table' => 'journal_notes',
            'singleton' => false,
            'map' => [
                'id' => 'id', 'dailyEntryId' => 'daily_entry_id', 'title' => 'title',
                'content' => 'content', 'noteType' => 'note_type', 'createdAt' => 'created_at',
                'updatedAt' => 'updated_at', 'sessionId' => 'session_id', 'mood' => 'mood',
                'imageUrls' => 'image_urls', 'deletedAt' => 'deleted_at',
            ],
            'timestamps' => ['created_at', 'updated_at', 'deleted_at'],
            'json' => ['image_urls'],
        ],
        'calendarRecurrenceSeries' => [
            'table' => 'calendar_recurrence_series',
            'singleton' => false,
            'map' => [
                'id' => 'id', 'taskId' => 'task_id', 'startDate' => 'start_date',
                'isActive' => 'is_active',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at', 'deletedAt' => 'deleted_at',
            ],
            'booleans' => ['is_active'],
            'timestamps' => ['created_at', 'updated_at', 'deleted_at'],
        ],
        'calendarRecurrenceRuleSegments' => [
            'table' => 'calendar_recurrence_rule_segments',
            'singleton' => false,
            'map' => [
                'id' => 'id', 'seriesId' => 'series_id', 'effectiveFrom' => 'effective_from',
                'frequency' => 'frequency', 'interval' => 'interval',
                'weekdays' => 'weekdays', 'monthlyMode' => 'monthly_mode',
                'monthDay' => 'month_day', 'weekday' => 'weekday',
                'weekdayOrdinal' => 'weekday_ordinal', 'startTime' => 'start_time',
                'durationMinutes' => 'duration_minutes', 'effectiveThrough' => 'effective_through',
                'endDate' => 'end_date', 'occurrenceCount' => 'occurrence_count',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at', 'deletedAt' => 'deleted_at',
            ],
            'timestamps' => ['created_at', 'updated_at', 'deleted_at'],
            'json' => ['weekdays'],
            'integerStrings' => ['weekday_ordinal'],
        ],
        'calendarScheduledOccurrences' => [
            'table' => 'calendar_scheduled_occurrences',
            'singleton' => false,
            'map' => [
                'id' => 'id', 'taskId' => 'task_id', 'seriesId' => 'series_id',
                'segmentId' => 'segment_id', 'date' => 'date', 'startTime' => 'start_time',
                'durationMinutes' => 'duration_minutes', 'title' => 'title',
                'description' => 'description', 'category' => 'category',
                'isCompleted' => 'is_completed', 'completedAt' => 'completed_at',
                'isSkipped' => 'is_skipped',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at', 'deletedAt' => 'deleted_at',
            ],
            'booleans' => ['is_completed', 'is_skipped'],
            'timestamps' => ['completed_at', 'created_at', 'updated_at', 'deleted_at'],
        ],
        'sleepScheduleSettings' => [
            'table' => 'sleep_schedule_settings',
            'singleton' => true,
            'map' => [
                'wakeTime' => 'wake_time', 'targetSleepDurationMinutes' => 'target_sleep_duration_minutes',
                'bedTimeOverride' => 'bed_time_override',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at', 'deletedAt' => 'deleted_at',
            ],
            'timestamps' => ['created_at', 'updated_at', 'deleted_at'],
        ],
        'sleepActualRecords' => [
            'table' => 'sleep_actual_records',
            'singleton' => false,
            'map' => [
                'id' => 'id', 'sleepDate' => 'sleep_date', 'bedAt' => 'bed_at', 'wakeAt' => 'wake_at',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at', 'deletedAt' => 'deleted_at',
            ],
            'timestamps' => ['created_at', 'updated_at', 'deleted_at'],
            'bigints' => ['bed_at', 'wake_at'],
        ],
        'sleepRecoveryEntries' => [
            'table' => 'sleep_recovery_entries',
            'singleton' => false,
            'map' => [
                'id' => 'id', 'legacyEvent' => 'legacy_event', 'reason' => 'reason',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at', 'deletedAt' => 'deleted_at',
            ],
            'timestamps' => ['created_at', 'updated_at', 'deleted_at'],
            'json' => ['legacy_event'],
        ],
        'brainDumpThoughts' => [
            'table' => 'brain_dump_thoughts',
            'singleton' => false,
            'map' => [
                'id' => 'id', 'content' => 'content', 'lastMutationId' => 'last_mutation_id',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at', 'deletedAt' => 'deleted_at',
            ],
            'timestamps' => ['created_at', 'updated_at', 'deleted_at'],
        ],
        'timerSettings' => [
            'table' => 'timer_settings',
            'singleton' => true,
            'map' => [
                'focusDuration' => 'focus_duration', 'shortBreakDuration' => 'short_break_duration',
                'longBreakDuration' => 'long_break_duration', 'sessionCountLimit' => 'session_count_limit',
                'attributeSessionOverrun' => 'attribute_session_overrun', 'timerMode' => 'timer_mode',
                'adaptiveBreakRatio' => 'adaptive_break_ratio',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at', 'deletedAt' => 'deleted_at',
            ],
            'booleans' => ['attribute_session_overrun'],
            'decimals' => ['adaptive_break_ratio'],
            'timestamps' => ['created_at', 'updated_at', 'deleted_at'],
        ],
        'activeTimer' => [
            'table' => 'active_timers',
            'singleton' => true,
            'map' => [
                'status' => 'status', 'currentSessionType' => 'current_session_type',
                'currentSessionCount' => 'current_session_count',
                'sessionDurationSeconds' => 'session_duration_seconds',
                'sessionProgressSeconds' => 'session_progress_seconds',
                'segmentStartedAt' => 'segment_started_at', 'endsAt' => 'ends_at',
                'pausedRemainingSeconds' => 'paused_remaining_seconds',
                'timerRunId' => 'timer_run_id',
                'activeRunDurationSeconds' => 'active_run_duration_seconds',
                'adaptiveBreakOverrideSeconds' => 'adaptive_break_override_seconds',
                'stopwatchState' => 'stopwatch_state',
                'transitionId' => 'transition_id',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at',
            ],
            'timestamps' => [
                'segment_started_at', 'ends_at', 'created_at', 'updated_at',
            ],
            'json' => ['stopwatch_state'],
        ],
        'completedSessions' => [
            'table' => 'completed_sessions',
            'singleton' => false,
            'append_only' => true,
            'map' => [
                'id' => 'id', 'sessionType' => 'session_type',
                'durationInSeconds' => 'duration_in_seconds',
                'completedAt' => 'completed_at', 'createdAt' => 'created_at',
                'updatedAt' => 'updated_at', 'idempotencyKey' => 'idempotency_key',
                'deletedAt' => 'deleted_at',
            ],
            'timestamps' => ['completed_at', 'created_at', 'updated_at', 'deleted_at'],
        ],
        'trackedIntervals' => [
            'table' => 'tracked_intervals',
            'singleton' => false,
            'append_only' => true,
            'map' => [
                'id' => 'id', 'kind' => 'kind', 'startedAt' => 'started_at',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at', 'endedAt' => 'ended_at',
                'sessionId' => 'session_id', 'idempotencyKey' => 'idempotency_key',
                'deletedAt' => 'deleted_at',
            ],
            'timestamps' => ['started_at', 'ended_at', 'created_at', 'updated_at', 'deleted_at'],
        ],
        'profile' => [
            'table' => 'profiles',
            'singleton' => true,
            'map' => [
                'displayName' => 'display_name', 'bio' => 'bio',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at',
            ],
            'timestamps' => ['created_at', 'updated_at'],
        ],
        'backgroundAssets' => [
            'table' => 'background_assets',
            'singleton' => false,
            'map' => [
                'id' => 'id', 'title' => 'title', 'mediaType' => 'media_type',
                'contentType' => 'content_type', 'sizeBytes' => 'size_bytes',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at', 'deletedAt' => 'deleted_at',
            ],
            'timestamps' => ['created_at', 'updated_at', 'deleted_at'],
            'bigints' => ['size_bytes'],
        ],
        'backgroundSettings' => [
            'table' => 'background_settings',
            'singleton' => true,
            'map' => [
                'activeBackgroundId' => 'active_background_id',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at',
            ],
            'timestamps' => ['created_at', 'updated_at'],
        ],
        'themeSettings' => [
            'table' => 'theme_settings',
            'singleton' => true,
            'initial_insert_only' => true,
            'map' => [
                'theme' => 'theme', 'createdAt' => 'created_at', 'updatedAt' => 'updated_at',
            ],
            'timestamps' => ['created_at', 'updated_at'],
        ],
        'musicSongs' => [
            'table' => 'music_songs',
            // Synced songs are always custom (is_custom = true); recommended
            // songs stay local only and are never synced.
            'singleton' => false,
            'map' => [
                'id' => 'id', 'title' => 'title', 'src' => 'src', 'isCustom' => 'is_custom',
                'createdAt' => 'created_at', 'updatedAt' => 'updated_at', 'deletedAt' => 'deleted_at',
            ],
            'booleans' => ['is_custom'],
            'timestamps' => ['created_at', 'updated_at', 'deleted_at'],
        ],
    ];

    /**
     * Process one reassembled sync request and return the merged server state.
     *
     * @return array<string, mixed>
     */
    public function process(User $user, array $payload, int $lastSyncVersion): array
    {
        $userId = $user->getKey();
        $versionTimestamp = $this->versionTimestamp($lastSyncVersion);

        $conflicts = [];

        DB::transaction(function () use ($payload, $userId, &$conflicts): void {
            foreach (self::FEATURES as $key => $feature) {
                if (! array_key_exists($key, $payload)) {
                    continue;
                }

                $entities = $payload[$key];

                if ($feature['singleton']) {
                    $entities = is_array($entities) ? array_values($entities) : [$entities];

                    // A singleton feature is one row. If it was split across chunks
                    // (or sent as several partial entities), merge the partials
                    // field by field, last write wins, so no field is lost and the
                    // upsert covers every NOT NULL column.
                    if (is_array($entities)) {
                        $merged = [];
                        foreach ($entities as $entity) {
                            if (is_array($entity)) {
                                $merged = array_merge($merged, $entity);
                            }
                        }
                        $entities = $merged ? [$merged] : [];
                    }
                }

                if (! is_array($entities)) {
                    continue;
                }

                foreach ($entities as $entity) {
                    if (! is_array($entity)) {
                        continue;
                    }

                    if ($key === 'backgroundAssets') {
                        $this->applyBackgroundAsset($userId, $entity, $conflicts);

                        continue;
                    }

                    if ($key === 'backgroundSettings') {
                        $this->validateBackgroundSelection($userId, $entity);
                    }

                    $this->applyEntity($userId, $feature, $entity, $conflicts);
                }
            }
        });

        $serverTime = now();
        $version = DB::table('sync_versions')->insertGetId([
            'timestamp' => $serverTime->format('Y-m-d H:i:s.u'),
        ], 'version');

        $state = $this->pull($userId, $versionTimestamp);
        if (filter_var($payload['backgroundInitialSync'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
            $assetFeature = self::FEATURES['backgroundAssets'];
            $assets = DB::table($assetFeature['table'])
                ->where('user_id', $userId)
                ->orderByDesc('created_at')
                ->orderByDesc('id')
                ->get();
            $state['backgroundAssets'] = $assets
                ->map(fn ($row) => $this->rowToEntity($assetFeature, (array) $row))
                ->all();

            $settingsFeature = self::FEATURES['backgroundSettings'];
            $settings = DB::table($settingsFeature['table'])->where('user_id', $userId)->first();
            $state['backgroundSettings'] = $settings
                ? $this->rowToEntity($settingsFeature, (array) $settings)
                : null;
        }
        if ($this->hasInitialThemeSync($payload['themeSettings'] ?? null)) {
            $feature = self::FEATURES['themeSettings'];
            $row = DB::table($feature['table'])->where('user_id', $userId)->first();
            $state['themeSettings'] = $row
                ? $this->rowToEntity($feature, (array) $row)
                : null;
        }

        return [
            'serverVersion' => (int) $version,
            'serverTime' => $serverTime->utc()->format('Y-m-d\TH:i:s.v\Z'),
            'conflicts' => $conflicts,
            'state' => $state,
        ];
    }

    /**
     * Background metadata can only rename an existing, live asset. Verified
     * media fields and tombstones are owned by the dedicated media endpoints.
     *
     * @param  array<string, mixed>  $entity
     * @param  array<int, array<string, mixed>>  $conflicts
     */
    private function applyBackgroundAsset(int $userId, array $entity, array &$conflicts): void
    {
        $asset = DB::table('background_assets')
            ->where('user_id', $userId)
            ->where('id', $entity['id'])
            ->first();

        if (! $asset || $asset->deleted_at !== null) {
            return;
        }

        $updatedAt = $entity['updatedAt'];
        if (Carbon::parse($asset->updated_at)->gt(Carbon::parse($updatedAt))) {
            $conflicts[] = [
                'feature' => 'backgroundAssets',
                'entityId' => $entity['id'],
                'serverUpdatedAt' => Carbon::parse($asset->updated_at)->utc()->format('Y-m-d\TH:i:s.v\Z'),
                'clientUpdatedAt' => $updatedAt,
            ];

            return;
        }

        DB::table('background_assets')->where('user_id', $userId)->where('id', $entity['id'])->update([
            'title' => $entity['title'],
            'updated_at' => $this->normalizeTs($updatedAt),
            'synced_at' => now()->format('Y-m-d H:i:s.u'),
        ]);
    }

    /** @param array<string, mixed> $entity */
    private function validateBackgroundSelection(int $userId, array $entity): void
    {
        $activeId = $entity['activeBackgroundId'] ?? null;
        if ($activeId === null) {
            return;
        }

        $existing = DB::table('background_settings')->where('user_id', $userId)->first();
        if ($existing && Carbon::parse($existing->updated_at)->gt(Carbon::parse($entity['updatedAt']))) {
            return;
        }

        $isOwnedAndLive = DB::table('background_assets')
            ->where('user_id', $userId)
            ->where('id', $activeId)
            ->whereNull('deleted_at')
            ->exists();

        if (! $isOwnedAndLive) {
            throw ValidationException::withMessages([
                'backgroundSettings.0.activeBackgroundId' => ['The selected background is unavailable.'],
            ]);
        }
    }

    /**
     * Apply a single entity (upsert or soft deletion) with last write wins.
     *
     * @param  array<string, mixed>  $feature
     * @param  array<string, mixed>  $entity
     * @param  array<int, array<string, mixed>>  $conflicts
     */
    private function applyEntity(int $userId, array $feature, array $entity, array &$conflicts): void
    {
        $table = $feature['table'];
        $map = $feature['map'];
        $singleton = $feature['singleton'];

        $deletedAt = $entity['deletedAt'] ?? null;
        $updatedAt = $entity['updatedAt'] ?? $deletedAt ?? now()->toIso8601String();

        $lookup = $singleton
            ? DB::table($table)->where('user_id', $userId)->first()
            : DB::table($table)->where('user_id', $userId)->where('id', $entity['id'] ?? null)->first();

        $initialInsertOnly = ($feature['initial_insert_only'] ?? false)
            && filter_var($entity['initialSync'] ?? false, FILTER_VALIDATE_BOOLEAN);

        if ($initialInsertOnly && $lookup) {
            return;
        }

        // A deletion for an entity the server has never seen is a no-op.
        // Inserting the tombstone would violate NOT NULL columns and fail
        // the whole sync batch.
        if (! $lookup && ($entity['deletedAt'] ?? null) !== null) {
            return;
        }

        if ($feature['append_only'] ?? false) {
            $key = $entity['idempotencyKey'] ?? null;

            if ($key !== null) {
                $duplicate = DB::table($table)
                    ->where('user_id', $userId)
                    ->where('idempotency_key', $key)
                    ->when($lookup, fn ($q) => $q->where('id', '!=', $lookup->id))
                    ->first();

                if ($duplicate) {
                    return;
                }
            }
        }

        if ($lookup && Carbon::parse($lookup->updated_at)->gt(Carbon::parse($updatedAt))) {
            $conflicts[] = [
                'feature' => $this->featureName($feature),
                'entityId' => $singleton ? null : ($entity['id'] ?? null),
                'serverUpdatedAt' => Carbon::parse($lookup->updated_at)->utc()->format('Y-m-d\TH:i:s.v\Z'),
                'clientUpdatedAt' => $updatedAt,
            ];

            return;
        }

        if ($singleton && isset($entity['id'])) {
            Log::warning('Sync singleton entity included an id; ignoring it.', [
                'feature' => $this->featureName($feature),
                'id' => $entity['id'],
            ]);
        }
        $timestamps = $feature['timestamps'] ?? [];
        $jsonColumns = $feature['json'] ?? [];

        foreach ($map as $requestField => $column) {
            if ($column === 'id' && $singleton) {
                continue;
            }

            if (! array_key_exists($requestField, $entity)) {
                continue;
            }

            $value = $entity[$requestField];

            if (in_array($column, $feature['booleans'] ?? [], true)) {
                $value = (bool) $value;
            } elseif (in_array($column, $feature['integerStrings'] ?? [], true) && is_int($value)) {
                $value = (string) $value;
            } elseif (in_array($column, $jsonColumns, true) && is_array($value)) {
                $value = json_encode($value);
            } elseif ($value !== null && in_array($column, $timestamps, true) && $column !== 'updated_at' && $column !== 'deleted_at') {
                $value = $this->normalizeTs($value);
            }

            $row[$column] = $value;
        }

        if (! $singleton && ! isset($row['id'])) {
            return;
        }

        $row['updated_at'] = $this->normalizeTs($updatedAt);
        // synced_at is the server stamped change feed cursor for incremental
        // pull; updated_at stays client owned for last write wins.
        $row['synced_at'] = now()->format('Y-m-d H:i:s.u');
        $row['user_id'] = $userId;

        if (array_key_exists('deleted_at', $row)) {
            $row['deleted_at'] = $row['deleted_at'] !== null ? $this->normalizeTs($row['deleted_at']) : null;
        }

        if ($lookup) {
            unset($row['created_at'], $row['user_id'], $row['id']);
            DB::table($table)->where($singleton ? 'user_id' : 'id', $singleton ? $userId : $lookup->id)->update($row);

            return;
        }

        $row['created_at'] = $this->normalizeTs($entity['createdAt'] ?? now()->toIso8601String());

        if ($singleton) {
            unset($row['id']);
        }

        if ($initialInsertOnly) {
            DB::table($table)->insertOrIgnore($row);

            return;
        }

        DB::table($table)->insert($row);
    }

    private function hasInitialThemeSync(mixed $entities): bool
    {
        if (! is_array($entities)) {
            return false;
        }

        if (array_key_exists('initialSync', $entities)) {
            return filter_var($entities['initialSync'], FILTER_VALIDATE_BOOLEAN);
        }

        foreach ($entities as $entity) {
            if (is_array($entity) && filter_var($entity['initialSync'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Normalize any client supplied timestamp to a canonical UTC string so
     * stored values and sync_versions share one comparable format.
     */
    private function normalizeTs(mixed $value): string
    {
        // Keep sub-second precision so incremental pull can order writes that
        // land in the same second as a sync version boundary.
        // Carbon::parse is lenient; callers are expected to send ISO 8601
        // with an explicit offset. Strict validation is deferred to avoid
        // rejecting older clients.
        return Carbon::parse($value)->utc()->format('Y-m-d H:i:s.u');
    }

    /**
     * Pull incremental changes for the user since the given version timestamp.
     *
     * @return array<string, mixed>
     */
    private function pull(int $userId, ?string $versionTimestamp): array
    {
        $state = [];

        foreach (self::FEATURES as $key => $feature) {
            $table = $feature['table'];

            $query = DB::table($table)->where('user_id', $userId);

            if ($versionTimestamp !== null) {
                // Pull on the server stamped write time, not the client
                // updated_at/deleted_at: a row written after the cursor can
                // carry an older client timestamp (late offline flush or
                // first sign in migration) and must still be delivered.
                $query->where('synced_at', '>', $versionTimestamp);
            }

            $rows = $query->get();

            $mapped = $rows->map(fn ($row) => $this->rowToEntity($feature, (array) $row))->values();

            $state[$key] = $feature['singleton'] ? ($mapped->first() ?? null) : $mapped->all();
        }

        return $state;
    }

    /**
     * Map a database row back to the request camelCase entity shape.
     *
     * @param  array<string, mixed>  $feature
     * @param  array<string, mixed>  $row
     * @return array<string, mixed>
     */
    private function rowToEntity(array $feature, array $row): array
    {
        $entity = [];

        $booleans = $feature['booleans'] ?? [];
        $decimals = $feature['decimals'] ?? [];
        $timestamps = $feature['timestamps'] ?? [];
        $jsonColumns = $feature['json'] ?? [];
        $bigints = $feature['bigints'] ?? [];
        $integerStrings = $feature['integerStrings'] ?? [];

        foreach ($feature['map'] as $requestField => $column) {
            if (! array_key_exists($column, $row)) {
                continue;
            }

            $value = $row[$column];

            if (in_array($column, $booleans, true)) {
                $value = (bool) $value;
            } elseif (in_array($column, $decimals, true) && $value !== null) {
                $value = (float) $value;
            } elseif (in_array($column, $timestamps, true)) {
                $value = $value !== null
                    ? Carbon::parse($value)->utc()->format('Y-m-d\TH:i:s.v\Z')
                    : null;
            } elseif (in_array($column, $jsonColumns, true)) {
                $value = $value !== null ? json_decode((string) $value, true) : null;
            } elseif (in_array($column, $bigints, true)) {
                $value = $value !== null ? (int) $value : null;
            } elseif (in_array($column, $integerStrings, true) && is_string($value) && ctype_digit($value)) {
                $value = (int) $value;
            }

            $entity[$requestField] = $value;
        }

        return $entity;
    }

    private function versionTimestamp(int $lastSyncVersion): ?string
    {
        if ($lastSyncVersion <= 0) {
            return null;
        }

        $row = DB::table('sync_versions')->where('version', $lastSyncVersion)->first();

        return $row?->timestamp;
    }

    /**
     * @param  array<string, mixed>  $feature
     */
    private function featureName(array $feature): string
    {
        foreach (self::FEATURES as $key => $entry) {
            if ($entry === $feature) {
                return $key;
            }
        }

        return $feature['table'];
    }
}
