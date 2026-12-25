<?php

namespace Tests\Feature;

use Tests\TestCase;

class DatabaseConfigurationTest extends TestCase
{
    public function test_sqlite_remains_the_default_for_local_development_and_tests(): void
    {
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame('sqlite', config('database.connections.sqlite.driver'));
    }

    public function test_runtime_and_migration_postgresql_connections_require_tls(): void
    {
        $this->assertSame('pgsql', config('database.connections.pgsql.driver'));
        $this->assertSame('pgsql', config('database.connections.pgsql_migrations.driver'));
        $this->assertSame('pgsql', config('database.connections.pgsql_backup.driver'));
        $this->assertSame('require', config('database.connections.pgsql.sslmode'));
        $this->assertSame('require', config('database.connections.pgsql_migrations.sslmode'));
        $this->assertSame('require', config('database.connections.pgsql_backup.sslmode'));
    }

    public function test_mysql_ssl_ca_configuration_does_not_emit_deprecations(): void
    {
        $deprecations = [];

        set_error_handler(static function (int $severity, string $message) use (&$deprecations): bool {
            if ($severity === E_DEPRECATED && str_contains($message, 'PDO::MYSQL_ATTR_SSL_CA')) {
                $deprecations[] = $message;

                return true;
            }

            return false;
        });

        try {
            require config_path('database.php');
        } finally {
            restore_error_handler();
        }

        $this->assertSame([], $deprecations);
    }
}
