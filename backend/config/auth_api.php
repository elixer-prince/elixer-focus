<?php

return [
    'enabled' => (bool) env('AUTH_API_ENABLED', false),
    'web_app_url' => rtrim((string) env('WEB_APP_URL', 'http://localhost:5173'), '/'),
];
