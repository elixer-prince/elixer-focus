<?php

namespace App\Providers;

use App\Mail\AuthResendTransport;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Mail::extend('resend', function (array $config): AuthResendTransport {
            return new AuthResendTransport(\Resend::client(
                $config['key'] ?? config('services.resend.key')
            ));
        });
    }
}
