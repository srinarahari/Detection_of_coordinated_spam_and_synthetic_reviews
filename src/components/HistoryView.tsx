import { useEffect, useState } from 'react';
import { FolderOpen, Trash2 } from 'lucide-react';
import type { BatchListItem } from '../types';

interface HistoryViewProps {
  token: string;
  onOpenBatch: (batchId: number) => void;
  onGoAnalyze: () => void;
}

export function HistoryView({ token, onOpenBatch, onGoAnalyze }: HistoryViewProps) {
  const [batches, setBatches] = useState<BatchListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  async function fetchHistory() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/batches', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { batches?: BatchListItem[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Failed to load analysis history.');
        return;
      }
      setBatches(data.batches ?? []);
    } catch {
      setError('Network error while loading history.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchHistory();
  }, [token]);

  async function handleDelete(batchId: number) {
    setDeletingId(batchId);
    try {
      const res = await fetch(`/api/batches/${batchId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setBatches((prev) => prev.filter((b) => b.id !== batchId));
      }
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Your Analysis History</h1>
          <p className="text-sm text-slate-600">
            Private SQLite archive of CSV batches analyzed under your analyst account.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoAnalyze}
          className="px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          New CSV Analysis
        </button>
      </div>

      {error && (
        <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : batches.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <h2 className="text-base font-semibold text-slate-900">No saved batches yet</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Upload a Yelp-formatted CSV or run the demonstration dataset to save explainable graph results to your history.
            </p>
            <button
              type="button"
              onClick={onGoAnalyze}
              className="px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
            >
              Run First Analysis
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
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
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900">{b.title}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {b.source_type === 'demo_yelp' ? 'Demo Yelp CSV' : 'Uploaded CSV'}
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
