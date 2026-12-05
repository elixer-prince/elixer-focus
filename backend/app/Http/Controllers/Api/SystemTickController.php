<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Services\DatabaseBackup\BackupObjectStore;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;

class SystemTickController extends Controller
{
    use ApiResponse;

    private const FAILURE_LIMIT = 10;

    private const FAILURE_DECAY_SECONDS = 60;

    private const LOCK_KEY = 'system-tick';

    private const LOCK_SECONDS = 120;

    /**
     * UTC time (H:i) after which the daily scheduled backup is due.
     * Matches the GitHub Actions workflow cron `17 3 * * *` (03:17 UTC).
     * Before this time a missing verified backup means the backup is not yet due;
     * after it, a missing verified backup means the scheduled backup did not run.
     */
    private const BACKUP_DUE_AT_UTC = '03:17';

    public function __invoke(Request $request): JsonResponse
    {
        $secret = config('services.system_tick.secret');

        if (! is_string($secret) || strlen($secret) < 32) {
            return $this->error('System tick is not configured.', null, 503);
        }

        $providedSecret = $request->bearerToken() ?? '';
        $rateLimitKey = 'system-tick:'.hash_hmac(
            'sha256',
            (string) $request->ip(),
            (string) config('app.key'),
        );

        if (! hash_equals($secret, $providedSecret)) {
            if (RateLimiter::tooManyAttempts($rateLimitKey, self::FAILURE_LIMIT)) {
                $retryAfter = max(1, RateLimiter::availableIn($rateLimitKey));

                return $this->error('Too many requests.', null, 429)
                    ->header('Retry-After', (string) $retryAfter);
            }

            RateLimiter::hit($rateLimitKey, self::FAILURE_DECAY_SECONDS);

            return $this->error('Unauthorized.', null, 401);
        }

        RateLimiter::clear($rateLimitKey);

        $lock = Cache::store('database')->lock(self::LOCK_KEY, self::LOCK_SECONDS);

        if (! $lock->get()) {
            return $this->success(['status' => 'already_running'], 'System tick is already running.');
        }

        try {
            $queueExitCode = Artisan::call('queue:work', [
                'connection' => 'database',
                '--stop-when-empty' => true,
                '--max-jobs' => 10,
                '--max-time' => 20,
                '--sleep' => 1,
                '--timeout' => 20,
            ]);
            $scheduleExitCode = Artisan::call('schedule:run');

            if ($queueExitCode !== 0 || $scheduleExitCode !== 0) {
                return $this->error('Scheduled work failed.', null, 500);
            }

            $now = CarbonImmutable::now('UTC');

            try {
                $backupExists = app(BackupObjectStore::class)->hasVerifiedBackupForDay($now->startOfDay());
            } catch (\Throwable) {
                return $this->error('Current day backup could not be verified.', null, 500);
            }

            if (! $backupExists) {
                $status = Cache::store('database')->get('database-backup:last-result');

                if (
                    is_array($status)
                    && ($status['day'] ?? null) === $now->toDateString()
                    && ($status['status'] ?? null) === 'already_running'
                ) {
                    return $this->success(['status' => 'already_running'], 'Database backup is already running.');
                }

                $message = $now->format('H:i') >= self::BACKUP_DUE_AT_UTC
                    ? 'Scheduled backup was not verified.'
                    : 'Current day backup is not due and no verified backup exists.';

                return $this->error($message, null, 500);
            }
        } finally {
            $lock->release();
        }

        return $this->success([
            'status' => 'completed',
            'backup_verified' => true,
            'backup_day' => $now->toDateString(),
        ], 'System tick completed with a verified current day backup.');
    }
}
