<?php

namespace App\Services;

use RuntimeException;

class AccountDeletionStorageException extends RuntimeException
{
    public function __construct(public readonly string $operation)
    {
        parent::__construct('Account deletion storage operation failed.');
    }
}
