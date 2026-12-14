<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Services\Backgrounds\BackgroundAssetException;
use App\Services\Backgrounds\BackgroundAssetService;
use App\Services\Backgrounds\BackgroundStorageException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class BackgroundAssetController extends Controller
{
    use ApiResponse;

    public function uploadUrl(Request $request, BackgroundAssetService $assets): JsonResponse
    {
        $data = $request->validate([
            'assetId' => ['required', 'uuid'],
            'contentType' => ['required', 'string', 'max:100'],
            'sizeBytes' => ['required', 'integer', 'min:1', 'max:52428800'],
        ]);

        return $this->runStorageOperation('upload_url', $request, $data['assetId'], function () use ($request, $assets, $data): array {
            return $assets->issueUploadUrl(
                (int) $request->user()->getKey(),
                $data['assetId'],
                $data['contentType'],
                (int) $data['sizeBytes'],
            );
        });
    }

    public function complete(Request $request, string $id, BackgroundAssetService $assets): JsonResponse
    {
        $data = $request->validate([
            'uploadAttemptId' => ['required', 'uuid'],
            'title' => ['required', 'string', 'min:1', 'max:100'],
            'createdAt' => ['required', 'date'],
            'updatedAt' => ['required', 'date'],
        ]);

        return $this->runStorageOperation('complete_upload', $request, $id, function () use ($request, $assets, $id, $data): array {
            return $assets->completeUpload(
                (int) $request->user()->getKey(),
                $id,
                $data['uploadAttemptId'],
                $data['title'],
                $data['createdAt'],
                $data['updatedAt'],
            );
        });
    }

    public function readUrl(Request $request, string $id, BackgroundAssetService $assets): JsonResponse
    {
        return $this->runStorageOperation('read_url', $request, $id, function () use ($request, $assets, $id): array {
            return $assets->readUrl((int) $request->user()->getKey(), $id);
        });
    }

    public function destroy(Request $request, string $id, BackgroundAssetService $assets): JsonResponse
    {
        $data = $request->validate([
            'updatedAt' => ['required', 'date'],
            'deletedAt' => ['required', 'date'],
        ]);

        return $this->runStorageOperation('delete_asset', $request, $id, function () use ($request, $assets, $id, $data): array {
            return $assets->delete(
                (int) $request->user()->getKey(),
                $id,
                $data['updatedAt'],
                $data['deletedAt'],
            );
        });
    }

    private function runStorageOperation(string $operation, Request $request, string $assetId, callable $callback): JsonResponse
    {
        try {
            return $this->success($callback(), 'Background request completed.');
        } catch (BackgroundAssetException $exception) {
            return $this->error($exception->getMessage(), null, $exception->status);
        } catch (BackgroundStorageException) {
            Log::warning('Background API operation failed.', [
                'operation' => $operation,
                'user_id' => $request->user()?->getKey(),
                'asset_id' => $assetId,
            ]);

            return $this->error('Background storage is temporarily unavailable.', null, 503);
        }
    }
}
