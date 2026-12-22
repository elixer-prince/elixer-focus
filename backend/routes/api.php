<?php

use App\Http\Controllers\Api\AccountDeletionController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BackgroundAssetController;
use App\Http\Controllers\Api\SyncController;
use App\Http\Controllers\Api\SystemTickController;
use Illuminate\Support\Facades\Route;

Route::match(['get', 'post'], '/health', function () {
    return response()->json([
        'success' => true,
        'message' => 'API is running',
        'data' => ['status' => 'ok'],
    ]);
});

Route::post('/system/tick', SystemTickController::class);

Route::middleware(['auth.request.context', 'auth.api.enabled', 'auth.email.normalize'])->group(function () {
    Route::post('/register', [AuthController::class, 'register'])
        ->middleware(['auth.rate:signup', 'auth.rate:register-email']);
    Route::post('/login', [AuthController::class, 'login'])
        ->middleware('auth.rate:login');
    Route::post('/refresh', [AuthController::class, 'refresh'])
        ->middleware('auth.rate:login');
    Route::post('/email/verification-notification', [AuthController::class, 'resendVerification'])
        ->middleware('auth.rate:verification-email');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])
        ->middleware('auth.rate:password-reset-email');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])
        ->middleware('auth.rate:password-reset');

    Route::middleware(['auth:sanctum', 'abilities:account:delete', 'auth.rate:account-deletion'])
        ->delete('/account', [AccountDeletionController::class, 'destroy']);

    Route::middleware(['auth:sanctum', 'abilities:account:read', 'auth.account.active'])
        ->get('/user', [AuthController::class, 'user']);
    Route::middleware(['auth:sanctum', 'abilities:account:logout', 'auth.account.active'])
        ->post('/logout', [AuthController::class, 'logout']);

    Route::middleware(['auth:sanctum', 'abilities:data:read,data:write', 'auth.account.active'])
        ->post('/sync', [SyncController::class, 'sync']);

    Route::middleware(['auth:sanctum', 'abilities:data:write', 'auth.account.active'])->group(function (): void {
        Route::post('/background-assets/upload-url', [BackgroundAssetController::class, 'uploadUrl']);
        Route::post('/background-assets/{id}/complete', [BackgroundAssetController::class, 'complete'])->whereUuid('id');
        Route::delete('/background-assets/{id}', [BackgroundAssetController::class, 'destroy'])->whereUuid('id');
    });

    Route::middleware(['auth:sanctum', 'abilities:data:read', 'auth.account.active'])->get(
        '/background-assets/{id}/read-url',
        [BackgroundAssetController::class, 'readUrl'],
    )->whereUuid('id');
});
