<?php

namespace Tests\Feature;

use Illuminate\Foundation\Application;
use Tests\TestCase;

class ApiFoundationTest extends TestCase
{
    public function test_composer_and_runtime_target_php_eight_three_and_laravel_thirteen(): void
    {
        $composer = json_decode(file_get_contents(base_path('composer.json')), true, 512, JSON_THROW_ON_ERROR);

        $this->assertSame('^8.3', $composer['require']['php']);
        $this->assertSame('^13.0', $composer['require']['laravel/framework']);
        $this->assertSame('8.3.0', $composer['config']['platform']['php']);
        $this->assertStringStartsWith('13.', Application::VERSION);
        $this->assertTrue(version_compare(PHP_VERSION, '8.3.0', '>='));
    }

    public function test_health_endpoint_returns_the_approved_envelope_without_a_database(): void
    {
        config(['database.default' => 'unavailable']);

        $this->getJson('/api/health')
            ->assertOk()
            ->assertExactJson([
                'success' => true,
                'message' => 'API is running',
                'data' => ['status' => 'ok'],
            ]);
    }

    public function test_health_endpoint_accepts_post_without_a_database(): void
    {
        config(['database.default' => 'unavailable']);

        $this->postJson('/api/health')
            ->assertOk()
            ->assertExactJson([
                'success' => true,
                'message' => 'API is running',
                'data' => ['status' => 'ok'],
            ]);
    }

    public function test_ac_3_cors_configuration_uses_exact_origins_methods_and_headers_without_credentials(): void
    {
        $this->assertSame(
            ['http://localhost:5173', 'https://alpha.example', 'app://elixer-focus'],
            config('cors.allowed_origins'),
        );
        $this->assertSame(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], config('cors.allowed_methods'));
        $this->assertSame(['Accept', 'Authorization', 'Content-Type', 'X-Requested-With'], config('cors.allowed_headers'));
        $this->assertSame([], config('cors.allowed_origins_patterns'));
        $this->assertFalse(config('cors.supports_credentials'));
    }

    public function test_ac_3_cors_preflight_allows_each_configured_origin(): void
    {
        foreach (config('cors.allowed_origins') as $origin) {
            $response = $this->withHeaders([
                'Origin' => $origin,
                'Access-Control-Request-Method' => 'POST',
                'Access-Control-Request-Headers' => 'Authorization,Content-Type',
            ])->options('/api/health');

            $this->assertSame(204, $response->getStatusCode());
            $response->assertHeader('Access-Control-Allow-Origin', $origin);
            $this->assertStringContainsString('POST', $response->headers->get('Access-Control-Allow-Methods'));
            $this->assertStringContainsString(
                'authorization',
                strtolower($response->headers->get('Access-Control-Allow-Headers')),
            );
            $this->assertFalse($response->headers->has('Access-Control-Allow-Credentials'));
        }
    }

    public function test_ac_3_cors_preflight_does_not_allow_an_unlisted_origin(): void
    {
        foreach (['https://unlisted.example', 'app://other-focus-app'] as $origin) {
            $response = $this->withHeaders([
                'Origin' => $origin,
                'Access-Control-Request-Method' => 'POST',
                'Access-Control-Request-Headers' => 'Authorization,Content-Type',
            ])->options('/api/health');

            $this->assertNull($response->headers->get('Access-Control-Allow-Origin'));
        }
    }
}
