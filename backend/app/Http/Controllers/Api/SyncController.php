<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Services\AuthAuditLogger;
use App\Services\SyncService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Validator;

class SyncController extends Controller
{
    use ApiResponse;

    private const RATE_LIMIT = 60;

    private const CHUNK_TTL_HOURS = 1;

    private const PAYLOAD_KEYS = [
        'tasks', 'subtasks', 'journalEntries', 'journalNotes',
        'calendarRecurrenceSeries', 'calendarRecurrenceRuleSegments', 'calendarScheduledOccurrences',
        'sleepScheduleSettings', 'sleepActualRecords', 'sleepRecoveryEntries',
        'brainDumpThoughts', 'timerSettings', 'activeTimer', 'completedSessions', 'trackedIntervals',
        'profile', 'musicSongs', 'themeSettings',
        'backgroundAssets', 'backgroundSettings',
    ];

    public function __construct(
        private SyncService $sync,
        private AuthAuditLogger $auditLogger,
    ) {}

    public function sync(Request $request): JsonResponse
    {
        $user = $request->user();
        $userId = $user->getKey();

        if (! $this->passesRateLimit($userId)) {
            $this->auditLogger->record('sync', 'rate_limited', $user, $this->clientLabel($user));

            $retryAfter = max(1, RateLimiter::availableIn('sync:'.$userId));

            return response()->json([
                'success' => false,
                'message' => 'Too Many Requests.',
            ], 429, ['Retry-After' => (string) $retryAfter]);
        }

        $validator = Validator::make($request->all(), [
            'lastSyncVersion' => ['required', 'integer', 'min:0'],
            'chunkIndex' => ['sometimes', 'integer', 'min:0'],
            // A chunk is only meaningful with its group key and size, so a
            // lone chunkIndex must not slip through to a null sha insert.
            'totalChunks' => ['required_with:chunkIndex', 'integer', 'min:1'],
            'payloadSha256' => ['required_with:chunkIndex', 'string', 'size:64'],
            // The chunk body and its hash let the server verify the exact bytes
            // it received, without re serializing (PHP and JS disagree on empty
            // objects, slashes, and unicode, which a re hash would reject).
            'chunkJson' => ['required_with:chunkIndex', 'string'],
            'chunkSha256' => ['required_with:chunkIndex', 'string', 'size:64'],
            'backgroundInitialSync' => ['sometimes', 'boolean'],
        ]);
        $validated = $validator->validate();

        $isChunked = $request->has('chunkIndex');

        if ($isChunked) {
            return $this->handleChunk($request, $user, $userId, $validated);
        }

        $payload = $this->extractPayload($request);

        return $this->respond($user, $userId, $payload, (int) $validated['lastSyncVersion']);
    }

    private function handleChunk(Request $request, $user, int $userId, array $validated): JsonResponse
    {
        $chunkIndex = (int) $validated['chunkIndex'];
        $totalChunks = (int) $validated['totalChunks'];
        $sha = $validated['payloadSha256'];
        $chunkJson = $validated['chunkJson'];
        $chunkSha256 = $validated['chunkSha256'];

        if ($chunkIndex >= $totalChunks) {
            return $this->error('chunkIndex must be below totalChunks.', null, 422);
        }

        // Verify the chunk against the hash of the exact bytes the client sent.
        // A mismatch means the chunk was corrupted or forged, so reject it and
        // store nothing; the group can never complete with a bad chunk.
        if (! hash_equals($chunkSha256, hash('sha256', $chunkJson))) {
            $this->auditLogger->record('sync', 'chunk_integrity_rejected', $user, $this->clientLabel($user));

            return $this->error('chunkSha256 does not match chunkJson.', null, 422);
        }

        $existing = DB::table('sync_chunks')
            ->where('user_id', $userId)
            ->where('payload_sha256', $sha)
            ->where('chunk_index', $chunkIndex)
            ->first();

        if ($existing && $existing->payload !== $chunkJson) {
            // A retry arrived with different bytes for the same chunk index.
            // Warn rather than overwrite silently.
            Log::warning(
                'Sync chunk retry with differing payload.',
                ['user_id' => $userId, 'chunk_index' => $chunkIndex],
            );
        }

        // updateOrInsert plus the unique index keeps a retried chunk idempotent:
        // the row is replaced, never duplicated, so reassembly stays correct.
        DB::table('sync_chunks')->updateOrInsert(
            ['user_id' => $userId, 'payload_sha256' => $sha, 'chunk_index' => $chunkIndex],
            [
                'total_chunks' => $totalChunks,
                'payload' => $chunkJson,
                'created_at' => now(),
                'expires_at' => now()->addHours(self::CHUNK_TTL_HOURS),
            ],
        );

        $received = DB::table('sync_chunks')
            ->where('user_id', $userId)
            ->where('payload_sha256', $sha)
            ->distinct()
            ->count('chunk_index');

        if ($received < $totalChunks) {
            return $this->success([
                'receivedChunks' => $received,
                'totalChunks' => $totalChunks,
                'complete' => false,
            ], 'Chunk received.');
        }

        $chunks = DB::table('sync_chunks')
            ->where('user_id', $userId)
            ->where('payload_sha256', $sha)
            ->orderBy('chunk_index')
            ->get();

        $merged = [];
        foreach ($chunks as $chunk) {
            $decoded = json_decode($chunk->payload, true);
            if (! is_array($decoded)) {
                continue;
            }

            foreach ($decoded as $featureKey => $value) {
                $existingList = isset($merged[$featureKey]) && is_array($merged[$featureKey]) && array_is_list($merged[$featureKey]);
                $incomingList = is_array($value) && array_is_list($value);

                if ($existingList && $incomingList) {
                    $merged[$featureKey] = array_merge($merged[$featureKey], $value);
                } else {
                    $merged[$featureKey] = $value;
                }
            }
        }

        DB::table('sync_chunks')->where('user_id', $userId)->where('payload_sha256', $sha)->delete();

        // Each chunk was verified against its own hash on arrival, so the merged
        // payload is intact. The group key (payloadSha256) is the client computed
        // full payload hash, used only to group chunks, never recomputed here.
        $merged['backgroundInitialSync'] = $request->boolean('backgroundInitialSync');

        return $this->respond($user, $userId, $merged, (int) $validated['lastSyncVersion']);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function respond($user, int $userId, array $payload, int $lastSyncVersion): JsonResponse
    {
        $startedAt = microtime(true);

        $this->validateActiveTimerPayload($payload);
        $this->validateThemeSettingsPayload($payload);
        $this->validateBackgroundPayload($payload);

        $result = $this->sync->process($user, $payload, $lastSyncVersion);

        $durationMs = (int) round((microtime(true) - $startedAt) * 1000);
        $this->auditLogger->record('sync', 'success', $user, $this->clientLabel($user));

        $response = [
            'serverVersion' => $result['serverVersion'],
            'serverTime' => $result['serverTime'],
            'conflicts' => $result['conflicts'],
        ] + $result['state'];

        return $this->success($response, 'Sync complete.');
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function validateActiveTimerPayload(array $payload): void
    {
        if (! array_key_exists('activeTimer', $payload)) {
            return;
        }

        $validator = Validator::make(['activeTimer' => $payload['activeTimer']], [
            'activeTimer' => ['array', 'max:1'],
            'activeTimer.*' => ['required', 'array'],
            'activeTimer.*.status' => ['required', 'string', 'in:idle,running,paused'],
            'activeTimer.*.currentSessionType' => ['required', 'string', 'in:Focus,Short Break,Long Break'],
            'activeTimer.*.currentSessionCount' => ['required', 'integer', 'min:0'],
            'activeTimer.*.sessionDurationSeconds' => ['required', 'integer', 'min:0'],
            'activeTimer.*.sessionProgressSeconds' => ['required', 'integer', 'min:0'],
            'activeTimer.*.segmentStartedAt' => ['nullable', 'date'],
            'activeTimer.*.endsAt' => ['nullable', 'date'],
            'activeTimer.*.pausedRemainingSeconds' => ['nullable', 'integer', 'min:0'],
            'activeTimer.*.timerRunId' => ['nullable', 'uuid'],
            'activeTimer.*.activeRunDurationSeconds' => ['nullable', 'integer', 'min:0'],
            'activeTimer.*.adaptiveBreakOverrideSeconds' => ['nullable', 'integer', 'min:0'],
            'activeTimer.*.stopwatchState' => [
                'sometimes', 'nullable',
                'array:status,elapsedMilliseconds,segmentStartedAt,resumeOnModeReturn,resumeCountdownOnReturn',
            ],
            'activeTimer.*.stopwatchState.status' => ['sometimes', 'string', 'in:idle,running,paused,stopped'],
            'activeTimer.*.stopwatchState.elapsedMilliseconds' => ['sometimes', 'integer', 'min:0'],
            'activeTimer.*.stopwatchState.segmentStartedAt' => ['sometimes', 'nullable', 'date'],
            'activeTimer.*.stopwatchState.resumeOnModeReturn' => ['sometimes', 'boolean'],
            'activeTimer.*.stopwatchState.resumeCountdownOnReturn' => ['sometimes', 'boolean'],
            'activeTimer.*.transitionId' => ['required', 'uuid'],
            'activeTimer.*.createdAt' => ['required', 'date'],
            'activeTimer.*.updatedAt' => ['required', 'date'],
        ]);

        $validator->after(function ($validator) use ($payload): void {
            foreach ($payload['activeTimer'] as $index => $timer) {
                if (! is_array($timer)) {
                    continue;
                }

                $stopwatch = $timer['stopwatchState'] ?? null;
                if (is_array($stopwatch)) {
                    foreach ([
                        'status',
                        'elapsedMilliseconds',
                        'segmentStartedAt',
                        'resumeOnModeReturn',
                        'resumeCountdownOnReturn',
                    ] as $field) {
                        if (! array_key_exists($field, $stopwatch)) {
                            $validator->errors()->add(
                                "activeTimer.$index.stopwatchState.$field",
                                'This field is required when stopwatch state is present.',
                            );
                        }
                    }

                    $stopwatchStatus = $stopwatch['status'] ?? null;
                    $hasStopwatchSegment = ($stopwatch['segmentStartedAt'] ?? null) !== null;
                    if ($stopwatchStatus === 'running' && ! $hasStopwatchSegment) {
                        $validator->errors()->add(
                            "activeTimer.$index.stopwatchState.segmentStartedAt",
                            'A running stopwatch requires a segment start time.',
                        );
                    } elseif ($stopwatchStatus !== null && $stopwatchStatus !== 'running' && $hasStopwatchSegment) {
                        $validator->errors()->add(
                            "activeTimer.$index.stopwatchState.segmentStartedAt",
                            'A non-running stopwatch cannot have a segment start time.',
                        );
                    }

                    if (
                        $stopwatchStatus === 'idle' &&
                        ($stopwatch['elapsedMilliseconds'] ?? 0) !== 0
                    ) {
                        $validator->errors()->add(
                            "activeTimer.$index.stopwatchState.elapsedMilliseconds",
                            'An idle stopwatch must have zero elapsed time.',
                        );
                    }

                    if (
                        ($stopwatch['resumeOnModeReturn'] ?? false) &&
                        $stopwatchStatus !== 'paused'
                    ) {
                        $validator->errors()->add(
                            "activeTimer.$index.stopwatchState.resumeOnModeReturn",
                            'A stopwatch can resume on mode return only when paused.',
                        );
                    }
                }

                $status = $timer['status'] ?? null;
                $hasTimerRunId = ($timer['timerRunId'] ?? null) !== null;
                $hasActiveRunDuration = ($timer['activeRunDurationSeconds'] ?? null) !== null;
                $hasSegmentStart = ($timer['segmentStartedAt'] ?? null) !== null;
                $hasEnd = ($timer['endsAt'] ?? null) !== null;
                $hasPausedRemaining = ($timer['pausedRemainingSeconds'] ?? null) !== null;

                if ($status === 'running') {
                    foreach (['segmentStartedAt' => $hasSegmentStart, 'endsAt' => $hasEnd] as $field => $present) {
                        if (! $present) {
                            $validator->errors()->add("activeTimer.$index.$field", 'This field is required while running.');
                        }
                    }
                    if ($hasPausedRemaining || ! $hasTimerRunId) {
                        $validator->errors()->add("activeTimer.$index.status", 'Running timers require a run identity and cannot have paused remaining time.');
                    }
                } elseif ($status === 'paused') {
                    if (! $hasPausedRemaining || ! $hasTimerRunId) {
                        $validator->errors()->add("activeTimer.$index.status", 'Paused timers require remaining time and a run identity.');
                    }
                    if ($hasSegmentStart || $hasEnd) {
                        $validator->errors()->add("activeTimer.$index.status", 'Paused timers cannot have a running segment or end time.');
                    }
                } elseif ($status === 'idle') {
                    if ($hasTimerRunId || $hasActiveRunDuration || $hasSegmentStart || $hasEnd || $hasPausedRemaining) {
                        $validator->errors()->add("activeTimer.$index.status", 'Idle timers cannot have an active run or clock fields.');
                    }
                }
            }
        });

        $validator->validate();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function validateThemeSettingsPayload(array $payload): void
    {
        if (! array_key_exists('themeSettings', $payload)) {
            return;
        }

        $validator = Validator::make(['themeSettings' => $payload['themeSettings']], [
            'themeSettings' => ['required', 'array', 'max:1'],
            'themeSettings.*' => ['required', 'array'],
            'themeSettings.*.theme' => ['required', 'string', 'min:1', 'max:100'],
            'themeSettings.*.createdAt' => ['required', 'date'],
            'themeSettings.*.updatedAt' => ['required', 'date'],
            'themeSettings.*.initialSync' => ['sometimes', 'boolean'],
        ]);

        $validator->validate();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function validateBackgroundPayload(array $payload): void
    {
        if (array_key_exists('backgroundAssets', $payload)) {
            $validator = Validator::make(['backgroundAssets' => $payload['backgroundAssets']], [
                'backgroundAssets' => ['array', 'max:10'],
                'backgroundAssets.*' => ['required', 'array:id,title,mediaType,contentType,sizeBytes,createdAt,updatedAt'],
                'backgroundAssets.*.id' => ['required', 'uuid'],
                'backgroundAssets.*.title' => ['required', 'string', 'min:1', 'max:100'],
                'backgroundAssets.*.mediaType' => ['required', 'string', 'in:image,video'],
                'backgroundAssets.*.contentType' => ['required', 'string', 'in:image/jpeg,image/png,image/webp,video/mp4,video/webm'],
                'backgroundAssets.*.sizeBytes' => ['required', 'integer', 'min:1', 'max:52428800'],
                'backgroundAssets.*.createdAt' => ['required', 'date'],
                'backgroundAssets.*.updatedAt' => ['required', 'date'],
            ]);
            $validator->after(function ($validator) use ($payload): void {
                if (! is_array($payload['backgroundAssets'])) {
                    return;
                }

                foreach ($payload['backgroundAssets'] as $index => $asset) {
                    if (! is_array($asset)) {
                        continue;
                    }

                    $isImage = in_array($asset['contentType'] ?? null, ['image/jpeg', 'image/png', 'image/webp'], true);
                    $isVideo = in_array($asset['contentType'] ?? null, ['video/mp4', 'video/webm'], true);
                    $mediaType = $isImage ? 'image' : ($isVideo ? 'video' : null);
                    $maxBytes = $isImage ? 10_485_760 : 52_428_800;
                    if ($mediaType === null || ($asset['mediaType'] ?? null) !== $mediaType || (int) ($asset['sizeBytes'] ?? 0) > $maxBytes) {
                        $validator->errors()->add("backgroundAssets.$index.contentType", 'The verified media fields are invalid.');
                    }
                }
            });
            $validator->validate();
        }

        if (array_key_exists('backgroundSettings', $payload)) {
            Validator::make(['backgroundSettings' => $payload['backgroundSettings']], [
                'backgroundSettings' => ['required', 'array', 'max:1'],
                'backgroundSettings.*' => ['required', 'array:activeBackgroundId,createdAt,updatedAt'],
                'backgroundSettings.*.activeBackgroundId' => ['present', 'nullable', 'uuid'],
                'backgroundSettings.*.createdAt' => ['required', 'date'],
                'backgroundSettings.*.updatedAt' => ['required', 'date'],
            ])->validate();
        }

        if (array_key_exists('backgroundInitialSync', $payload) && ! is_bool($payload['backgroundInitialSync'])) {
            Validator::make(['backgroundInitialSync' => $payload['backgroundInitialSync']], [
                'backgroundInitialSync' => ['boolean'],
            ])->validate();
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function extractPayload(Request $request): array
    {
        // Decode the raw body rather than the input bag: the global
        // ConvertEmptyStringsToNull middleware rewrites "" to null, which
        // would turn legitimate empty strings (e.g. journal content) into
        // NOT NULL violations downstream. Sync entities must pass through
        // verbatim.
        $decoded = json_decode($request->getContent(), true);

        if (! is_array($decoded)) {
            return [];
        }

        $payload = [];

        foreach (self::PAYLOAD_KEYS as $key) {
            if (array_key_exists($key, $decoded)) {
                $payload[$key] = $decoded[$key];
            }
        }

        if (array_key_exists('backgroundInitialSync', $decoded)) {
            $payload['backgroundInitialSync'] = $decoded['backgroundInitialSync'];
        }

        return $payload;
    }

    private function passesRateLimit(int $userId): bool
    {
        // Intentionally keyed by user only (shared across tokens/devices) per spec AC-26.
        // A compromised token on one device can exhaust the quota for all devices.
        $key = 'sync:'.$userId;

        if (RateLimiter::tooManyAttempts($key, self::RATE_LIMIT)) {
            return false;
        }

        RateLimiter::hit($key, 60);

        return true;
    }

    private function clientLabel($user): ?string
    {
        $name = $user?->currentAccessToken()?->name;

        return in_array($name, ['web', 'mobile'], true) ? $name : null;
    }
}
