<?php

namespace App\Services\Backgrounds;

use Aws\Exception\AwsException;
use Aws\S3\S3Client;
use Aws\S3\S3ClientInterface;
use Carbon\CarbonImmutable;
use finfo;
use Throwable;

class BackgroundObjectStore
{
    private ?S3ClientInterface $client = null;

    public function uploadUrl(int $userId, string $assetId, string $attemptId, string $contentType): array
    {
        $expiresAt = CarbonImmutable::now('UTC')->addMinutes(10);

        try {
            $command = $this->client()->getCommand('PutObject', [
                'Bucket' => $this->bucket(),
                'Key' => $this->pendingKey($userId, $assetId, $attemptId),
                'ContentType' => $contentType,
            ]);

            $request = $this->client()->createPresignedRequest($command, $expiresAt);

            return [
                'uploadUrl' => (string) $request->getUri(),
                'expiresAt' => $expiresAt->format('Y-m-d\TH:i:s.v\Z'),
            ];
        } catch (Throwable) {
            $this->logFailure('upload_url', $userId, $assetId);
            throw new BackgroundStorageException('Background storage is temporarily unavailable.');
        }
    }

    public function readUrl(int $userId, string $assetId): array
    {
        $expiresAt = CarbonImmutable::now('UTC')->addHour();

        try {
            $command = $this->client()->getCommand('GetObject', [
                'Bucket' => $this->bucket(),
                'Key' => $this->finalKey($userId, $assetId),
                'ResponseCacheControl' => 'private, no-store',
            ]);

            $request = $this->client()->createPresignedRequest($command, $expiresAt);

            return [
                'url' => (string) $request->getUri(),
                'expiresAt' => $expiresAt->format('Y-m-d\TH:i:s.v\Z'),
            ];
        } catch (Throwable) {
            $this->logFailure('read_url', $userId, $assetId);
            throw new BackgroundStorageException('Background storage is temporarily unavailable.');
        }
    }

    public function inspectPendingObject(int $userId, string $assetId, string $attemptId): ?array
    {
        $key = $this->pendingKey($userId, $assetId, $attemptId);
        $temporaryPath = null;

        try {
            $head = $this->client()->headObject([
                'Bucket' => $this->bucket(),
                'Key' => $key,
            ]);
            $declaredBytes = (int) ($head['ContentLength'] ?? 0);

            if ($declaredBytes < 1 || $declaredBytes > 52_428_800) {
                return ['sizeBytes' => $declaredBytes, 'tooLarge' => $declaredBytes > 52_428_800];
            }

            $temporaryPath = tempnam(sys_get_temp_dir(), 'background-');
            if ($temporaryPath === false) {
                throw new BackgroundStorageException('Unable to verify the uploaded file.');
            }

            $object = $this->client()->getObject([
                'Bucket' => $this->bucket(),
                'Key' => $key,
            ]);
            $stream = fopen($temporaryPath, 'wb');
            if ($stream === false) {
                throw new BackgroundStorageException('Unable to verify the uploaded file.');
            }

            try {
                $body = $object['Body'];
                while (! $body->eof()) {
                    $chunk = $body->read(1024 * 1024);
                    if ($chunk === '') {
                        break;
                    }
                    fwrite($stream, $chunk);
                }
            } finally {
                fclose($stream);
            }

            $actualBytes = filesize($temporaryPath);
            $actualType = (new finfo(FILEINFO_MIME_TYPE))->file($temporaryPath);
            $image = str_starts_with((string) $actualType, 'image/')
                ? @getimagesize($temporaryPath)
                : false;

            return [
                'sizeBytes' => $actualBytes === false ? 0 : $actualBytes,
                'contentType' => is_string($actualType) ? $actualType : null,
                'width' => is_array($image) ? (int) $image[0] : null,
                'height' => is_array($image) ? (int) $image[1] : null,
                'matchesStoredLength' => $actualBytes === $declaredBytes,
            ];
        } catch (AwsException $exception) {
            if ($this->isMissingObject($exception)) {
                return null;
            }

            $this->logFailure('verify_upload', $userId, $assetId);
            throw new BackgroundStorageException('Background storage is temporarily unavailable.');
        } catch (BackgroundStorageException $exception) {
            throw $exception;
        } catch (Throwable) {
            $this->logFailure('verify_upload', $userId, $assetId);
            throw new BackgroundStorageException('Background storage is temporarily unavailable.');
        } finally {
            if (is_string($temporaryPath) && is_file($temporaryPath)) {
                unlink($temporaryPath);
            }
        }
    }

    public function copyToFinal(int $userId, string $assetId, string $attemptId, string $contentType): void
    {
        $copySource = null;

        try {
            $copySource = '/'.$this->bucket().'/'.$this->pendingKey($userId, $assetId, $attemptId);
            $this->client()->copyObject([
                'Bucket' => $this->bucket(),
                'Key' => $this->finalKey($userId, $assetId),
                'CopySource' => $copySource,
                'MetadataDirective' => 'REPLACE',
                'ContentType' => $contentType,
                'CacheControl' => 'private, no-store',
            ]);
        } catch (Throwable $exception) {
            $this->logFailure('promote_upload', $userId, $assetId, $exception, [
                'upload_attempt_id' => $attemptId,
                'copy_source' => $copySource,
            ]);
            throw new BackgroundStorageException('Background storage is temporarily unavailable.');
        }
    }

    public function deleteObject(int $userId, string $assetId): void
    {
        try {
            $this->client()->deleteObject([
                'Bucket' => $this->bucket(),
                'Key' => $this->finalKey($userId, $assetId),
            ]);
        } catch (AwsException $exception) {
            if ($this->isMissingObject($exception)) {
                return;
            }

            $this->logFailure('delete_object', $userId, $assetId);
            throw new BackgroundStorageException('Background storage is temporarily unavailable.');
        } catch (Throwable) {
            $this->logFailure('delete_object', $userId, $assetId);
            throw new BackgroundStorageException('Background storage is temporarily unavailable.');
        }
    }

    public function deletePendingObject(int $userId, string $assetId, string $attemptId): void
    {
        $this->deleteKeys([$this->pendingKey($userId, $assetId, $attemptId)]);
    }

    public function objects(string $prefix): iterable
    {
        $token = null;

        do {
            try {
                $arguments = [
                    'Bucket' => $this->bucket(),
                    'Prefix' => $prefix,
                    'MaxKeys' => 1000,
                ];
                if ($token !== null) {
                    $arguments['ContinuationToken'] = $token;
                }

                $result = $this->client()->listObjectsV2($arguments);
            } catch (Throwable) {
                throw new BackgroundStorageException('Background storage is temporarily unavailable.');
            }

            foreach ($result['Contents'] ?? [] as $object) {
                if (! is_string($object['Key'] ?? null)) {
                    continue;
                }

                $lastModified = $object['LastModified'] ?? null;
                yield [
                    'key' => $object['Key'],
                    'lastModified' => $lastModified instanceof \DateTimeInterface
                        ? CarbonImmutable::instance($lastModified)
                        : null,
                ];
            }

            $token = ($result['IsTruncated'] ?? false) ? ($result['NextContinuationToken'] ?? null) : null;
        } while (is_string($token) && $token !== '');
    }

    public function page(string $prefix, ?string $startAfter, int $maxKeys): array
    {
        $arguments = [
            'Bucket' => $this->bucket(),
            'Prefix' => $prefix,
            'MaxKeys' => min(1000, max(1, $maxKeys)),
        ];
        if ($startAfter !== null) {
            $arguments['StartAfter'] = $startAfter;
        }

        try {
            $result = $this->client()->listObjectsV2($arguments);
        } catch (Throwable) {
            throw new BackgroundStorageException('Background storage is temporarily unavailable.');
        }

        $objects = [];
        foreach ($result['Contents'] ?? [] as $object) {
            if (! is_string($object['Key'] ?? null)) {
                continue;
            }

            $lastModified = $object['LastModified'] ?? null;
            $objects[] = [
                'key' => $object['Key'],
                'lastModified' => $lastModified instanceof \DateTimeInterface
                    ? CarbonImmutable::instance($lastModified)
                    : null,
            ];
        }

        return [
            'objects' => $objects,
            'hasMore' => (bool) ($result['IsTruncated'] ?? false),
        ];
    }

    public function deleteKeys(array $keys): void
    {
        foreach (array_chunk(array_values(array_unique($keys)), 1000) as $batch) {
            if ($batch === []) {
                continue;
            }

            try {
                $result = $this->client()->deleteObjects([
                    'Bucket' => $this->bucket(),
                    'Delete' => [
                        'Objects' => array_map(static fn (string $key): array => ['Key' => $key], $batch),
                        'Quiet' => true,
                    ],
                ]);
                if (! empty($result['Errors'])) {
                    throw new BackgroundStorageException('Background storage is temporarily unavailable.');
                }
            } catch (BackgroundStorageException $exception) {
                throw $exception;
            } catch (Throwable) {
                throw new BackgroundStorageException('Background storage is temporarily unavailable.');
            }
        }
    }

    public function pendingPrefix(int $userId): string
    {
        return 'pending/'.$userId.'/';
    }

    public function assetsPrefix(int $userId): string
    {
        return 'assets/'.$userId.'/';
    }

    public function finalKey(int $userId, string $assetId): string
    {
        return $this->assetsPrefix($userId).$assetId;
    }

    private function pendingKey(int $userId, string $assetId, string $attemptId): string
    {
        return $this->pendingPrefix($userId).$assetId.'/'.$attemptId;
    }

    private function client(): S3ClientInterface
    {
        if ($this->client !== null) {
            return $this->client;
        }

        $config = config('filesystems.disks.background_r2');
        if (
            ! is_array($config)
            || ! is_string($config['key'] ?? null) || $config['key'] === ''
            || ! is_string($config['secret'] ?? null) || $config['secret'] === ''
            || ! is_string($config['endpoint'] ?? null) || $config['endpoint'] === ''
            || ! is_string($config['region'] ?? null) || $config['region'] === ''
            || ! is_string($config['bucket'] ?? null) || $config['bucket'] === ''
        ) {
            throw new BackgroundStorageException('Background storage is not configured.');
        }

        $parts = parse_url($config['endpoint']);
        if (! is_array($parts) || strtolower($parts['scheme'] ?? '') !== 'https' || empty($parts['host'])) {
            throw new BackgroundStorageException('Background storage is not configured.');
        }

        try {
            $this->client = new S3Client([
                'version' => 'latest',
                'region' => $config['region'],
                'endpoint' => $config['endpoint'],
                'use_path_style_endpoint' => false,
                'credentials' => [
                    'key' => $config['key'],
                    'secret' => $config['secret'],
                ],
                'http' => $config['http'] ?? [],
            ]);
        } catch (Throwable) {
            throw new BackgroundStorageException('Background storage is not configured.');
        }

        return $this->client;
    }

    private function bucket(): string
    {
        $bucket = config('filesystems.disks.background_r2.bucket');
        if (! is_string($bucket) || $bucket === '') {
            throw new BackgroundStorageException('Background storage is not configured.');
        }

        return $bucket;
    }

    private function isMissingObject(AwsException $exception): bool
    {
        return $exception->getStatusCode() === 404
            || in_array($exception->getAwsErrorCode(), ['NoSuchKey', 'NotFound'], true);
    }

    private function logFailure(
        string $operation,
        int $userId,
        string $assetId,
        ?Throwable $exception = null,
        array $additionalContext = [],
    ): void {
        $context = array_merge([
            'operation' => $operation,
            'user_id' => $userId,
            'asset_id' => $assetId,
        ], $additionalContext);

        if ($exception !== null) {
            $context['exception_class'] = $exception::class;
        }

        if ($exception instanceof AwsException) {
            $context['aws_error_code'] = $exception->getAwsErrorCode();
            $context['aws_error_type'] = $exception->getAwsErrorType();
            $context['aws_status_code'] = $exception->getStatusCode();
            $context['aws_request_id'] = $exception->getAwsRequestId();
        }

        logger()->warning('Background storage operation failed.', $context);
    }
}
