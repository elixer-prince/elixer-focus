<?php

namespace Tests\Feature;

use App\Services\DatabaseBackup\PostgresConnectionInfo;
use InvalidArgumentException;
use Tests\TestCase;

class PostgresConnectionInfoTest extends TestCase
{
    public function test_connection_string_excludes_the_password_and_requires_tls(): void
    {
        $connection = PostgresConnectionInfo::fromUrl(
            'postgresql://focus_backup:encoded%40secret@db.example:5432/focus?sslmode=require',
        );

        $this->assertStringContainsString('sslmode=require', $connection->connectionString());
        $this->assertStringContainsString("user='focus_backup'", $connection->connectionString());
        $this->assertStringNotContainsString('encoded%40secret', $connection->connectionString());
        $this->assertStringNotContainsString('encoded@secret', $connection->connectionString());
    }

    public function test_rejects_missing_tls_or_a_pooled_database_url(): void
    {
        foreach ([
            'postgresql://focus_backup:secret@db.example/focus',
            'postgresql://focus_backup:secret@db-pooler.example/focus?sslmode=require',
        ] as $url) {
            try {
                PostgresConnectionInfo::fromUrl($url);
                $this->fail('Unsafe PostgreSQL connection URL was accepted.');
            } catch (InvalidArgumentException) {
                $this->assertTrue(true);
            }
        }
    }

    public function test_detects_the_source_database_even_when_runtime_uses_a_pooler(): void
    {
        $target = PostgresConnectionInfo::fromUrl(
            'postgresql://restore:secret@ep-example.us-east-1.aws.neon.tech/focus?sslmode=require',
        );

        $this->assertTrue($target->matchesDatabaseUrl(
            'postgresql://runtime:secret@ep-example-pooler.us-east-1.aws.neon.tech/focus?sslmode=require',
        ));
        $this->assertFalse($target->matchesDatabaseUrl(
            'postgresql://runtime:secret@ep-example-pooler.us-east-1.aws.neon.tech/restore_target?sslmode=require',
        ));
    }

    public function test_identifies_the_dedicated_backup_login_and_reused_source_credentials(): void
    {
        $backup = PostgresConnectionInfo::fromUrl(
            'postgresql://focus_backup:backup-secret@ep-example.us-east-1.aws.neon.tech/focus?sslmode=require',
        );

        $this->assertTrue($backup->hasUsername('focus_backup'));
        $this->assertFalse($backup->hasUsername('migration'));
        $this->assertTrue($backup->matchesLoginUrl(
            'postgresql://focus_backup:other-secret@ep-example-pooler.us-east-1.aws.neon.tech/focus?sslmode=require',
        ));
        $this->assertFalse($backup->matchesLoginUrl(
            'postgresql://runtime:other-secret@ep-example-pooler.us-east-1.aws.neon.tech/focus?sslmode=require',
        ));
    }

    public function test_password_file_permissions_are_restricted(): void
    {
        $connection = PostgresConnectionInfo::fromUrl(
            'postgresql://focus_backup:secret@db.example/focus?sslmode=require',
        );
        $path = $connection->createPasswordFile();

        try {
            $this->assertSame(0600, fileperms($path) & 0777);
            $this->assertStringContainsString('secret', file_get_contents($path));
        } finally {
            unlink($path);
        }
    }
}
