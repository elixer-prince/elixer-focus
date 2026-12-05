<?php

namespace App\Services\DatabaseBackup;

use Aws\Exception\AwsException;
use Aws\S3\MultipartUploader;
use Aws\S3\S3Client;
use Aws\S3\S3ClientInterface;
use Throwable;

class R2ObjectClient
{
    private ?S3ClientInterface $client = null;

    public function putStream(string $key, $stream): void
    {
        $size = fstat($stream)['size'] ?? null;

        try {
            if (is_int($size) && $size >= 5 * 1024 * 1024 * 1024) {
                (new MultipartUploader($this->client(), $stream, [
                    'bucket' => $this->bucket(),
                    'key' => $key,
                ]))->upload();

                return;
            }

            $this->client()->putObject(self::putObjectArguments(
                $this->bucket(),
                $key,
                $stream,
            ));
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('storage', true);
        }
    }

    public function putString(string $key, string $contents): void
    {
        try {
            $this->client()->putObject(self::putObjectArguments(
                $this->bucket(),
                $key,
                $contents,
            ));
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('storage', true);
        }
    }

    public function headObject(string $key): ?array
    {
        try {
            $result = $this->client()->headObject([
                'Bucket' => $this->bucket(),
                'Key' => $key,
            ]);
            $sizeBytes = $result['ContentLength'] ?? null;
            $etag = $result['ETag'] ?? null;

            if (! is_int($sizeBytes) || ! is_string($etag) || $etag === '') {
                throw new BackupFailure('storage', true);
            }

            return ['size_bytes' => $sizeBytes, 'etag' => trim($etag, '"')];
        } catch (AwsException $exception) {
            if ($exception->getStatusCode() === 404) {
                return null;
            }

            throw new BackupFailure('storage', true);
        } catch (BackupFailure $failure) {
            throw $failure;
        } catch (Throwable) {
            throw new BackupFailure('storage', true);
        }
    }

    public static function putObjectArguments(string $bucket, string $key, mixed $body): array
    {
        return [
            'Bucket' => $bucket,
            'Key' => $key,
            'Body' => $body,
        ];
    }

    private function client(): S3ClientInterface
    {
        if ($this->client !== null) {
            return $this->client;
        }

        $config = config('filesystems.disks.backup_r2');

        if (
            ! is_array($config)
            || ! is_string($config['key'] ?? null)
            || $config['key'] === ''
            || ! is_string($config['secret'] ?? null)
            || $config['secret'] === ''
            || ! is_string($config['endpoint'] ?? null)
            || $config['endpoint'] === ''
            || ! is_string($config['region'] ?? null)
            || $config['region'] === ''
        ) {
            throw new BackupFailure('configuration', false);
        }

        $endpoint = R2Endpoint::validate($config['endpoint']);

        try {
            $this->client = new S3Client([
                'version' => 'latest',
                'region' => $config['region'],
                'endpoint' => $endpoint,
                'use_path_style_endpoint' => $config['use_path_style_endpoint'] ?? false,
                'credentials' => [
                    'key' => $config['key'],
                    'secret' => $config['secret'],
                ],
                'http' => $config['http'] ?? [],
            ]);
        } catch (Throwable) {
            throw new BackupFailure('configuration', false);
        }

        return $this->client;
    }

    private function bucket(): string
    {
        $bucket = config('filesystems.disks.backup_r2.bucket');

        if (! is_string($bucket) || $bucket === '') {
            throw new BackupFailure('configuration', false);
        }

        return $bucket;
    }
}
