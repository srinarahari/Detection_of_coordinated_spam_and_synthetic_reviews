import { useEffect, useState } from 'react';
import { KeyRound, Shield, UserPlus } from 'lucide-react';
import type { AuthBootstrapStatus, AuthUser } from '../types';

interface AuthViewProps {
  bootstrapStatus: AuthBootstrapStatus;
  initialTab?: 'login' | 'register' | 'admin';
  notice?: string | null;
  onAuthenticated: (token: string, user: AuthUser) => void;
  onRefreshBootstrap: () => Promise<void>;
}

type AuthTab = 'login' | 'register' | 'admin';

export function AuthView({
  bootstrapStatus,
  initialTab = 'login',
  notice = null,
  onAuthenticated,
  onRefreshBootstrap,
}: AuthViewProps) {
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setTab(initialTab);
    setError(null);
  }, [initialTab]);

  const isFirstRunAdminClaim =
    tab === 'admin' && !bootstrapStatus.envAdminConfigured && !bootstrapStatus.adminClaimed;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      let endpoint = '/api/auth/login';
      let payload: Record<string, string> = { username, password, mode: 'analyst' };

      if (tab === 'register') {
        endpoint = '/api/auth/register';
        payload = { username, displayName, password };
      } else if (tab === 'admin') {
        if (isFirstRunAdminClaim) {
          endpoint = '/api/auth/claim-admin';
          payload = { username, displayName, password };
        } else {
          endpoint = '/api/auth/login';
          payload = { username, password, mode: 'admin' };
        }
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        error?: string;
        token?: string;
        user?: AuthUser;
      };

      if (!res.ok || !data.token || !data.user) {
        setError(data.error ?? 'Authentication failed. Please check your credentials.');
        return;
      }

      if (isFirstRunAdminClaim) {
        await onRefreshBootstrap();
      }
      onAuthenticated(data.token, data.user);
    } catch {
      setError('Unable to reach server. Please verify the backend is running.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto py-4">
      <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-slate-900">
            {tab === 'register'
              ? 'Register Analyst Account'
              : isFirstRunAdminClaim
                ? 'Claim Initial Administrator Account'
                : tab === 'admin'
                  ? 'Administrator Sign In'
                  : 'Analyst Sign In'}
          </h1>
          <p className="text-sm text-slate-600">
            {tab === 'register'
              ? 'Create a private analyst workspace stored in SQLite to upload Yelp CSV batches and track history.'
              : isFirstRunAdminClaim
                ? 'No administrator has been set yet. Create the first administrator account below to lock admin setup.'
                : tab === 'admin'
                  ? 'Sign in with administrator credentials to audit all saved batches and registered accounts.'
                  : 'Sign in to run federated review analyses and access your saved batch history.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'login'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Analyst Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'register'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Register Analyst
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('admin');
              setError(null);
            }}
            className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'admin'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Admin Access
          </button>
        </div>

        {notice && (
          <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-lg text-sm text-teal-900">
            {notice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!(tab === 'admin' && bootstrapStatus.envAdminConfigured) && (
            <div>
              <label
                htmlFor="auth-username"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Username
              </label>
              <input
                id="auth-username"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={tab === 'admin' ? 'admin' : 'e.g. analyst_maya'}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent"
              />
              <p className="text-xs text-slate-500 mt-1">
                Lowercase letters, numbers, or underscores (3–32 characters).
              </p>
            </div>
          )}

          {(tab === 'register' || isFirstRunAdminClaim) && (
            <div>
              <label
                htmlFor="auth-displayname"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Full Name / Display Name
              </label>
              <input
                id="auth-displayname"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={isFirstRunAdminClaim ? 'Platform Admin' : 'Maya Lin'}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-password"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              {tab === 'admin' && bootstrapStatus.envAdminConfigured
                ? 'Administrator Passcode'
                : 'Password'}
            </label>
            <input
              id="auth-password"
              type="password"
              required
              autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                isFirstRunAdminClaim
                  ? 'Minimum 8 characters'
                  : tab === 'register'
                    ? 'Minimum 6 characters'
                    : 'Enter password'
              }
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {tab === 'register' ? (
              <UserPlus className="w-4 h-4" />
            ) : tab === 'admin' ? (
              <Shield className="w-4 h-4" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            <span>
              {submitting
                ? 'Authenticating...'
                : tab === 'register'
                  ? 'Create Analyst Account'
                  : isFirstRunAdminClaim
                    ? 'Claim Admin Account'
                    : tab === 'admin'
                      ? 'Sign In to Admin Console'
                      : 'Sign In'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
