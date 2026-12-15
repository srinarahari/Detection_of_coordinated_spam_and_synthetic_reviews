import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FolderOpen,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck
} from "lucide-react";

function HashCopyChip({ hash }) {
  const [copied, setCopied] = useState(false);
  async function handleCopy(e) {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(hash);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
    }
  }
  return <button
    type="button"
    onClick={(e) => void handleCopy(e)}
    title={`Copy full SHA-256: ${hash}`}
    className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700 hover:text-slate-950 cursor-pointer whitespace-nowrap"
  >
      <span>{hash.slice(0, 12)}…</span>
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" /> : <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
    </button>;
}

function NodeStatusDashboard({
  token,
  initialBatchId = null,
  onOpenBatch,
  onGoAnalyze,
  onGoAuth
}) {
  const [data, setData] = useState(null);
  const [selectedBatchId, setSelectedBatchId] = useState(initialBatchId);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [syncingRound, setSyncingRound] = useState(false);
  const [syncDatasetId, setSyncDatasetId] = useState("multi_domain");
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [expandedNode, setExpandedNode] = useState(null);

  useEffect(() => {
    setSelectedBatchId(initialBatchId);
  }, [initialBatchId]);

  const loadFederationStatus = useCallback(async (batchIdToLoad, silent = false) => {
    if (silent) setVerifying(true);
    else setLoading(true);
    setError(null);

    try {
      const qs = batchIdToLoad ? `?batchId=${encodeURIComponent(batchIdToLoad)}` : "";
      const headers = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`/api/federation/status${qs}`, { headers });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to load federated node status.");
        return;
      }
      setData(json);
      if (json.selectedBatchId !== null && json.selectedBatchId !== undefined) {
        setSelectedBatchId(json.selectedBatchId);
      }
    } catch {
      setError("Network error while loading federated node status.");
    } finally {
      setLoading(false);
      setVerifying(false);
    }
  }, [token]);

  useEffect(() => {
    void loadFederationStatus(initialBatchId, false);
  }, [loadFederationStatus, initialBatchId]);

  async function handleVerifyIntegrity() {
    setNotice(null);
    await loadFederationStatus(selectedBatchId, true);
    setNotice("SHA-256 weight checksums and FedAvg mathematical reconstruction re-verified.");
  }

  async function handleRunSyncRound() {
    if (!token) {
      onGoAuth?.();
      return;
    }
    setSyncingRound(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/federation/sync-round", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ datasetId: syncDatasetId })
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not execute federated sync round.");
        return;
      }
      setData(json);
      setSelectedBatchId(json.selectedBatchId);
      setExpandedNode(null);
      setNotice(
        `Synchronized Round #${json.activeRound?.roundNumber ?? ""} across ${json.summary?.activeClientsCount ?? 0} edge store clients.`
      );
    } catch {
      setError("Network error while executing federated sync round.");
    } finally {
      setSyncingRound(false);
    }
  }

  const activeRound = data?.activeRound ?? null;
  const rounds = data?.rounds ?? [];
  const summary = data?.summary ?? {
    totalRounds: 0,
    activeClientsCount: 0,
    totalClientsInRound: 0,
    roundSyncPercentage: 0,
    totalSamplesAcrossRounds: 0,
    verifiedRoundsCount: 0
  };

  const filteredClients = useMemo(() => {
    if (!activeRound) return [];
    const q = searchQuery.trim().toLowerCase();
    return activeRound.clients.filter((client) => {
      if (statusFilter === "synced" && client.syncStatus !== "Synchronized") return false;
      if (statusFilter === "divergent" && client.syncStatus !== "High Divergence") return false;
      if (!q) return true;
      return client.storeNode.toLowerCase().includes(q) || client.trainingMode.toLowerCase().includes(q) || client.weightsSha256.toLowerCase().includes(q);
    });
  }, [activeRound, searchQuery, statusFilter]);

  if (loading) {
    return <div className="space-y-6">
        <div className="h-10 w-80 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((idx) => <div key={idx} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />)}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>;
  }

  if (error) {
    return <div className="bg-white border border-red-200 rounded-xl p-6 space-y-3">
        <p className="text-sm font-semibold text-red-900">Unable to load Federated Node Status</p>
        <p className="text-sm text-red-800">{error}</p>
        <button
    type="button"
    onClick={() => void loadFederationStatus(selectedBatchId, false)}
    className="px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
  >
          Retry
        </button>
      </div>;
  }

  if (!activeRound) {
    return <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
        <h1 className="text-xl font-bold text-slate-900">No Federated Rounds Recorded Yet</h1>
        <p className="text-sm text-slate-600 max-w-lg mx-auto">
          Run your first CSV analysis or trigger a live multi-domain sync round to monitor active edge clients, FedAvg round progress, and cryptographic model weight integrity.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
    type="button"
    disabled={syncingRound}
    onClick={() => void handleRunSyncRound()}
    className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
  >
            <Play className="w-4 h-4" />
            <span>{syncingRound ? "Syncing Round..." : "Run Sample Federated Round"}</span>
          </button>
          {onGoAnalyze && <button
    type="button"
    onClick={onGoAnalyze}
    className="px-4 py-2 bg-white border border-slate-300 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
  >
              Open CSV Analyzer
            </button>}
        </div>
      </div>;
  }

  const maxDeltaInChart = Math.max(0.5, ...rounds.map((r) => r.avgDeltaNorm));

  return <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-500">
            {data?.isReferencePreview ? "Reference Federation Baseline · Sign in to monitor your saved SQLite rounds" : `Live SQLite Federation Telemetry · Last verified ${new Date(activeRound.integrity.verifiedAt).toLocaleTimeString()}`}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Federated Learning Node Status
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {rounds.length > 0 && <select
    aria-label="Select federated round"
    value={selectedBatchId ?? activeRound.batchId}
    onChange={(e) => {
      const nextId = Number(e.target.value);
      setExpandedNode(null);
      setNotice(null);
      void loadFederationStatus(nextId, true);
    }}
    className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 max-w-[260px]"
  >
              {rounds.slice().reverse().map((r) => <option key={r.batchId} value={r.batchId}>
                  Round #{r.roundNumber} · {r.title}
                </option>)}
            </select>}

          <button
    type="button"
    disabled={verifying}
    onClick={() => void handleVerifyIntegrity()}
    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
            <RefreshCw className={`w-3.5 h-3.5 ${verifying ? "animate-spin" : ""}`} />
            <span>{verifying ? "Verifying..." : "Verify Integrity"}</span>
          </button>

          {token ? <div className="flex items-center gap-1.5">
              <select
    aria-label="Choose dataset for new sync round"
    value={syncDatasetId}
    onChange={(e) => setSyncDatasetId(e.target.value)}
    className="px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
  >
                <option value="multi_domain">All-Category (5 Nodes)</option>
                <option value="restaurants">Restaurants (3 Nodes)</option>
                <option value="hotels">Hotels (3 Nodes)</option>
                <option value="movies">Movies (3 Nodes)</option>
                <option value="electronics">Electronics (3 Nodes)</option>
                <option value="clothing">Clothing (3 Nodes)</option>
              </select>
              <button
    type="button"
    disabled={syncingRound}
    onClick={() => void handleRunSyncRound()}
    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
                <Play className="w-3.5 h-3.5" />
                <span>{syncingRound ? "Syncing..." : "Sync New Round"}</span>
              </button>
            </div> : onGoAuth && <button
    type="button"
    onClick={onGoAuth}
    className="px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
              Sign In to Sync Rounds
            </button>}
        </div>
      </div>

      {notice && <div className="px-4 py-2.5 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-900 flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button
    type="button"
    onClick={() => setNotice(null)}
    className="text-teal-800 hover:text-teal-950 font-medium cursor-pointer"
  >
            Dismiss
          </button>
        </div>}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Active Edge Clients</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.activeClientsCount} / {summary.totalClientsInRound}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {activeRound.totalReviews} local records in Round #{activeRound.roundNumber}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Round Synchronization</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-teal-700 mt-1">
            {summary.roundSyncPercentage}%
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {summary.totalRounds} completed · {summary.totalSamplesAcrossRounds} samples
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Model Weights Integrity</p>
          <div className="flex items-center gap-2 mt-1">
            {activeRound.integrity.verified ? <>
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                <span className="text-xl font-bold text-emerald-700">Verified</span>
              </> : <>
                <ShieldAlert className="w-5 h-5 text-red-700 shrink-0" />
                <span className="text-xl font-bold text-red-700">Drift Alert</span>
              </>}
          </div>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            FedAvg drift {activeRound.integrity.maxReconstructionDrift.toFixed(5)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Global Model Fingerprint</p>
          <div className="mt-1.5">
            <HashCopyChip hash={activeRound.integrity.globalWeightsSha256} />
          </div>
          <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
            L2 norm {activeRound.integrity.globalWeightNorm.toFixed(4)} · {summary.verifiedRoundsCount}/{summary.totalRounds} rounds verified
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Round Synchronization Progress
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Round #{activeRound.roundNumber}: {activeRound.title} · Sample-weighted FedAvg aggregation across store partitions
              </p>
            </div>
            {token && !data?.isReferencePreview && onOpenBatch && <button
    type="button"
    onClick={() => onOpenBatch(activeRound.batchId)}
    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
  >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Inspect Graph</span>
              </button>}
          </div>

          <div className="space-y-3">
            {activeRound.clients.map((client) => <div key={client.storeNode} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-semibold text-slate-900 truncate">
                      {client.storeNode}
                    </span>
                    <span className="text-slate-500 font-mono tabular-nums whitespace-nowrap">
                      {client.localEpochsCompleted}/{client.totalLocalEpochs} epochs
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-slate-700 whitespace-nowrap shrink-0">
                    {client.localReviewCount} rows ({client.sampleShare}%) · Δ {client.weightDeltaNorm.toFixed(3)}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-sm overflow-hidden flex">
                  <div
    className={`h-full transition-all duration-200 ${client.syncStatus === "Synchronized" ? "bg-teal-700" : "bg-amber-600"}`}
    style={{ width: `${Math.max(8, client.sampleShare)}%` }}
    title={`${client.storeNode}: ${client.sampleShare}% contribution share`}
  />
                </div>
              </div>)}
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-800">
                Cross-Round Convergence Trajectory (Avg Weight Δ Norm)
              </p>
              <span className="text-[11px] font-mono text-slate-500">
                Click any round bar to inspect
              </span>
            </div>

            <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
              {rounds.map((r) => {
    const isCurrent = r.batchId === activeRound.batchId;
    const barPct = Math.min(100, Math.round(r.avgDeltaNorm / maxDeltaInChart * 100));
    return <button
      key={r.batchId}
      type="button"
      onClick={() => {
        setExpandedNode(null);
        void loadFederationStatus(r.batchId, true);
      }}
      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${isCurrent ? "border-teal-600 bg-teal-50/40" : "border-slate-200 bg-slate-50/60 hover:bg-slate-100/70"}`}
    >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-slate-900 truncate">
                        <span className="font-mono text-slate-500 mr-1.5">R{r.roundNumber}</span>
                        {r.title}
                      </span>
                      <span className="font-mono tabular-nums text-slate-700 whitespace-nowrap shrink-0">
                        {r.nodeCount} nodes · Δ {r.avgDeltaNorm.toFixed(3)} · {r.integrityVerified ? "SHA-OK" : "Drift"}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200/70 rounded-sm overflow-hidden mt-1.5">
                      <div
      className={`h-full ${isCurrent ? "bg-teal-700" : "bg-slate-700"}`}
      style={{ width: `${Math.max(6, barPct)}%` }}
    />
                    </div>
                  </button>;
  })}
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Model Weights Integrity Ledger
            </h2>
            <p className="text-xs text-slate-600">
              Cryptographic SHA-256 verification and mathematical FedAvg reconstruction audit for Round #{activeRound.roundNumber}.
            </p>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-700">
                {activeRound.integrity.maxReconstructionDrift <= activeRound.integrity.driftThreshold ? <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />}
                <span>FedAvg Reconstruction Match</span>
              </div>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {activeRound.integrity.maxReconstructionDrift <= activeRound.integrity.driftThreshold ? "Pass" : "Mismatch"} (drift {activeRound.integrity.maxReconstructionDrift.toFixed(5)})
              </span>
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-700">
                {activeRound.integrity.allWeightsFinite ? <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />}
                <span>Finite Parameter Check</span>
              </div>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {activeRound.integrity.allWeightsFinite ? "Pass · 0 NaN/Inf" : "Invalid Parameter"}
              </span>
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-700">
                {activeRound.integrity.boundedUpdates ? <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />}
                <span>Poisoning Delta-Norm Bound</span>
              </div>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                max Δ {activeRound.integrity.maxClientDeltaNorm.toFixed(3)} / {activeRound.integrity.deltaBoundThreshold.toFixed(1)}
              </span>
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-slate-50/70">
              <span className="text-slate-600">Stored Global SHA-256</span>
              <HashCopyChip hash={activeRound.integrity.globalWeightsSha256} />
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-slate-50/70">
              <span className="text-slate-600">Recomputed FedAvg SHA-256</span>
              <HashCopyChip hash={activeRound.integrity.reconstructedGlobalSha256} />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">Aggregated Global Weights</span>
              <span className="font-mono tabular-nums text-slate-600">
                Bias: {activeRound.globalWeights.bias.toFixed(4)}
              </span>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
              {activeRound.globalWeights.featureNames.map((name, idx) => {
    const storedVal = activeRound.globalWeights.weights[idx] ?? 0;
    const reconVal = activeRound.integrity.reconstructedGlobal.weights[idx] ?? 0;
    return <div key={name} className="px-3 py-2 flex items-center justify-between gap-3">
                    <span className="text-slate-700 truncate">{name}</span>
                    <span className="font-mono tabular-nums text-slate-900 whitespace-nowrap shrink-0">
                      {storedVal.toFixed(4)}
                      <span className="text-slate-400 ml-1.5">
                        (recon {reconVal.toFixed(4)})
                      </span>
                    </span>
                  </div>;
  })}
            </div>
          </div>
        </section>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Active Edge Clients ({filteredClients.length})
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Select any store node to inspect its local weight vector against the global FedAvg model.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
    type="text"
    value={searchQuery}
    onChange={(e) => setSearchQuery(e.target.value)}
    placeholder="Search node or SHA-256..."
    className="pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 w-52"
  />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {[
    ["all", "All Nodes"],
    ["synced", "Synchronized"],
    ["divergent", "High Divergence"]
  ].map(([key, label]) => <button
    key={key}
    type="button"
    onClick={() => setStatusFilter(key)}
    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${statusFilter === key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
  >
                  {label}
                </button>)}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-3 font-medium">Edge Client</th>
                <th className="py-2.5 px-3 font-medium">Sync Status</th>
                <th className="py-2.5 px-3 font-medium text-right">Samples (Share)</th>
                <th className="py-2.5 px-3 font-medium text-right">Flagged</th>
                <th className="py-2.5 px-3 font-medium text-right">Weight Δ Norm</th>
                <th className="py-2.5 px-3 font-medium text-right">Global Cosine</th>
                <th className="py-2.5 px-3 font-medium">Local SHA-256</th>
                <th className="py-2.5 pl-3 font-medium text-right">Weights</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredClients.map((client) => {
    const isExpanded = expandedNode === client.storeNode;
    return <Fragment key={client.storeNode}>
                    <tr
      onClick={() => setExpandedNode(isExpanded ? null : client.storeNode)}
      className={`hover:bg-slate-50/80 cursor-pointer ${isExpanded ? "bg-slate-50" : ""}`}
    >
                      <td className="py-2.5 pr-3">
                        <p className="font-mono text-xs font-semibold text-slate-900">
                          {client.storeNode}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {client.trainingMode === "supervised_csv_labels" ? "Supervised local update" : "Graph-consensus update"}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        {client.syncStatus === "Synchronized" ? <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Synchronized</span>
                          </span> : <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>High Divergence</span>
                          </span>}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-900">
                        {client.localReviewCount} ({client.sampleShare}%)
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-red-700 font-semibold">
                        {client.localFlaggedCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-900">
                        {client.weightDeltaNorm.toFixed(4)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-900">
                        {client.cosineAlignmentWithGlobal.toFixed(4)}
                      </td>
                      <td className="py-2.5 px-3">
                        <HashCopyChip hash={client.weightsSha256} />
                      </td>
                      <td className="py-2.5 pl-3 text-right text-slate-500">
                        {isExpanded ? <ChevronUp className="w-4 h-4 inline" /> : <ChevronDown className="w-4 h-4 inline" />}
                      </td>
                    </tr>

                    {isExpanded && <tr key={`${client.storeNode}-detail`} className="bg-slate-50/70">
                        <td colSpan={8} className="px-4 py-4">
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-900">
                                {client.storeNode} Local Weight Vector vs. Global FedAvg
                              </span>
                              <span className="font-mono tabular-nums text-slate-600">
                                Local Bias: {client.localWeights.bias.toFixed(4)} · Local Norm: {client.localWeightNorm.toFixed(4)} · Avg Burst: {client.avgBurstScore.toFixed(3)} · Avg Sim: {client.avgSimilarity.toFixed(3)}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                              {activeRound.globalWeights.featureNames.map((fname, idx) => {
      const localW = client.localWeights.weights[idx] ?? 0;
      const globalW = activeRound.globalWeights.weights[idx] ?? 0;
      const diff = localW - globalW;
      return <div key={fname} className="p-2.5 bg-white border border-slate-200 rounded-lg text-xs">
                                    <p className="text-slate-600 truncate" title={fname}>
                                      {fname}
                                    </p>
                                    <p className="font-mono tabular-nums font-semibold text-slate-900 mt-1">
                                      {localW.toFixed(4)}
                                    </p>
                                    <p className="font-mono tabular-nums text-[11px] text-slate-500">
                                      Δ vs global: {diff >= 0 ? "+" : ""}{diff.toFixed(4)}
                                    </p>
                                  </div>;
    })}
                            </div>
                          </div>
                        </td>
                      </tr>}
                  </Fragment>;
  })}
            </tbody>
          </table>
        </div>

        {filteredClients.length === 0 && <div className="py-8 text-center space-y-2 border-t border-slate-100">
            <p className="text-sm text-slate-600">No edge clients match your current filter.</p>
            <button
    type="button"
    onClick={() => {
      setSearchQuery("");
      setStatusFilter("all");
    }}
    className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50 cursor-pointer"
  >
              Reset Filter
            </button>
          </div>}
      </section>
    </div>;
}

export {
  NodeStatusDashboard
};
