import React, { useState } from 'react';
import { X, KeyRound, User, Sparkles, CheckSquare, Square, Loader2, ShieldCheck, Cloud } from 'lucide-react';
import { UserProfile } from '../types';
import { apiLogin, apiRegister } from '../utils/localSync';
import { cloudLogin, cloudRegister, type CloudWorkspacePayload } from '../utils/cloudSync';
import { isCloudSyncConfigured } from '../utils/supabaseClient';
import { isLocalDesktopRuntime } from '../utils/runtimeEnv';
import { useModalKeyboard } from '../utils/useModalKeyboard';
import { TimeLogo } from './TimeLogo';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: UserProfile, initialData?: any) => void;
  getCurrentWorkspacePayload?: () => CloudWorkspacePayload;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  getCurrentWorkspacePayload,
}) => {
  const isDesktopLocal = import.meta.env.VITE_PUBLIC_WEB !== 'true' && isLocalDesktopRuntime();
  const isCloudAvailable = isCloudSyncConfigured();
  const showAuthForm = isCloudAvailable || isDesktopLocal;
  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [successToast, setSuccessToast] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useModalKeyboard(isOpen, onClose);

  if (!isOpen) return null;

  const handleSavePublicLocalProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const displayName = username.trim();
    if (!displayName) {
      setErrorMessage('Please enter a display name for your device workspace.');
      return;
    }
    const localProfile: UserProfile = {
      id: `local-${Date.now()}`,
      username: displayName,
      isGuest: false,
      isAdmin: false,
    };
    try {
      localStorage.setItem('radial_auth_user', JSON.stringify(localProfile));
    } catch {
      // ignore
    }
    setSuccessToast(`Workspace name updated to "${displayName}" (stored strictly on this device).`);
    setTimeout(() => {
      onLoginSuccess(localProfile);
      onClose();
    }, 450);
  };

  const handleAdminSignIn = async () => {
    if (!isDesktopLocal) return;
    setIsLoading(true);
    setErrorMessage('');
    const res = await apiLogin('admin', 'admin');
    setIsLoading(false);

    if (!res.success || !res.user) {
      setErrorMessage(res.error || 'Local demo login unavailable.');
      return;
    }

    const adminUser: UserProfile = res.user;

    try {
      localStorage.setItem('radial_auth_user', JSON.stringify(adminUser));
    } catch {
      // ignore
    }
    setSuccessToast('Signed in as Admin with 100% Private Local Sync!');
    setTimeout(() => {
      onLoginSuccess(adminUser, res.data);
      onClose();
    }, 500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!username.trim()) {
      setErrorMessage(isCloudAvailable ? 'Please enter your email or username' : 'Please enter a username');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters');
      return;
    }

    if (!agreedToTerms) {
      setErrorMessage('You must agree to the User Agreement & Privacy Policy');
      return;
    }

    setIsLoading(true);

    if (tab === 'register') {
      if (password !== confirmPassword) {
        setIsLoading(false);
        setErrorMessage('Passwords do not match');
        return;
      }

      if (isCloudAvailable) {
        const initialPayload = getCurrentWorkspacePayload ? getCurrentWorkspacePayload() : undefined;
        const res = await cloudRegister(username.trim(), password, initialPayload);
        setIsLoading(false);

        if (!res.success) {
          setErrorMessage(res.error || 'Cloud registration failed');
          return;
        }

        if (res.needsEmailConfirmation) {
          setSuccessToast('Account created! Please check your email to confirm, then sign in.');
          setTab('signin');
          return;
        }

        const newUser: UserProfile = res.user!;
        try {
          localStorage.setItem('radial_auth_user', JSON.stringify(newUser));
        } catch {
          // ignore
        }

        setSuccessToast('Cloud account created! Your workspace will now sync across all devices.');
        setTimeout(() => {
          onLoginSuccess(newUser, res.data);
          onClose();
        }, 600);
        return;
      }

      const res = await apiRegister(username.trim(), password);
      setIsLoading(false);

      if (!res.success) {
        setErrorMessage(res.error || 'Registration failed');
        return;
      }

      const newUser: UserProfile = res.user || {
        id: `user-${Date.now()}`,
        username: username.trim(),
        isGuest: false,
      };

      try {
        localStorage.setItem('radial_auth_user', JSON.stringify(newUser));
      } catch {
        // ignore
      }

      setSuccessToast('Account created successfully on Private Local Database! Welcome aboard.');
      setTimeout(() => {
        onLoginSuccess(newUser, res.data);
        onClose();
      }, 600);
    } else {
      // Sign in
      if (isCloudAvailable) {
        const res = await cloudLogin(username.trim(), password);
        setIsLoading(false);

        if (!res.success || !res.user) {
          setErrorMessage(res.error || 'Invalid email/username or password');
          return;
        }

        const existingUser: UserProfile = res.user;
        try {
          localStorage.setItem('radial_auth_user', JSON.stringify(existingUser));
        } catch {
          // ignore
        }

        setSuccessToast(`Welcome back, ${existingUser.username}! Synced from Cloud.`);
        setTimeout(() => {
          onLoginSuccess(existingUser, res.data || undefined);
          onClose();
        }, 500);
        return;
      }

      const res = await apiLogin(username.trim(), password);
      setIsLoading(false);

      if (!res.success) {
        setErrorMessage(res.error || 'Invalid username or password');
        return;
      }

      const existingUser: UserProfile = res.user || {
        id: `user-${username.trim().toLowerCase()}`,
        username: username.trim(),
        isGuest: false,
      };

      try {
        localStorage.setItem('radial_auth_user', JSON.stringify(existingUser));
      } catch {
        // ignore
      }

      setSuccessToast(`Welcome back, ${username}! Loaded from Private Database.`);
      setTimeout(() => {
        onLoginSuccess(existingUser, res.data);
        onClose();
      }, 500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md max-h-[90vh] flex flex-col bg-paper-card dark:bg-paper-darkcard rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 text-ink-primary dark:text-ink-darkprimary overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-900/40">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center justify-center flex-shrink-0">
              <TimeLogo className="w-8 h-8 text-[var(--ink-primary)]" decorative />
            </div>
            <div>
              <h2 className="font-serif text-lg font-bold text-ink-primary dark:text-ink-darkprimary">
                {!showAuthForm
                  ? 'Local Device Profile'
                  : tab === 'signin'
                  ? 'Sign In to TIME'
                  : 'Create an Account'}
              </h2>
              <p className="text-xs text-ink-secondary dark:text-ink-darksecondary">
                {isCloudAvailable
                  ? 'Cross-device cloud sync (offline-friendly)'
                  : !isDesktopLocal
                  ? 'Isolated on-device storage · Zero server sync'
                  : 'Private local database sync on this computer'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!showAuthForm ? (
          <form onSubmit={handleSavePublicLocalProfile} className="p-6 space-y-4">
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-1">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Private On-Device Workspace
              </p>
              <p className="text-xs text-ink-secondary leading-relaxed">
                All habits, 24h diary logs, and PDF exports run 100% locally in your browser. Setting a profile name personalizes your header and PDF exports without sending any data externally.
              </p>
            </div>
            {errorMessage && (
              <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium">
                {errorMessage}
              </div>
            )}
            {successToast && (
              <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-medium">
                {successToast}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                Display Name (Local Browser Only)
              </label>
              <div className="relative">
                <User className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. Alex"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-ink-primary focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-xl bg-ink-primary text-[var(--card-paper)] hover:opacity-90 transition-all shadow-md"
            >
              Save Local Profile Name
            </button>
          </form>
        ) : (
        <>
        {/* Tab switch */}
        <div className="flex border-b border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => {
              setTab('signin');
              setErrorMessage('');
            }}
            className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wider transition-colors ${
              tab === 'signin'
                ? 'border-b-2 border-cyan-500 text-cyan-600 dark:text-cyan-400 bg-cyan-50/20 dark:bg-cyan-950/20'
                : 'text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setErrorMessage('');
            }}
            className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wider transition-colors ${
              tab === 'register'
                ? 'border-b-2 border-cyan-500 text-cyan-600 dark:text-cyan-400 bg-cyan-50/20 dark:bg-cyan-950/20'
                : 'text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
            }`}
          >
            Register
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {isCloudAvailable ? (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <Cloud className="w-4 h-4" />
                Cross-Device Cloud Sync Active
              </p>
              <p className="text-xs text-ink-secondary mt-1 leading-relaxed">
                Sign in with the same email or username on your phone, tablet, or laptop to keep your habits and 24h diary automatically in sync.
              </p>
            </div>
          ) : (
            /* Quick Demo/Admin Login button (Local Desktop only) */
            <div className="p-3.5 rounded-xl bg-gradient-to-r from-sky-500/10 via-sky-500/5 to-cyan-500/10 border border-sky-500/20">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-sky-500" />
                    Instant Demo Access
                  </p>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Explore full features, multi-chart cascade & local demo
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAdminSignIn}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-zinc-950 rounded-lg shadow-sm transition-all active:scale-95 flex-shrink-0"
                >
                  1-Click Admin Sign-In
                </button>
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium">
              {errorMessage}
            </div>
          )}

          {successToast && (
            <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-medium">
              {successToast}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-ink-secondary dark:text-ink-darksecondary mb-1">
                {isCloudAvailable ? 'Email or Username' : 'Username'}
              </label>
              <div className="relative">
                <User className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={isCloudAvailable ? 'e.g. you@example.com or alex_01' : 'e.g. leonardo_da_vinci'}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-ink-primary dark:text-ink-darkprimary focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary dark:text-ink-darksecondary mb-1">
                Password {tab === 'register' && '(minimum 6 characters)'}
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-ink-primary dark:text-ink-darkprimary focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  required
                />
              </div>
            </div>

            {tab === 'register' && (
              <div>
                <label className="block text-xs font-medium text-ink-secondary dark:text-ink-darksecondary mb-1">
                  Confirm Password
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-ink-primary dark:text-ink-darkprimary focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                    required
                  />
                </div>
              </div>
            )}

            {/* User Agreement & Privacy Policy Consent */}
            <div
              className="flex items-start gap-2.5 pt-1 cursor-pointer select-none"
              onClick={() => setAgreedToTerms(!agreedToTerms)}
            >
              <button
                type="button"
                className="mt-0.5 text-cyan-600 dark:text-cyan-400 focus:outline-none"
              >
                {agreedToTerms ? (
                  <CheckSquare className="w-4 h-4 text-cyan-500" />
                ) : (
                  <Square className="w-4 h-4 text-zinc-400" />
                )}
              </button>
              <span className="text-sm text-zinc-500 dark:text-zinc-400 leading-tight">
                I agree to the{' '}
                <span className="text-cyan-600 dark:text-cyan-400 underline">
                  User Agreement
                </span>{' '}
                and{' '}
                <span className="text-cyan-600 dark:text-cyan-400 underline">
                  Privacy Policy
                </span>
                . Data is stored safely and accessible offline.
              </span>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 py-2.5 px-4 text-sm font-semibold rounded-xl bg-ink-primary hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-zinc-950 transition-all shadow-md active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {isLoading && <Loader2 className="w-4 h-4 animate-spin text-current" />}
              <span>{tab === 'signin' ? 'Sign In to Account' : 'Create My Account'}</span>
            </button>
          </form>
        </div>
        </>
        )}

        {/* Sticky footer with guest info */}
        <div className="px-6 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900/60 flex items-center justify-between text-sm text-zinc-500 dark:text-zinc-400 flex-shrink-0">
          <span>Guest mode active by default</span>
          <button
            type="button"
            onClick={onClose}
            className="text-cyan-600 dark:text-cyan-400 hover:underline font-medium"
          >
            Continue as Guest
          </button>
        </div>
      </div>
    </div>
  );
};
