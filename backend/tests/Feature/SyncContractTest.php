<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * AC-28: pins the sync wire contract. The fixture at
 * web/src/features/sync/__tests__/fixtures/sync-contract.json is generated
 * from the real client adapter extract() output by
 * web/src/features/sync/__tests__/sync-contract.test.ts (run with
 * UPDATE_SYNC_CONTRACT=1 to regenerate). This test pushes that payload
 * through POST /api/sync and asserts every sent field comes back
 * unchanged, so client and server shapes cannot drift silently.
 */
class SyncContractTest extends TestCase
{
    use RefreshDatabase;

    private const SINGLETON_FEATURES = [
        'activeTimer',
        'sleepScheduleSettings',
        'timerSettings',
        'profile',
        'themeSettings',
        'backgroundSettings',
    ];

    /**
     * @return array<string, mixed>
     */
    private function fixture(): array
    {
        $path = dirname(__DIR__, 3)
            .'/web/src/features/sync/__tests__/fixtures/sync-contract.json';

        $this->assertFileExists($path);

        return json_decode((string) file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
    }

    public function test_client_extract_output_round_trips_through_sync_api(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('web', ['data:read', 'data:write'])->plainTextToken;

        $payload = $this->fixture();
        $this->assertCount(20, $payload);

        $response = $this->withToken($token)->postJson('/api/sync', [
            'lastSyncVersion' => 0,
            ...$payload,
        ])->assertOk();

        $data = $response->json('data');
        $this->assertIsArray($data);
        $this->assertArrayHasKey('serverVersion', $data);
        $this->assertArrayHasKey('serverTime', $data);
        $this->assertStringEndsWith('Z', $data['serverTime']);

        foreach ($payload as $feature => $entities) {
            $this->assertArrayHasKey($feature, $data, "missing feature {$feature} in response");

            if (in_array($feature, self::SINGLETON_FEATURES, true)) {
                $sent = $entities[0];
                $received = $data[$feature];

                $this->assertIsArray($received, "singleton {$feature} should return an object");
                $this->assertEntityRoundTrips($feature, $sent, $received);

                continue;
            }

            $receivedById = [];
            foreach ($data[$feature] as $entity) {
                $this->assertArrayHasKey('id', $entity);
                $this->assertArrayHasKey('createdAt', $entity, "{$feature} entity missing createdAt");
                $this->assertArrayHasKey('updatedAt', $entity, "{$feature} entity missing updatedAt");
                $this->assertStringEndsWith('Z', $entity['createdAt']);
                $this->assertStringEndsWith('Z', $entity['updatedAt']);
                $receivedById[$entity['id']] = $entity;
            }

            foreach ($entities as $sent) {
                $id = $sent['id'];
                $this->assertArrayHasKey($id, $receivedById, "{$feature} entity {$id} missing from response");
                $this->assertEntityRoundTrips($feature, $sent, $receivedById[$id]);
            }
        }
    }

    /**
     * Every field the client sent must come back with an identical value.
     * The server may add keys (nullable columns the client omitted), but it
     * must never lose or alter a sent value.
     *
     * @param  array<string, mixed>  $sent
     * @param  array<string, mixed>  $received
     */
    private function assertEntityRoundTrips(string $feature, array $sent, array $received): void
    {
        foreach ($sent as $field => $value) {
            $this->assertArrayHasKey(
                $field,
                $received,
                "{$feature}.{$field} lost in round trip",
            );
            $this->assertEquals(
                $value,
                $received[$field],
                "{$feature}.{$field} changed in round trip",
            );
        }
    }
}
