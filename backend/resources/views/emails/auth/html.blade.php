<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{ $appName }}</title>
</head>
<body style="margin: 0; padding: 24px; color: #1f2937; font-family: Arial, sans-serif; font-size: 16px; line-height: 1.5;">
  <main style="max-width: 560px; margin: 0 auto;">
    <h1 style="font-size: 24px;">{{ $appName }}</h1>
    <p>Hello {{ $recipientName }},</p>
    <p>{{ $body }}</p>
    @if ($actionUrl)
      <p><a href="{{ $actionUrl }}" style="display: inline-block; padding: 14px 20px; color: #ffffff; background: #2563eb; text-decoration: none;">{{ $actionLabel }}</a></p>
      <p>This link expires in {{ $expiryText }}.</p>
    @endif
    @if ($purpose === 'password_reset' || $purpose === 'password_changed')
      <p>If you did not request this, you can ignore this message and contact support if your account may be at risk.</p>
    @endif
    <p>Thank you,<br>{{ $appName }}</p>
  </main>
</body>
</html>