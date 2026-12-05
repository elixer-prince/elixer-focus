<?php

namespace App\Services\DatabaseBackup;

class R2Endpoint
{
    public static function validate(mixed $endpoint): string
    {
        if (! is_string($endpoint) || filter_var($endpoint, FILTER_VALIDATE_URL) === false) {
            throw new BackupFailure('configuration', false);
        }

        $parts = parse_url($endpoint);

        if (
            ! is_array($parts)
            || strtolower($parts['scheme'] ?? '') !== 'https'
            || ! is_string($parts['host'] ?? null)
            || $parts['host'] === ''
        ) {
            throw new BackupFailure('configuration', false);
        }

        return $endpoint;
    }
}
