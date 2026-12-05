<?php

namespace App\Services\DatabaseBackup;

class DeadlineAlarm
{
    private bool $armed = false;

    private bool $previousAsyncSignals = false;

    private mixed $previousHandler = null;

    public function __construct(int $seconds)
    {
        if (
            $seconds < 1
            || ! extension_loaded('pcntl')
            || ! function_exists('pcntl_alarm')
            || ! function_exists('pcntl_async_signals')
            || ! function_exists('pcntl_signal_get_handler')
        ) {
            return;
        }

        $this->previousAsyncSignals = pcntl_async_signals(true);
        $this->previousHandler = pcntl_signal_get_handler(SIGALRM);
        pcntl_signal(SIGALRM, static function (): never {
            throw new BackupFailure('timeout', false);
        });
        pcntl_alarm($seconds);
        $this->armed = true;
    }

    public function cancel(): void
    {
        if (! $this->armed) {
            return;
        }

        pcntl_alarm(0);
        pcntl_signal(SIGALRM, $this->previousHandler);
        pcntl_async_signals($this->previousAsyncSignals);
        $this->armed = false;
    }
}
