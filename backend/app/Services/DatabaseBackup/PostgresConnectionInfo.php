<?php

namespace App\Services\DatabaseBackup;

use InvalidArgumentException;
use RuntimeException;

class PostgresConnectionInfo
{
    public function __construct(
        private readonly string $host,
        private readonly int $port,
        private readonly string $database,
        private readonly string $username,
        private readonly string $password,
    ) {}

    public static function fromUrl(?string $url): self
    {
        if (! is_string($url) || $url === '') {
            throw new InvalidArgumentException('A direct PostgreSQL connection URL is required.');
        }

        $parts = parse_url($url);

        if (
            ! is_array($parts)
            || ! in_array($parts['scheme'] ?? null, ['postgres', 'postgresql'], true)
            || empty($parts['host'])
            || empty($parts['user'])
            || ! array_key_exists('pass', $parts)
            || empty($parts['path'])
        ) {
            throw new InvalidArgumentException('The direct PostgreSQL connection URL is invalid.');
        }

        foreach ([$parts['host'], $parts['user'], $parts['pass'], $parts['path']] as $value) {
            if (preg_match('/[\x00-\x1F\x7F]/', (string) $value) === 1) {
                throw new InvalidArgumentException('The direct PostgreSQL connection URL is invalid.');
            }
        }

        if (str_contains(strtolower($parts['host']), '-pooler')) {
            throw new InvalidArgumentException('The backup connection must be direct, not pooled.');
        }

        parse_str($parts['query'] ?? '', $query);

        if (($query['sslmode'] ?? null) !== 'require') {
            throw new InvalidArgumentException('The backup connection URL must require TLS.');
        }

        $database = rawurldecode(ltrim($parts['path'], '/'));
        $username = rawurldecode($parts['user']);
        $password = rawurldecode($parts['pass']);
        $port = $parts['port'] ?? 5432;

        if ($database === '' || $username === '' || $password === '' || $port < 1 || $port > 65535) {
            throw new InvalidArgumentException('The direct PostgreSQL connection URL is invalid.');
        }

        return new self($parts['host'], $port, $database, $username, $password);
    }

    public function connectionString(string $applicationName = 'focus_backup'): string
    {
        return implode(' ', [
            'host='.$this->quote($this->host),
            'port='.$this->quote((string) $this->port),
            'dbname='.$this->quote($this->database),
            'user='.$this->quote($this->username),
            'sslmode=require',
            'application_name='.$applicationName,
        ]);
    }

    public function matchesDatabaseUrl(?string $url): bool
    {
        if (! is_string($url) || $url === '') {
            return false;
        }

        $parts = parse_url($url);

        if (! is_array($parts) || empty($parts['host']) || empty($parts['path'])) {
            return false;
        }

        $sourceHost = strtolower(str_replace('-pooler', '', $parts['host']));
        $targetHost = strtolower(str_replace('-pooler', '', $this->host));
        $sourceDatabase = rawurldecode(ltrim($parts['path'], '/'));
        $sourcePort = $parts['port'] ?? 5432;

        return $sourceHost === $targetHost
            && $sourcePort === $this->port
            && $sourceDatabase === $this->database;
    }

    public function hasUsername(string $username): bool
    {
        return $this->username === $username;
    }

    public function matchesLoginUrl(?string $url): bool
    {
        if (! is_string($url) || $url === '') {
            return false;
        }

        $parts = parse_url($url);

        if (! is_array($parts) || empty($parts['host']) || empty($parts['user'])) {
            return false;
        }

        return strtolower(str_replace('-pooler', '', $parts['host'])) === strtolower(str_replace('-pooler', '', $this->host))
            && rawurldecode($parts['user']) === $this->username;
    }

    public function createPasswordFile(): string
    {
        $path = tempnam(sys_get_temp_dir(), 'focus-pgpass-');

        if ($path === false) {
            throw new RuntimeException('Unable to create PostgreSQL password file.');
        }

        $line = implode(':', [
            $this->escapePasswordField($this->host),
            (string) $this->port,
            $this->escapePasswordField($this->database),
            $this->escapePasswordField($this->username),
            $this->escapePasswordField($this->password),
        ]).PHP_EOL;

        if (file_put_contents($path, $line, LOCK_EX) !== strlen($line) || ! chmod($path, 0600)) {
            unlink($path);

            throw new RuntimeException('Unable to secure PostgreSQL password file.');
        }

        return $path;
    }

    private function quote(string $value): string
    {
        return "'".str_replace(['\\', "'"], ['\\\\', "\\'"], $value)."'";
    }

    private function escapePasswordField(string $value): string
    {
        return str_replace(['\\', ':'], ['\\\\', '\\:'], $value);
    }
}
