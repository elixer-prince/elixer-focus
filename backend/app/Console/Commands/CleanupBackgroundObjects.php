<?php

namespace App\Console\Commands;

use App\Services\Backgrounds\BackgroundAssetService;
use Illuminate\Console\Command;

class CleanupBackgroundObjects extends Command
{
    protected $signature = 'backgrounds:cleanup';

    protected $description = 'Remove expired background uploads and unreferenced media objects';

    public function handle(BackgroundAssetService $assets): int
    {
        $deleted = $assets->sweepUnreferencedObjects();

        $this->info(sprintf(
            'Removed %d expired uploads and %d unreferenced backgrounds.',
            $deleted['pending'],
            $deleted['unreferenced'],
        ));

        return self::SUCCESS;
    }
}
