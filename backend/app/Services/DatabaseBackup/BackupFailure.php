<?php

namespace App\Services\DatabaseBackup;

use RuntimeException;

class BackupFailure extends RuntimeException
{
    public function __construct(
        public readonly string $category,
        public readonly bool $retryable,
    ) {
        parent::__construct('Database backup failed.');
    }
}
