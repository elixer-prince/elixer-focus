<?php

return [
    'disk' => 'backup_r2',
    'restore_disk' => 'backup_r2_restore',
    'prefix' => env('BACKUP_R2_PREFIX', 'focus-backups'),
    'encryption_key' => env('BACKUP_ENCRYPTION_KEY'),
    'encryption_key_id' => env('BACKUP_ENCRYPTION_KEY_ID'),
    'restore_url' => env('DB_RESTORE_URL'),
    'pg_dump_binary' => env('BACKUP_PG_DUMP_BINARY', 'pg_dump'),
    'pg_restore_binary' => env('BACKUP_PG_RESTORE_BINARY', 'pg_restore'),
    'deadline_seconds' => 90,
    'restore_deadline_seconds' => 14400,
    'lock_seconds' => 110,
    'retention_days' => 7,
    'orphan_grace_hours' => 24,
    'retry_delays' => [1, 5],
];
