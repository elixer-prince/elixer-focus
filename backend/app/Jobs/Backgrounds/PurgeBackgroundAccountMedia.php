<?php

namespace App\Jobs\Backgrounds;

use App\Services\Backgrounds\BackgroundAssetService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class PurgeBackgroundAccountMedia implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    public int $tries = 6;

    public int $timeout = 15;

    public array $backoff = [60, 300, 900, 3600, 10800];

    public function __construct(public readonly int $userId) {}

    public function handle(BackgroundAssetService $assets): void
    {
        $assets->purgeAccountMedia($this->userId);
    }
}
