<?php

namespace App\Services;

use RuntimeException;

class AccountDeletionRetryException extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('Account deletion could not be completed.');
    }
}
