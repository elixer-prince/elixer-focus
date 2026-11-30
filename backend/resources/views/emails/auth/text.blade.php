{{ $appName }}

Hello {{ $recipientName }},

{{ $body }}

@if ($actionUrl)
{{ $actionLabel }}: {!! $actionUrl !!}
This link expires in {{ $expiryText }}.
@endif

@if ($purpose === 'password_reset' || $purpose === 'password_changed')
If you did not request this, you can ignore this message and contact support if your account may be at risk.
@endif

Thank you,
{{ $appName }}