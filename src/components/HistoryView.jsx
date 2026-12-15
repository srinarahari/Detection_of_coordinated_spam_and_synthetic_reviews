import { useEffect, useMemo, useState } from "react";
import { FolderOpen, RefreshCw, Search, Trash2 } from "lucide-react";
function HistoryView({ token, onOpenBatch, onGoAnalyze }) {
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  async function fetchHistory(silent = false) {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/batches", {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to load analysis history.");
        return;
      }
      setBatches(data.batches ?? []);
    } catch {
      setError("Network error while loading history.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }
  useEffect(() => {
    void fetchHistory(false);
  }, [token]);
  async function handleDelete(batchId) {
    setDeletingId(batchId);
    try {
      const res = await fetch(`/api/batches/${batchId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setBatches((prev) => prev.filter((b) => b.id !== batchId));
      }
    } finally {
      setDeletingId(null);
    }
  }
  const filteredBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter(
      (b) => b.title.toLowerCase().includes(q) || String(b.id).includes(q) || (b.source_type ?? "").toLowerCase().includes(q)
    );
  }, [batches, searchQuery]);
  const totals = useMemo(() => batches.reduce(
    (acc, b) => ({
      reviews: acc.reviews + (b.total_reviews || 0),
      flagged: acc.flagged + (b.flagged_count || 0),
      clusters: acc.clusters + (b.cluster_count || 0)
    }),
    { reviews: 0, flagged: 0, clusters: 0 }
  ), [batches]);
  function sourceLabel(sourceType) {
    if (sourceType === "demo_yelp") return "Demo Dataset";
    if (sourceType === "url_import") return "Online URL CSV";
    return "Uploaded CSV";
  }
  return <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Your Analysis History</h1>
          <p className="text-sm text-slate-600">
            Private SQLite archive of CSV batches analyzed under your analyst account.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
    type="text"
    value={searchQuery}
    onChange={(e) => setSearchQuery(e.target.value)}
    placeholder="Search saved batches..."
    className="pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 w-52"
  />
          </div>
          <button
    type="button"
    disabled={refreshing}
    onClick={() => void fetchHistory(true)}
    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
    type="button"
    onClick={onGoAnalyze}
    className="px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
            New CSV Analysis
          </button>
        </div>
      </div>

      {batches.length > 0 && <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Saved Batches</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {batches.length}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Reviews Analyzed</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {totals.reviews}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">High-Risk Flagged</p>
            <p className="text-xl font-bold font-mono tabular-nums text-red-700 mt-1">
              {totals.flagged}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Coordinated Clusters</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {totals.clusters}
            </p>
          </div>
        </section>}

      {error && <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {error}
        </div>}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? <div className="p-6 space-y-3">
            {[1, 2, 3].map((row) => <div key={row} className="h-10 bg-slate-100 rounded animate-pulse" />)}
          </div> : batches.length === 0 ? <div className="p-12 text-center space-y-3">
            <h2 className="text-base font-semibold text-slate-900">No saved batches yet</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Upload a CSV, import a public link, or run any of our 6 domain datasets to save explainable graph results here.
            </p>
            <button
    type="button"
    onClick={onGoAnalyze}
    className="px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
  >
              Run First Analysis
            </button>
          </div> : filteredBatches.length === 0 ? <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-600">No saved batches match &ldquo;{searchQuery}&rdquo;.</p>
            <button
    type="button"
    onClick={() => setSearchQuery("")}
    className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50 cursor-pointer"
  >
              Clear Search
            </button>
          </div> : <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Batch Title</th>
                  <th className="py-3 px-4 font-medium">Source</th>
                  <th className="py-3 px-4 font-medium text-right">Reviews</th>
                  <th className="py-3 px-4 font-medium text-right">High Risk</th>
                  <th className="py-3 px-4 font-medium text-right">Nodes</th>
                  <th className="py-3 px-4 font-medium text-right">Clusters</th>
                  <th className="py-3 px-4 font-medium">Created</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBatches.map((b) => <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <span className="font-mono text-xs text-slate-400 mr-1.5">#{b.id}</span>
                      {b.title}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {sourceLabel(b.source_type)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {b.total_reviews}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700 font-medium">
                      {b.flagged_count}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {b.node_count}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {b.cluster_count}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-500">
                      {new Date(b.created_at).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
    type="button"
    onClick={() => onOpenBatch(b.id)}
    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md mr-2 cursor-pointer"
  >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                      <button
    type="button"
    disabled={deletingId === b.id}
    onClick={() => handleDelete(b.id)}
    aria-label={`Delete batch ${b.title}`}
    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
  >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>)}
              </tbody>
            </table>
          </div>}
      </div>
    </div>;
}
export {
  HistoryView
};
