<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use JsonException;
use Throwable;

class AccountDeletionIntentStore
{
    private const PREFIX = 'account-deletions';

    public function key(int $userId): string
    {
        return self::PREFIX.'/'.$userId.'.json';
    }

    public function find(int $userId): ?array
    {
        $key = $this->key($userId);

        try {
            $disk = Storage::disk('background_r2');

            if (! $disk->exists($key)) {
                return null;
            }

            $contents = $disk->get($key);
            $intent = is_string($contents) ? json_decode($contents, true, 512, JSON_THROW_ON_ERROR) : null;
        } catch (JsonException) {
            throw new AccountDeletionStorageException('read');
        } catch (Throwable) {
            throw new AccountDeletionStorageException('read');
        }

        if (! is_array($intent) || ! $this->isValid($intent, $userId)) {
            throw new AccountDeletionStorageException('read');
        }

        return $intent;
    }

    public function all(): array
    {
        try {
            $files = Storage::disk('background_r2')->allFiles(self::PREFIX);
        } catch (Throwable) {
            throw new AccountDeletionStorageException('list');
        }

        $intents = [];

        foreach ($files as $file) {
            if (! is_string($file) || preg_match('#^account-deletions/([1-9][0-9]*)\.json$#D', $file, $matches) !== 1) {
                throw new AccountDeletionStorageException('list');
            }

            $userId = filter_var($matches[1], FILTER_VALIDATE_INT);
            if (! is_int($userId) || $userId < 1) {
                throw new AccountDeletionStorageException('list');
            }

            $intent = $this->find($userId);
            if ($intent === null) {
                throw new AccountDeletionStorageException('read');
            }

            $intents[] = $intent;
        }

        return $intents;
    }

    public function write(array $intent): void
    {
        $userId = $intent['userId'] ?? null;
        if (! is_int($userId) || ! $this->isValid($intent, $userId)) {
            throw new AccountDeletionStorageException('write');
        }

        try {
            $disk = Storage::disk('background_r2');
            $key = $this->key($userId);
            $contents = json_encode($intent, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
            $written = $disk->put($key, $contents, ['visibility' => 'private']);

            if ($written !== true || ! $disk->exists($key) || $disk->get($key) !== $contents) {
                throw new AccountDeletionStorageException('write');
            }
        } catch (AccountDeletionStorageException $exception) {
            throw $exception;
        } catch (Throwable) {
            throw new AccountDeletionStorageException('write');
        }
    }

    public function completed(array $intent, CarbonImmutable $completedAt): array
    {
        $existing = $this->find($intent['userId']);

        if ($existing === null || ! hash_equals($existing['requestUuid'], $intent['requestUuid'])) {
            throw new AccountDeletionStorageException('write');
        }

        $existing['completedAt'] ??= $completedAt->utc()->toIso8601String();
        $this->write($existing);

        return $existing;
    }

    public function delete(int $userId): void
    {
        try {
            $disk = Storage::disk('background_r2');
            $key = $this->key($userId);

            if ($disk->exists($key) && ($disk->delete($key) !== true || $disk->exists($key))) {
                throw new AccountDeletionStorageException('delete');
            }
        } catch (AccountDeletionStorageException $exception) {
            throw $exception;
        } catch (Throwable) {
            throw new AccountDeletionStorageException('delete');
        }
    }

    private function isValid(array $intent, int $userId): bool
    {
        $keys = array_keys($intent);
        sort($keys);

        if (
            $keys !== ['completedAt', 'requestUuid', 'requestedAt', 'userId']
            || $intent['userId'] !== $userId
            || ! is_string($intent['requestUuid'])
            || ! Str::isUuid($intent['requestUuid'])
            || ! is_string($intent['requestedAt'])
            || ! $this->isUtcTimestamp($intent['requestedAt'])
            || ($intent['completedAt'] !== null
                && (! is_string($intent['completedAt']) || ! $this->isUtcTimestamp($intent['completedAt'])))
        ) {
            return false;
        }

        return true;
    }

    private function isUtcTimestamp(string $timestamp): bool
    {
        if (preg_match('/(?:Z|\+00:00)$/', $timestamp) !== 1) {
            return false;
        }

        try {
            return CarbonImmutable::parse($timestamp)->utcOffset() === 0;
        } catch (Throwable) {
            return false;
        }
    }
}
