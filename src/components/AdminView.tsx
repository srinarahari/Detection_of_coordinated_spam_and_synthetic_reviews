import { useEffect, useMemo, useState } from 'react';
import { FolderOpen, RefreshCw, Search, Shield, Trash2 } from 'lucide-react';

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
  currentUserId: number;
  onInspectBatch: (batchId: number) => void;
}

export function AdminView({ token, currentUserId, onInspectBatch }: AdminViewProps) {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [updatingRoleId, setUpdatingRoleId] = useState<number | null>(null);

  async function loadOverview(silent = false) {
    if (silent) setRefreshing(true);
    else setLoading(true);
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
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadOverview(false);
  }, [token]);

  async function handleDeleteBatch(batchId: number) {
    setActionError(null);
    setDeletingId(batchId);
    try {
      const res = await fetch(`/api/batches/${batchId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setActionError(json.error ?? 'Could not delete batch.');
        return;
      }
      await loadOverview(true);
    } catch {
      setActionError('Network error while deleting batch.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleToggleRole(userId: number, currentRole: 'analyst' | 'admin') {
    setActionError(null);
    setUpdatingRoleId(userId);
    const nextRole = currentRole === 'admin' ? 'analyst' : 'admin';
    try {
      const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: nextRole }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setActionError(json.error ?? 'Could not update user role.');
        return;
      }
      await loadOverview(true);
    } catch {
      setActionError('Network error while updating user role.');
    } finally {
      setUpdatingRoleId(null);
    }
  }

  const filteredBatches = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.batches;
    return data.batches.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.owner_username.toLowerCase().includes(q) ||
        b.owner_display_name.toLowerCase().includes(q) ||
        String(b.id).includes(q)
    );
  }, [data, searchQuery]);

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.display_name.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [data, searchQuery]);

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
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Administrator Audit Console</h1>
          <p className="text-sm text-slate-600">
            Audit all saved SQLite analysis batches, inspect detection details, and manage analyst or administrator roles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search batches or users..."
              className="pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 w-56"
            />
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadOverview(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {actionError}
        </div>
      )}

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
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-900">
            All Saved Analysis Batches ({filteredBatches.length})
          </h2>
        </div>
        {filteredBatches.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            {data.batches.length === 0
              ? 'No analysis batches saved yet.'
              : 'No saved batches match your search.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Batch</th>
                  <th className="py-2.5 px-4 font-medium">Source</th>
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
                {filteredBatches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4 font-medium text-slate-900">
                      <span className="font-mono text-xs text-slate-400 mr-1.5">#{b.id}</span>
                      {b.title}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      {b.source_type === 'demo_yelp' ? 'Demo Yelp CSV' : 'Uploaded CSV'}
                    </td>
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
                        disabled={deletingId === b.id}
                        onClick={() => void handleDeleteBatch(b.id)}
                        aria-label={`Delete batch ${b.title}`}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 rounded-md cursor-pointer"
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
        <h2 className="text-lg font-semibold text-slate-900">
          Registered Accounts ({filteredUsers.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Username</th>
                <th className="py-2.5 px-4 font-medium">Display Name</th>
                <th className="py-2.5 px-4 font-medium">Role</th>
                <th className="py-2.5 px-4 font-medium text-right">Batches</th>
                <th className="py-2.5 px-4 font-medium">Registered</th>
                <th className="py-2.5 pl-4 font-medium text-right">Role Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((u) => {
                const isSelf = u.id === currentUserId;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4 font-mono text-slate-900">
                      {u.username}
                      {isSelf && (
                        <span className="ml-2 text-[11px] font-sans text-teal-700">(You)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{u.display_name}</td>
                    <td
                      className={`py-2.5 px-4 text-xs font-medium ${
                        u.role === 'admin' ? 'text-teal-700' : 'text-slate-700'
                      }`}
                    >
                      {u.role === 'admin' ? 'Administrator' : 'Analyst'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {u.batch_count}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-mono text-slate-500">
                      {new Date(u.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 pl-4 text-right whitespace-nowrap">
                      {isSelf ? (
                        <span className="text-xs text-slate-400">Active Admin</span>
                      ) : (
                        <button
                          type="button"
                          disabled={updatingRoleId === u.id}
                          onClick={() => void handleToggleRole(u.id, u.role)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md cursor-pointer"
                        >
                          <Shield className="w-3 h-3 text-teal-700" />
                          <span>
                            {updatingRoleId === u.id
                              ? 'Updating...'
                              : u.role === 'admin'
                                ? 'Set Analyst'
                                : 'Make Admin'}
                          </span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
