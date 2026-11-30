<?php

namespace App\Services;

use App\Models\AuthAuditEvent;
use App\Models\User;

class AuthAuditLogger
{
    public function record(
        string $event,
        string $outcome,
        ?User $user = null,
        ?string $clientLabel = null,
        bool $scheduled = false,
    ): AuthAuditEvent {
        return AuthAuditEvent::create([
            'event' => $event,
            'outcome' => $outcome,
            'user_id' => $user?->getKey(),
            'client_label' => in_array($clientLabel, ['web', 'mobile'], true) ? $clientLabel : null,
            'request_uuid' => $scheduled ? null : request()->attributes->get('auth_request_uuid'),
            'created_at' => now(),
        ]);
    }
}
