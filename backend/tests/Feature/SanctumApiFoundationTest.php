<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;
use Tests\TestCase;

class SanctumApiFoundationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Route::middleware(['api', 'auth:sanctum'])->get('/api/test/protected', function (Request $request) {
            return response()->json(['id' => $request->user()->id]);
        });
    }

    public function test_sanctum_bearer_auth_rejects_missing_and_invalid_tokens(): void
    {
        $this->getJson('/api/test/protected')->assertUnauthorized();
        $this->withToken('invalid')->getJson('/api/test/protected')->assertUnauthorized();
    }

    public function test_sanctum_bearer_token_authenticates_the_protected_test_route(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('foundation-test')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/test/protected')
            ->assertOk()
            ->assertJson(['id' => $user->id]);
    }

    public function test_sanctum_token_migration_runs_only_in_the_in_memory_test_database(): void
    {
        $this->assertSame(':memory:', DB::connection()->getDatabaseName());
        $this->assertTrue(Schema::hasTable('personal_access_tokens'));
    }

    public function test_api_middleware_enables_stateful_cookie_authentication(): void
    {
        $route = Route::getRoutes()->match(Request::create('/api/test/protected'));
        $middleware = app('router')->gatherRouteMiddleware($route);

        $this->assertContains(EnsureFrontendRequestsAreStateful::class, $middleware);
        $this->assertContains('localhost:5173', config('sanctum.stateful'));
    }

    public function test_sanctum_csrf_cookie_endpoint_issues_an_xsrf_cookie(): void
    {
        $response = $this->get('/sanctum/csrf-cookie')->assertNoContent();
        $cookieNames = collect($response->baseResponse->headers->getCookies())
            ->map(fn ($cookie): string => $cookie->getName());

        $this->assertSame(ValidateCsrfToken::class, config('sanctum.middleware.validate_csrf_token'));
        $this->assertContains('XSRF-TOKEN', $cookieNames);
    }
}
