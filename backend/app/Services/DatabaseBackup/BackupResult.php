<?php

namespace App\Services\DatabaseBackup;

class BackupResult
{
    public function __construct(
        public readonly string $backupId,
        public readonly int $sizeBytes,
    ) {}
}
