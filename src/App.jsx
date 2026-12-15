import { useCallback, useEffect, useState } from "react";
import { AdminView } from "./components/AdminView";
import { AnalyzeView } from "./components/AnalyzeView";
import { AuthView } from "./components/AuthView";
import { ChatbotAssistant } from "./components/ChatbotAssistant";
import { DocumentationView } from "./components/DocumentationView";
import { HistoryView } from "./components/HistoryView";
import { NodeStatusDashboard } from "./components/NodeStatusDashboard";
import { OverviewPage } from "./components/OverviewPage";
import { ResultsView } from "./components/ResultsView";
function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [bootstrapStatus, setBootstrapStatus] = useState({
    envAdminConfigured: false,
    adminClaimed: false
  });
  const [activeBatch, setActiveBatch] = useState(null);
  const [loadingBatch, setLoadingBatch] = useState(false);
  const [batchError, setBatchError] = useState(null);
  const [authTabIntent, setAuthTabIntent] = useState("login");
  const [authNotice, setAuthNotice] = useState(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [pendingAssistantPrompt, setPendingAssistantPrompt] = useState(null);
  const [focusedReviewId, setFocusedReviewId] = useState(null);
  const [activeHighThreshold, setActiveHighThreshold] = useState(0.68);
  const [nodeDashboardBatchId, setNodeDashboardBatchId] = useState(null);
  const fetchBootstrapStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/status");
      if (res.ok) {
        const data = await res.json();
        setBootstrapStatus(data);
      }
    } catch {
    }
  }, []);
  useEffect(() => {
    void fetchBootstrapStatus();
  }, [fetchBootstrapStatus]);
  function handleAuthenticated(newToken, newUser) {
    setToken(newToken);
    setUser(newUser);
    setBatchError(null);
    setAuthNotice(null);
    if (newUser.role === "admin") {
      setActiveTab("admin");
    } else {
      setActiveTab("analyze");
    }
  }
  function handleSignOut() {
    setToken(null);
    setUser(null);
    setActiveBatch(null);
    setFocusedReviewId(null);
    setActiveHighThreshold(0.68);
    setNodeDashboardBatchId(null);
    setBatchError(null);
    setAuthNotice(null);
    setAuthTabIntent("login");
    setActiveTab("overview");
  }
  function handleOpenAssistantPrompt(prompt, reviewId) {
    if (reviewId) {
      setFocusedReviewId(reviewId);
    }
    setPendingAssistantPrompt(prompt);
    setAssistantOpen(true);
  }
  async function handleOpenBatch(batchId) {
    if (!token) {
      setActiveTab("auth");
      return;
    }
    setLoadingBatch(true);
    setBatchError(null);
    try {
      const res = await fetch(`/api/batches/${batchId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        setBatchError(data.error ?? "Could not load batch details.");
        return;
      }
      setActiveBatch(data);
      setFocusedReviewId(data.reviews[0]?.reviewId ?? null);
      setActiveHighThreshold(0.68);
      setActiveTab("results");
    } catch {
      setBatchError("Network error while loading saved batch.");
    } finally {
      setLoadingBatch(false);
    }
  }
  function navigateWithAuthCheck(target) {
    setBatchError(null);
    if (target === "admin") {
      if (!user) {
        setAuthTabIntent("admin");
        setAuthNotice(null);
        setActiveTab("auth");
        return;
      }
      if (user.role !== "admin") {
        setAuthTabIntent("admin");
        setAuthNotice(
          `Signed in as Analyst (${user.username}). Sign in with an Administrator account or claim the initial Administrator account below to open the Admin Console.`
        );
        setActiveTab("auth");
        return;
      }
    }
    if ((target === "analyze" || target === "history") && !user) {
      setAuthTabIntent("login");
      setAuthNotice(
        target === "history"
          ? "Sign in or register an analyst account to browse your saved SQLite batch history."
          : "Sign in or register an analyst account to upload CSVs or test our 6 online sample datasets."
      );
      setActiveTab("auth");
      return;
    }
    setActiveTab(target);
  }
  return <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <button
    type="button"
    onClick={() => setActiveTab("overview")}
    className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
  >
            FedReview Guard
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
    type="button"
    onClick={() => setActiveTab("overview")}
    className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeTab === "overview" ? "text-slate-900 underline underline-offset-4" : ""}`}
  >
              Overview
            </button>
            <button
    type="button"
    onClick={() => navigateWithAuthCheck("analyze")}
    className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeTab === "analyze" || activeTab === "results" ? "text-slate-900 underline underline-offset-4" : ""}`}
  >
              Analyze CSV
            </button>
            <button
    type="button"
    onClick={() => {
      setNodeDashboardBatchId(null);
      setBatchError(null);
      setActiveTab("nodes");
    }}
    className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeTab === "nodes" ? "text-slate-900 underline underline-offset-4" : ""}`}
  >
              Node Status
            </button>
            <button
    type="button"
    onClick={() => navigateWithAuthCheck("history")}
    className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeTab === "history" ? "text-slate-900 underline underline-offset-4" : ""}`}
  >
              History
            </button>
            <button
    type="button"
    onClick={() => navigateWithAuthCheck("admin")}
    className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeTab === "admin" ? "text-slate-900 underline underline-offset-4" : ""}`}
  >
              Admin
            </button>
            <button
    type="button"
    onClick={() => setActiveTab("docs")}
    className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeTab === "docs" ? "text-slate-900 underline underline-offset-4" : ""}`}
  >
              Documentation
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {user ? <button
    type="button"
    onClick={handleSignOut}
    className="px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
                Sign Out ({user.username})
              </button> : <button
    type="button"
    onClick={() => {
      setAuthTabIntent("login");
      setAuthNotice(null);
      setActiveTab("auth");
    }}
    className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
                Sign In
              </button>}
          </div>
        </div>

        <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-2 overflow-x-auto text-xs font-medium text-slate-600">
          <button
    type="button"
    onClick={() => setActiveTab("overview")}
    className={`px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 cursor-pointer ${activeTab === "overview" ? "bg-slate-900 text-white" : "hover:bg-slate-100"}`}
  >
            Overview
          </button>
          <button
    type="button"
    onClick={() => navigateWithAuthCheck("analyze")}
    className={`px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 cursor-pointer ${activeTab === "analyze" || activeTab === "results" ? "bg-slate-900 text-white" : "hover:bg-slate-100"}`}
  >
            Analyze CSV
          </button>
          <button
    type="button"
    onClick={() => {
      setNodeDashboardBatchId(null);
      setBatchError(null);
      setActiveTab("nodes");
    }}
    className={`px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 cursor-pointer ${activeTab === "nodes" ? "bg-slate-900 text-white" : "hover:bg-slate-100"}`}
  >
            Node Status
          </button>
          <button
    type="button"
    onClick={() => navigateWithAuthCheck("history")}
    className={`px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 cursor-pointer ${activeTab === "history" ? "bg-slate-900 text-white" : "hover:bg-slate-100"}`}
  >
            History
          </button>
          <button
    type="button"
    onClick={() => navigateWithAuthCheck("admin")}
    className={`px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 cursor-pointer ${activeTab === "admin" ? "bg-slate-900 text-white" : "hover:bg-slate-100"}`}
  >
            Admin
          </button>
          <button
    type="button"
    onClick={() => setActiveTab("docs")}
    className={`px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 cursor-pointer ${activeTab === "docs" ? "bg-slate-900 text-white" : "hover:bg-slate-100"}`}
  >
            Docs
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 py-8">
        {batchError && <div
    role="alert"
    className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
  >
            {batchError}
          </div>}

        {loadingBatch ? <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
            <div className="h-6 w-1/3 bg-slate-200 rounded animate-pulse" />
            <div className="h-32 bg-slate-100 rounded animate-pulse" />
          </div> : activeTab === "overview" ? <OverviewPage
    user={user}
    onNavigate={(tab) => {
      if (tab === "analyze") navigateWithAuthCheck("analyze");
      else setActiveTab(tab);
    }}
  /> : activeTab === "auth" ? <AuthView
    bootstrapStatus={bootstrapStatus}
    initialTab={authTabIntent}
    notice={authNotice}
    onAuthenticated={handleAuthenticated}
    onRefreshBootstrap={fetchBootstrapStatus}
  /> : activeTab === "analyze" && token ? <AnalyzeView
    token={token}
    onAnalysisComplete={(result) => {
      setActiveBatch(result);
      setFocusedReviewId(result.reviews[0]?.reviewId ?? null);
      setActiveHighThreshold(0.68);
      setActiveTab("results");
    }}
  /> : activeTab === "results" && activeBatch && token ? <ResultsView
    key={activeBatch.batchId}
    batch={activeBatch}
    token={token}
    onNewAnalysis={() => setActiveTab("analyze")}
    onBackToHistory={() => navigateWithAuthCheck("history")}
    onFocusedReviewChange={setFocusedReviewId}
    onThresholdChange={setActiveHighThreshold}
    onAskAssistant={handleOpenAssistantPrompt}
    onOpenNodeStatus={(batchId) => {
      setNodeDashboardBatchId(batchId);
      setActiveTab("nodes");
    }}
  /> : activeTab === "nodes" ? <NodeStatusDashboard
    token={token}
    initialBatchId={nodeDashboardBatchId}
    onOpenBatch={handleOpenBatch}
    onGoAnalyze={() => navigateWithAuthCheck("analyze")}
    onGoAuth={() => {
      setAuthTabIntent("login");
      setAuthNotice("Sign in or register an analyst account to run and persist live federated sync rounds.");
      setActiveTab("auth");
    }}
  /> : activeTab === "history" && token ? <HistoryView
    token={token}
    onOpenBatch={handleOpenBatch}
    onGoAnalyze={() => setActiveTab("analyze")}
  /> : activeTab === "admin" && token && user?.role === "admin" ? <AdminView token={token} currentUserId={user.id} onInspectBatch={handleOpenBatch} /> : activeTab === "docs" ? <DocumentationView /> : <AuthView
    bootstrapStatus={bootstrapStatus}
    initialTab={authTabIntent}
    notice={authNotice}
    onAuthenticated={handleAuthenticated}
    onRefreshBootstrap={fetchBootstrapStatus}
  />}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 px-6">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>FedReview Guard · Federated Review Spam &amp; Graph Signal Workbench</span>
          <div className="flex items-center gap-4">
            <button
    type="button"
    onClick={() => navigateWithAuthCheck("analyze")}
    className="hover:text-slate-900 underline underline-offset-2 cursor-pointer"
  >
              Analyze CSV
            </button>
            <button
    type="button"
    onClick={() => setActiveTab("docs")}
    className="hover:text-slate-900 underline underline-offset-2 cursor-pointer"
  >
              Documentation &amp; Python/Django (.zip)
            </button>
          </div>
        </div>
      </footer>

      <ChatbotAssistant
    isOpen={assistantOpen}
    onToggle={setAssistantOpen}
    token={token}
    context={{
      batch: activeBatch,
      focusedReviewId,
      highThreshold: activeHighThreshold
    }}
    pendingPrompt={pendingAssistantPrompt}
    onConsumePendingPrompt={() => setPendingAssistantPrompt(null)}
    onOpenBatch={(id) => {
      void handleOpenBatch(id);
    }}
    onAnalysisComplete={(result) => {
      setActiveBatch(result);
      setFocusedReviewId(result.reviews[0]?.reviewId ?? null);
      setActiveHighThreshold(0.68);
      setActiveTab("results");
    }}
    onGoAuth={() => {
      setAssistantOpen(false);
      setActiveTab("auth");
    }}
  />
    </div>;
}
export {
  App as default
};
