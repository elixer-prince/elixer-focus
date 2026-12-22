<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Mail\Mailables\Headers;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Throwable;

class AuthEmail extends Mailable implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 3;

    public function __construct(
        public int $auditEventId,
        public string $recipientName,
        public string $purpose,
        public string $body,
        public ?string $actionUrl,
        public ?string $actionLabel,
        public ?string $expiryText,
    ) {}

    public function backoff(): array
    {
        return [60, 300];
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: match ($this->purpose) {
                'verification' => 'Verify your email for '.config('app.name'),
                'password_reset' => 'Reset your password for '.config('app.name'),
                'account_deleted' => 'Your account deletion is complete for '.config('app.name'),
                default => 'Your password was changed for '.config('app.name'),
            },
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.auth.html',
            text: 'emails.auth.text',
            with: [
                'appName' => config('app.name'),
                'recipientName' => $this->recipientName,
                'body' => $this->body,
                'actionUrl' => $this->actionUrl,
                'actionLabel' => $this->actionLabel,
                'expiryText' => $this->expiryText,
                'purpose' => $this->purpose,
            ],
        );
    }

    public function headers(): Headers
    {
        return new Headers(text: [
            'Idempotency-Key' => 'auth-email/'.$this->auditEventId,
        ]);
    }

    public function failed(Throwable $exception): void
    {
        Log::warning('Auth email delivery failed.', [
            'audit_event_id' => $this->auditEventId,
            'provider_error_code' => $exception->getCode(),
        ]);
    }
}
