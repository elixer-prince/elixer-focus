<?php

namespace App\Jobs\AccountDeletion;

use App\Services\AccountDeletionFinalizer;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class FinalizeAccountDeletion implements ShouldBeUnique, ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    public int $tries = 6;

    public int $timeout = 120;

    public int $uniqueFor = 86_400;

    public array $backoff = [60, 300, 900, 3600, 10800];

    public function __construct(
        public readonly int $userId,
        public readonly string $requestUuid,
    ) {}

    public function uniqueId(): string
    {
        return $this->userId.':'.$this->requestUuid;
    }

    public function handle(AccountDeletionFinalizer $finalizer): void
    {
        $finalizer->finalize($this->userId, $this->requestUuid);
    }
}
