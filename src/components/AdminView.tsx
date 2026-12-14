import { useEffect, useState } from 'react';
import { FolderOpen, Trash2 } from 'lucide-react';

interface AdminOverviewData {
  totals: {
    user_count: number;
    batch_count: number;
    total_reviews: number;
    total_flagged: number;
  };
  users: Array<{
    id: number;
    username: string;
    display_name: string;
    role: 'analyst' | 'admin';
    created_at: string;
    batch_count: number;
  }>;
  batches: Array<{
    id: number;
    title: string;
    source_type: string;
    total_reviews: number;
    flagged_count: number;
    medium_count: number;
    low_count: number;
    node_count: number;
    cluster_count: number;
    created_at: string;
    owner_username: string;
    owner_display_name: string;
  }>;
}

interface AdminViewProps {
  token: string;
  onInspectBatch: (batchId: number) => void;
}

export function AdminView({ token, onInspectBatch }: AdminViewProps) {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadOverview() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as AdminOverviewData & { error?: string };
      if (!res.ok) {
        setError(json.error ?? 'Failed to load administrator overview.');
        return;
      }
      setData(json);
    } catch {
      setError('Network error while loading administrator overview.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, [token]);

  async function handleDeleteBatch(batchId: number) {
    const res = await fetch(`/api/batches/${batchId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await loadOverview();
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 bg-slate-200 rounded animate-pulse" />
        <div className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
        {error ?? 'Administrator data unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Administrator Audit Console</h1>
        <p className="text-sm text-slate-600">
          Review all registered analyst accounts and saved SQLite analysis batches across the platform.
        </p>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Registered Accounts</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {data.totals.user_count}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total Saved Batches</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {data.totals.batch_count}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total Analyzed Reviews</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {data.totals.total_reviews}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">High-Risk Flagged</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1">
            {data.totals.total_flagged}
          </p>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">All Saved Analysis Batches</h2>
        {data.batches.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">No analysis batches saved yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Batch</th>
                  <th className="py-2.5 px-4 font-medium">Analyst</th>
                  <th className="py-2.5 px-4 font-medium text-right">Reviews</th>
                  <th className="py-2.5 px-4 font-medium text-right">High Risk</th>
                  <th className="py-2.5 px-4 font-medium text-right">Nodes</th>
                  <th className="py-2.5 px-4 font-medium text-right">Clusters</th>
                  <th className="py-2.5 px-4 font-medium">Created</th>
                  <th className="py-2.5 pl-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.batches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{b.title}</td>
                    <td className="py-2.5 px-4 text-xs font-mono text-slate-700">
                      {b.owner_username}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {b.total_reviews}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-red-700 font-medium">
                      {b.flagged_count}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {b.node_count}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {b.cluster_count}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-mono text-slate-500">
                      {new Date(b.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 pl-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectBatch(b.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md mr-2 cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBatch(b.id)}
                        aria-label={`Delete batch ${b.title}`}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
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
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Registered Accounts</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Username</th>
                <th className="py-2.5 px-4 font-medium">Display Name</th>
                <th className="py-2.5 px-4 font-medium">Role</th>
                <th className="py-2.5 px-4 font-medium text-right">Batches</th>
                <th className="py-2.5 pl-4 font-medium">Registered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-4 font-mono text-slate-900">{u.username}</td>
                  <td className="py-2.5 px-4 text-slate-700">{u.display_name}</td>
                  <td className="py-2.5 px-4 text-xs font-medium text-slate-700">
                    {u.role === 'admin' ? 'Administrator' : 'Analyst'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {u.batch_count}
                  </td>
                  <td className="py-2.5 pl-4 text-xs font-mono text-slate-500">
                    {new Date(u.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
