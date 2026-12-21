<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class AuthenticatedSessionController extends Controller
{
    public function create(): Response
    {
        return Inertia::render('Auth/Login');
    }

    public function store(
        Request $request,
        WorkspaceProvisioningService $provisioning,
        AuditLogger $auditLogger,
    ): RedirectResponse {
        $credentials = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
        ]);

        $remember = $request->boolean('remember');

        if (! Auth::attempt($credentials, $remember)) {
            throw ValidationException::withMessages([
                'email' => 'Email atau kata sandi tidak sesuai.',
            ]);
        }

        $request->session()->regenerate();

        $user = $request->user();
        if ($user !== null) {
            $workspace = $provisioning->provisionForUser($user);
            $auditLogger->log(
                action: 'auth.login',
                actor: $user,
                workspace: $workspace,
                resourceType: 'user',
                resourceId: $user->id,
                request: $request,
            );
        }

        return redirect()->intended('/')->with('success', 'Selamat datang kembali.');
    }

    public function destroy(Request $request, AuditLogger $auditLogger): RedirectResponse
    {
        $user = $request->user();
        if ($user !== null) {
            $auditLogger->log(
                action: 'auth.logout',
                actor: $user,
                workspace: $user->primaryWorkspace(),
                resourceType: 'user',
                resourceId: $user->id,
                request: $request,
            );
        }

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/');
    }
}
