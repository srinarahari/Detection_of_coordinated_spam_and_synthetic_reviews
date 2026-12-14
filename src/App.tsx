import { useCallback, useEffect, useState } from 'react';
import { AdminView } from './components/AdminView';
import { AnalyzeView } from './components/AnalyzeView';
import { AuthView } from './components/AuthView';
import { DocumentationView } from './components/DocumentationView';
import { HistoryView } from './components/HistoryView';
import { OverviewPage } from './components/OverviewPage';
import { ResultsView } from './components/ResultsView';
import type { AuthBootstrapStatus, AuthUser, DetectionBatchResult } from './types';

type ActiveTab = 'overview' | 'analyze' | 'results' | 'history' | 'admin' | 'docs' | 'auth';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bootstrapStatus, setBootstrapStatus] = useState<AuthBootstrapStatus>({
    envAdminConfigured: false,
    adminClaimed: false,
  });
  const [activeBatch, setActiveBatch] = useState<DetectionBatchResult | null>(null);
  const [loadingBatch, setLoadingBatch] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);

  const fetchBootstrapStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const data = (await res.json()) as AuthBootstrapStatus;
        setBootstrapStatus(data);
      }
    } catch {
      // Ignore transient startup checks
    }
  }, []);

  useEffect(() => {
    void fetchBootstrapStatus();
  }, [fetchBootstrapStatus]);

  function handleAuthenticated(newToken: string, newUser: AuthUser) {
    setToken(newToken);
    setUser(newUser);
    setBatchError(null);
    if (newUser.role === 'admin') {
      setActiveTab('admin');
    } else {
      setActiveTab('analyze');
    }
  }

  function handleSignOut() {
    setToken(null);
    setUser(null);
    setActiveBatch(null);
    setBatchError(null);
    setActiveTab('overview');
  }

  async function handleOpenBatch(batchId: number) {
    if (!token) {
      setActiveTab('auth');
      return;
    }
    setLoadingBatch(true);
    setBatchError(null);
    try {
      const res = await fetch(`/api/batches/${batchId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as DetectionBatchResult & { error?: string };
      if (!res.ok) {
        setBatchError(data.error ?? 'Could not load batch details.');
        return;
      }
      setActiveBatch(data);
      setActiveTab('results');
    } catch {
      setBatchError('Network error while loading saved batch.');
    } finally {
      setLoadingBatch(false);
    }
  }

  function navigateWithAuthCheck(target: ActiveTab) {
    setBatchError(null);
    if ((target === 'analyze' || target === 'history' || target === 'admin') && !user) {
      setActiveTab('auth');
      return;
    }
    if (target === 'admin' && user?.role !== 'admin') {
      setBatchError('Administrator account required to access the Admin Console.');
      setActiveTab('overview');
      return;
    }
    setActiveTab(target);
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            FedReview Guard
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'overview' ? 'text-slate-900 underline underline-offset-4' : ''
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => navigateWithAuthCheck('analyze')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'analyze' || activeTab === 'results'
                  ? 'text-slate-900 underline underline-offset-4'
                  : ''
              }`}
            >
              Analyze CSV
            </button>
            <button
              type="button"
              onClick={() => navigateWithAuthCheck('history')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'history' ? 'text-slate-900 underline underline-offset-4' : ''
              }`}
            >
              History
            </button>
            <button
              type="button"
              onClick={() => navigateWithAuthCheck('admin')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'admin' ? 'text-slate-900 underline underline-offset-4' : ''
              }`}
            >
              Admin
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('docs')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'docs' ? 'text-slate-900 underline underline-offset-4' : ''
              }`}
            >
              Documentation
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign Out ({user.username})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('auth')}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium text-slate-600">
          <button type="button" onClick={() => setActiveTab('overview')} className="whitespace-nowrap shrink-0">
            Overview
          </button>
          <button type="button" onClick={() => navigateWithAuthCheck('analyze')} className="whitespace-nowrap shrink-0">
            Analyze CSV
          </button>
          <button type="button" onClick={() => navigateWithAuthCheck('history')} className="whitespace-nowrap shrink-0">
            History
          </button>
          <button type="button" onClick={() => navigateWithAuthCheck('admin')} className="whitespace-nowrap shrink-0">
            Admin
          </button>
          <button type="button" onClick={() => setActiveTab('docs')} className="whitespace-nowrap shrink-0">
            Docs
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 py-8">
        {batchError && (
          <div
            role="alert"
            className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
          >
            {batchError}
          </div>
        )}

        {loadingBatch ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
            <div className="h-6 w-1/3 bg-slate-200 rounded animate-pulse" />
            <div className="h-32 bg-slate-100 rounded animate-pulse" />
          </div>
        ) : activeTab === 'overview' ? (
          <OverviewPage
            user={user}
            onNavigate={(tab) => {
              if (tab === 'analyze') navigateWithAuthCheck('analyze');
              else setActiveTab(tab);
            }}
          />
        ) : activeTab === 'auth' ? (
          <AuthView
            bootstrapStatus={bootstrapStatus}
            onAuthenticated={handleAuthenticated}
            onRefreshBootstrap={fetchBootstrapStatus}
          />
        ) : activeTab === 'analyze' && token ? (
          <AnalyzeView
            token={token}
            onAnalysisComplete={(result) => {
              setActiveBatch(result);
              setActiveTab('results');
            }}
          />
        ) : activeTab === 'results' && activeBatch && token ? (
          <ResultsView
            batch={activeBatch}
            token={token}
            onNewAnalysis={() => setActiveTab('analyze')}
          />
        ) : activeTab === 'history' && token ? (
          <HistoryView
            token={token}
            onOpenBatch={handleOpenBatch}
            onGoAnalyze={() => setActiveTab('analyze')}
          />
        ) : activeTab === 'admin' && token && user?.role === 'admin' ? (
          <AdminView token={token} onInspectBatch={handleOpenBatch} />
        ) : activeTab === 'docs' ? (
          <DocumentationView />
        ) : (
          <AuthView
            bootstrapStatus={bootstrapStatus}
            onAuthenticated={handleAuthenticated}
            onRefreshBootstrap={fetchBootstrapStatus}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 px-6">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>FedReview Guard · Federated Review Spam &amp; Graph Signal Workbench</span>
          <button
            type="button"
            onClick={() => setActiveTab('docs')}
            className="hover:text-slate-900 underline underline-offset-2 cursor-pointer"
          >
            Assumptions, Limitations &amp; Schema Reference
          </button>
        </div>
      </footer>
    </div>
  );
}
