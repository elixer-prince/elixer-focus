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
}
