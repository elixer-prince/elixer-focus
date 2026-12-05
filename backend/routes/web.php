<?php

use App\Http\Controllers\Api\VerifyEmailController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'success' => true,
        'message' => 'API is running',
        'data' => ['status' => 'ok'],
    ]);
});

Route::middleware(['auth.request.context', 'auth.api.enabled'])
    ->get('/email/verify/{id}/{hash}', VerifyEmailController::class)
    ->name('auth.email.verify');
