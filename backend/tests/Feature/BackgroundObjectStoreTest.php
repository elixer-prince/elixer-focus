<?php

namespace Tests\Feature;

use App\Services\Backgrounds\BackgroundObjectStore;
use App\Services\Backgrounds\BackgroundStorageException;
use Aws\Command;
use Aws\CommandInterface;
use Aws\Exception\AwsException;
use Aws\MockHandler;
use Aws\Result;
use Aws\S3\S3Client;
use Aws\S3\S3ClientInterface;
use GuzzleHttp\Psr7\Response;
use Illuminate\Support\Facades\Log;
use Mockery;
use Psr\Http\Message\RequestInterface;
use ReflectionProperty;
use Tests\TestCase;

class BackgroundObjectStoreTest extends TestCase
{
    public function test_copy_request_uses_r2_copy_source_format(): void
    {
        config(['filesystems.disks.background_r2.bucket' => 'background-bucket']);

        $client = Mockery::mock(S3ClientInterface::class);
        $client->shouldReceive('copyObject')
            ->once()
            ->with([
                'Bucket' => 'background-bucket',
                'Key' => 'assets/7/asset-id',
                'CopySource' => '/background-bucket/pending/7/asset-id/attempt-id',
                'MetadataDirective' => 'REPLACE',
                'ContentType' => 'image/png',
                'CacheControl' => 'private, no-store',
            ])
            ->andReturn(new Result([]));

        $objects = new BackgroundObjectStore;
        (new ReflectionProperty(BackgroundObjectStore::class, 'client'))->setValue($objects, $client);

        $objects->copyToFinal(7, 'asset-id', 'attempt-id', 'image/png');
    }

    public function test_copy_request_serializes_the_r2_copy_source_with_one_leading_slash(): void
    {
        $copySource = null;
        $handler = new MockHandler;
        $handler->append(static function (CommandInterface $command, RequestInterface $request) use (&$copySource): Result {
            $copySource = $request->getHeaderLine('x-amz-copy-source');

            return new Result([]);
        });
        $client = new S3Client([
            'version' => 'latest',
            'region' => 'auto',
            'endpoint' => 'https://account-id.r2.cloudflarestorage.com',
            'use_path_style_endpoint' => false,
            'credentials' => ['key' => 'test-key', 'secret' => 'test-secret'],
            'handler' => $handler,
        ]);
        config(['filesystems.disks.background_r2.bucket' => 'background-bucket']);

        $objects = new BackgroundObjectStore;
        (new ReflectionProperty(BackgroundObjectStore::class, 'client'))->setValue($objects, $client);
        $objects->copyToFinal(7, 'asset-id', 'attempt-id', 'image/png');

        $this->assertSame(
            '/background-bucket/pending/7/asset-id/attempt-id',
            $copySource,
        );
    }

    public function test_copy_failure_logs_provider_error_details_without_the_exception_message(): void
    {
        config(['filesystems.disks.background_r2.bucket' => 'background-bucket']);

        $exception = new AwsException('sensitive exception details', new Command('CopyObject', []), [
            'code' => 'AccessDenied',
            'type' => 'client',
            'request_id' => 'r2-request-id',
            'response' => new Response(403),
        ]);
        $client = Mockery::mock(S3ClientInterface::class);
        $client->shouldReceive('copyObject')->once()->andThrow($exception);

        $objects = new BackgroundObjectStore;
        (new ReflectionProperty(BackgroundObjectStore::class, 'client'))->setValue($objects, $client);

        Log::shouldReceive('warning')
            ->once()
            ->withArgs(static fn (string $message, array $context): bool => $message === 'Background storage operation failed.'
                && $context === [
                    'operation' => 'promote_upload',
                    'user_id' => 7,
                    'asset_id' => 'asset-id',
                    'upload_attempt_id' => 'attempt-id',
                    'copy_source' => '/background-bucket/pending/7/asset-id/attempt-id',
                    'exception_class' => AwsException::class,
                    'aws_error_code' => 'AccessDenied',
                    'aws_error_type' => 'client',
                    'aws_status_code' => 403,
                    'aws_request_id' => 'r2-request-id',
                ]);

        $this->expectException(BackgroundStorageException::class);

        $objects->copyToFinal(7, 'asset-id', 'attempt-id', 'image/png');
    }
}
