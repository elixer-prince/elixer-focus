<?php

namespace App\Services\Backgrounds;

use RuntimeException;

class BackgroundAssetException extends RuntimeException
{
    public function __construct(
        public readonly int $status,
        string $message,
    ) {
        parent::__construct($message);
    }
}
