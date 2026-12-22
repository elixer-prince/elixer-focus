<?php

namespace App\Services;

use App\Mail\AuthEmail;
use App\Models\AuthAuditEvent;
use App\Models\User;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;

class AuthEmailService
{
    public function queueVerification(User $user, AuthAuditEvent $event): void
    {
        $relativeUrl = URL::temporarySignedRoute(
            'auth.email.verify',
            now()->addHours(24),
            [
                'id' => $user->getKey(),
                'hash' => sha1($user->getEmailForVerification()),
            ],
            false,
        );

        $this->queue($user, $event, 'verification',
            'Use the secure link below to verify your email address.',
            rtrim((string) config('auth_api.web_app_url'), '/').$relativeUrl,
            'Verify email address',
            '24 hours',
        );
    }

    public function queuePasswordReset(User $user, AuthAuditEvent $event, string $token): void
    {
        $url = rtrim(config('auth_api.web_app_url'), '/').'/auth/reset-password?'.http_build_query([
            'email' => $user->email,
            'token' => $token,
        ], '', '&', PHP_QUERY_RFC3986);

        $this->queue($user, $event, 'password_reset',
            'Use the secure link below to choose a new password.',
            $url,
            'Reset password',
            '60 minutes',
        );
    }

    public function queuePasswordChanged(User $user, AuthAuditEvent $event): void
    {
        $this->queue($user, $event, 'password_changed',
            'Your account password was changed successfully. If you did not make this change, contact support.',
            null,
            null,
            null,
        );
    }

    public function queueAccountDeleted(
        User $user,
        AuthAuditEvent $event,
        ?string $queueConnection = null,
    ): void {
        $this->queue(
            $user,
            $event,
            'account_deleted',
            'Your active account data and media have been removed. Encrypted recovery backups follow our normal retention period, and the last verified copy containing your account data may remain for longer.',
            null,
            null,
            null,
            $queueConnection,
        );
    }

    private function queue(
        User $user,
        AuthAuditEvent $event,
        string $purpose,
        string $body,
        ?string $actionUrl,
        ?string $actionLabel,
        ?string $expiryText,
        ?string $queueConnection = null,
    ): void {
        $email = new AuthEmail(
            auditEventId: $event->getKey(),
            recipientName: $user->name,
            purpose: $purpose,
            body: $body,
            actionUrl: $actionUrl,
            actionLabel: $actionLabel,
            expiryText: $expiryText,
        );

        if ($queueConnection !== null) {
            $email->onConnection($queueConnection);
        }

        Mail::to($user->email)->queue($email);
    }
}
