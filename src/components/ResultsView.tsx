import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Download, MessageSquare, Search, SlidersHorizontal } from 'lucide-react';
import type { AnalyzedReview, DetectionBatchResult } from '../types';
import { BurstTimeline } from './BurstTimeline';
import { GraphExplorer } from './GraphExplorer';
import { ReviewSimulator } from './ReviewSimulator';

interface ResultsViewProps {
  batch: DetectionBatchResult;
  token: string;
  onNewAnalysis: () => void;
  onFocusedReviewChange?: (reviewId: string | null) => void;
  onThresholdChange?: (threshold: number) => void;
  onAskAssistant?: (prompt: string, reviewId?: string) => void;
}

type ResultsSubTab = 'graph' | 'inspector' | 'fedavg' | 'simulator';

export function ResultsView({
  batch,
  token,
  onNewAnalysis,
  onFocusedReviewChange,
  onThresholdChange,
  onAskAssistant,
}: ResultsViewProps) {
  const [subTab, setSubTab] = useState<ResultsSubTab>('graph');
  const [highThreshold, setHighThreshold] = useState<number>(0.68);
  const [riskFilter, setRiskFilter] = useState<
    'all' | 'High Risk' | 'Medium Risk' | 'Low Risk' | 'clustered'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedReviewId, setExpandedReviewId] = useState<string | null>(
    batch.reviews[0]?.reviewId ?? null
  );

  function selectExpandedReview(nextId: string | null) {
    setExpandedReviewId(nextId);
    onFocusedReviewChange?.(nextId);
  }

  const mediumThreshold = Math.min(0.4, highThreshold - 0.1);

  const classifyWithThreshold = (score: number): AnalyzedReview['riskLevel'] => {
    if (score >= highThreshold) return 'High Risk';
    if (score >= mediumThreshold) return 'Medium Risk';
    return 'Low Risk';
  };

  const dynamicStats = useMemo(() => {
    let high = 0;
    let medium = 0;
    let low = 0;
    let tp = 0;
    let fp = 0;
    let tn = 0;
    let fn = 0;
    let labeled = 0;

    for (const r of batch.reviews) {
      const level = classifyWithThreshold(r.riskScore);
      if (level === 'High Risk') high += 1;
      else if (level === 'Medium Risk') medium += 1;
      else low += 1;

      if (r.groundTruthLabel !== null) {
        labeled += 1;
        const predPos = r.riskScore >= highThreshold;
        const actualPos = r.groundTruthLabel === 1;
        if (predPos && actualPos) tp += 1;
        else if (predPos && !actualPos) fp += 1;
        else if (!predPos && !actualPos) tn += 1;
        else fn += 1;
      }
    }

    const evaluation =
      labeled > 0
        ? {
            labeledCount: labeled,
            truePositives: tp,
            falsePositives: fp,
            trueNegatives: tn,
            falseNegatives: fn,
            accuracy: (tp + tn) / labeled,
            precision: tp + fp > 0 ? tp / (tp + fp) : 0,
            recall: tp + fn > 0 ? tp / (tp + fn) : 0,
          }
        : null;

    return { high, medium, low, evaluation };
  }, [batch.reviews, highThreshold, mediumThreshold]);

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return batch.reviews.filter((r) => {
      const dynamicLevel = classifyWithThreshold(r.riskScore);
      if (riskFilter === 'clustered' && r.clusterId === null) return false;
      if (
        riskFilter !== 'all' &&
        riskFilter !== 'clustered' &&
        dynamicLevel !== riskFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.reviewId.toLowerCase().includes(q) ||
        r.reviewerId.toLowerCase().includes(q) ||
        r.productId.toLowerCase().includes(q) ||
        r.storeNode.toLowerCase().includes(q) ||
        r.reviewText.toLowerCase().includes(q)
      );
    });
  }, [batch.reviews, riskFilter, searchQuery, highThreshold, mediumThreshold]);

  function riskTextClass(level: AnalyzedReview['riskLevel']) {
    if (level === 'High Risk') return 'text-red-700 font-semibold';
    if (level === 'Medium Risk') return 'text-amber-700 font-semibold';
    return 'text-emerald-700 font-medium';
  }

  function handleExportCsv() {
    const escapeCell = (val: string | number | null) => {
      const str = val === null ? '' : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };
    const header = [
      'review_id',
      'reviewer_id',
      'product_id',
      'store_node',
      'rating',
      'timestamp',
      'risk_score',
      'risk_level',
      'cluster_id',
      'burst_window_count',
      'max_tfidf_similarity',
      'explanation',
    ].join(',');
    const rows = filteredReviews.map((r) =>
      [
        escapeCell(r.reviewId),
        escapeCell(r.reviewerId),
        escapeCell(r.productId),
        escapeCell(r.storeNode),
        escapeCell(r.rating),
        escapeCell(r.timestamp),
        escapeCell(r.riskScore.toFixed(4)),
        escapeCell(classifyWithThreshold(r.riskScore)),
        escapeCell(r.clusterId),
        escapeCell(r.burstWindowCount),
        escapeCell(r.maxTfidfSimilarity.toFixed(4)),
        escapeCell(r.plainReasons.join(' | ')),
      ].join(',')
    );
    const csvContent = [header, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fedreview_batch_${batch.batchId}_results.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleJumpToReview(reviewId: string) {
    selectExpandedReview(reviewId);
    setSubTab('inspector');
  }

  function handleFilterByEntity(entityLabel: string) {
    setSearchQuery(entityLabel);
    setRiskFilter('all');
    setSubTab('inspector');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-500 font-mono">
            {batch.sourceType === 'demo_yelp'
              ? 'Demonstration Yelp Dataset'
              : 'Uploaded CSV Batch'}{' '}
            · Batch #{batch.batchId} · {new Date(batch.createdAt).toLocaleString()}
          </p>
          <h1 className="text-2xl font-bold text-slate-900">{batch.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {onAskAssistant && (
            <button
              type="button"
              onClick={() =>
                onAskAssistant(
                  `Summarize the key findings, top coordinated clusters, and store node signals in Batch #${batch.batchId}.`
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Ask AI About Batch</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Results CSV</span>
          </button>
          <button
            type="button"
            onClick={onNewAnalysis}
            className="px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Analyze Another CSV
          </button>
        </div>
      </div>

      <section className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total Reviews</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {batch.totalReviews}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">
            High Risk (≥ {(highThreshold * 100).toFixed(0)}%)
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1">
            {dynamicStats.high}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Medium Risk</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {dynamicStats.medium}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Federated Store Nodes</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {batch.nodeCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Coordinated Clusters</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {batch.clusterCount}
          </p>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              ['graph', 'Graph & Timeline'],
              ['inspector', `Review Inspector (${filteredReviews.length})`],
              ['fedavg', 'FedAvg & Metrics'],
              ['simulator', 'What-If Simulator'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <SlidersHorizontal className="w-4 h-4 text-slate-500 shrink-0" />
          <label
            htmlFor="threshold-slider"
            className="text-xs font-medium text-slate-700 whitespace-nowrap"
          >
            Risk Threshold:
          </label>
          <input
            id="threshold-slider"
            type="range"
            min={0.35}
            max={0.85}
            step={0.01}
            value={highThreshold}
            onChange={(e) => {
              const val = Number(e.target.value);
              setHighThreshold(val);
              onThresholdChange?.(val);
            }}
            className="w-32 accent-teal-700 cursor-pointer"
          />
          <span className="text-xs font-mono font-semibold text-slate-900 w-12 text-right tabular-nums">
            {(highThreshold * 100).toFixed(0)}%
          </span>
        </div>
      </section>

      {subTab === 'graph' && (
        <div className="space-y-6">
          <BurstTimeline
            reviews={batch.reviews}
            highThreshold={highThreshold}
            selectedReviewId={expandedReviewId}
            onSelectReview={handleJumpToReview}
          />
          <GraphExplorer
            nodes={batch.graph.nodes}
            edges={batch.graph.edges}
            onFilterByEntity={handleFilterByEntity}
          />
        </div>
      )}

      {subTab === 'fedavg' && (
        <div className="space-y-6">
          {dynamicStats.evaluation && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Interactive Ground-Truth Evaluation (At {(highThreshold * 100).toFixed(0)}% Threshold)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Recalculated live on the {dynamicStats.evaluation.labeledCount} labeled rows present in this CSV as you adjust the threshold slider.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Accuracy</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {(dynamicStats.evaluation.accuracy * 100).toFixed(1)}%
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Precision</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {(dynamicStats.evaluation.precision * 100).toFixed(1)}%
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Recall</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {(dynamicStats.evaluation.recall * 100).toFixed(1)}%
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">True Positives</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {dynamicStats.evaluation.truePositives}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">True Negatives</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {dynamicStats.evaluation.trueNegatives}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">False Positives</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {dynamicStats.evaluation.falsePositives}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">False Negatives</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {dynamicStats.evaluation.falseNegatives}
                  </span>
                </div>
              </div>
            </section>
          )}

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-slate-900">
                Federated Averaging (FedAvg) Store Node Breakdown
              </h2>
              <p className="text-xs text-slate-600">
                Each store node updates local Logistic Regression weights strictly on its own partition. The central coordinator averages only parameter vectors—raw review text is never pooled across nodes during local training.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-4 font-medium">Store Node</th>
                    <th className="py-2.5 px-4 font-medium text-right">Local Reviews</th>
                    <th className="py-2.5 px-4 font-medium text-right">High-Risk Flagged</th>
                    <th className="py-2.5 px-4 font-medium text-right">Avg Burst</th>
                    <th className="py-2.5 px-4 font-medium text-right">Avg TF-IDF Sim</th>
                    <th className="py-2.5 px-4 font-medium text-right">Weight Delta Norm</th>
                    <th className="py-2.5 pl-4 font-medium">Local Update Mode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {batch.federatedNodes.map((node) => (
                    <tr key={node.storeNode} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-4 font-mono font-medium text-slate-900">
                        {node.storeNode}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {node.localReviewCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-red-700 font-medium">
                        {node.localFlaggedCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {node.avgBurstScore.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {node.avgSimilarity.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {node.weightDeltaNorm.toFixed(4)}
                      </td>
                      <td className="py-2.5 pl-4 text-xs text-slate-600">
                        {node.trainingMode === 'supervised_csv_labels'
                          ? 'Supervised (CSV labels)'
                          : 'Graph-Consensus Calibration'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-700 mb-2">
                Global FedAvg Aggregated Weights (Bias:{' '}
                <span className="font-mono">{batch.globalWeights.bias.toFixed(3)}</span>)
              </p>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {batch.globalWeights.featureNames.map((name, idx) => (
                  <div key={name} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <p className="text-xs text-slate-600 truncate" title={name}>
                      {name}
                    </p>
                    <p className="text-sm font-mono font-semibold text-slate-900 mt-0.5">
                      {batch.globalWeights.weights[idx]?.toFixed(3)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {subTab === 'simulator' && <ReviewSimulator batch={batch} token={token} />}

      {subTab === 'inspector' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Explainable Review Signals ({filteredReviews.length})
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Select any review row to inspect plain-English reasoning and weighted feature contribution bars.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, reviewer, product, text..."
                  className="pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 w-56"
                />
              </div>

              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Clear search
                </button>
              )}

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['all', 'High Risk', 'Medium Risk', 'Low Risk', 'clustered'] as const).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setRiskFilter(tab)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        riskFilter === tab
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab === 'all' ? 'All' : tab === 'clustered' ? 'Clustered' : tab}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          {expandedReviewId && (() => {
            const active =
              filteredReviews.find((r) => r.reviewId === expandedReviewId) ??
              batch.reviews.find((r) => r.reviewId === expandedReviewId);
            if (!active) return null;
            const dynamicLevel = classifyWithThreshold(active.riskScore);
            const maxContrib = Math.max(
              1,
              ...active.contributions.map((c) => Math.abs(c.contribution))
            );

            return (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-6 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      {active.reviewId} · Reviewer {active.reviewerId} · Target {active.productId} · Rating {active.rating}/5 · {new Date(active.timestamp).toLocaleString()}
                    </p>
                    <h3 className="text-base font-semibold text-slate-900 mt-1">
                      Explainable Signal Breakdown —{' '}
                      <span className={riskTextClass(dynamicLevel)}>
                        {dynamicLevel} ({(active.riskScore * 100).toFixed(1)}%)
                      </span>
                    </h3>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {active.groundTruthLabel !== null && (
                      <span className="text-xs font-mono text-slate-600">
                        CSV Ground Truth: {active.groundTruthLabel === 1 ? 'Spam (1)' : 'Genuine (0)'}
                      </span>
                    )}
                    {onAskAssistant && (
                      <button
                        type="button"
                        onClick={() =>
                          onAskAssistant(
                            `Explain in detail why review ${active.reviewId} received a ${(active.riskScore * 100).toFixed(1)}% risk score and what its strongest signals mean.`,
                            active.reviewId
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-teal-700" />
                        <span>Explain with AI</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700">Review Text</p>
                  <p className="text-sm text-slate-800 bg-white border border-slate-200 rounded-md p-3.5">
                    {active.reviewText}
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Human-Readable Detection Signals
                    </p>
                    <ul className="list-disc list-inside space-y-1.5 text-sm text-slate-700">
                      {active.plainReasons.map((reason, idx) => (
                        <li key={idx}>{reason}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Logistic Regression Feature Contributions (Value × Weight)
                    </p>
                    <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-100 text-xs">
                      {active.contributions.map((c) => {
                        const pct = Math.min(100, Math.round((c.contribution / maxContrib) * 100));
                        return (
                          <div key={c.featureKey} className="px-3 py-2 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-700">{c.label}</span>
                              <span className="font-mono tabular-nums text-slate-900">
                                {c.normalizedValue.toFixed(2)} × {c.weight.toFixed(2)} ={' '}
                                <strong
                                  className={
                                    c.contribution >= 0.4 ? 'text-red-700' : 'text-slate-900'
                                  }
                                >
                                  +{c.contribution.toFixed(3)}
                                </strong>
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full transition-all duration-200 ${
                                  c.contribution >= 0.4 ? 'bg-red-600' : 'bg-teal-700'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">Review</th>
                  <th className="py-2.5 px-3 font-medium">Reviewer / Product</th>
                  <th className="py-2.5 px-3 font-medium">Store Node</th>
                  <th className="py-2.5 px-3 font-medium text-right">Risk Score</th>
                  <th className="py-2.5 px-3 font-medium">Classification</th>
                  <th className="py-2.5 px-3 font-medium text-right">Cluster</th>
                  <th className="py-2.5 px-3 font-medium text-right">TF-IDF Sim</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReviews.map((r) => {
                  const isOpen = expandedReviewId === r.reviewId;
                  const dynamicLevel = classifyWithThreshold(r.riskScore);
                  return (
                    <tr
                      key={r.reviewId}
                      onClick={() =>
                        selectExpandedReview(
                          expandedReviewId === r.reviewId ? null : r.reviewId
                        )
                      }
                      className={`hover:bg-slate-50/80 cursor-pointer ${
                        isOpen ? 'bg-slate-50' : ''
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-mono text-xs text-slate-900">
                        {r.reviewId}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-700 font-mono">
                        {r.reviewerId} → {r.productId}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 font-mono">
                        {r.storeNode}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {(r.riskScore * 100).toFixed(1)}%
                      </td>
                      <td className={`py-2.5 px-3 text-xs ${riskTextClass(dynamicLevel)}`}>
                        {dynamicLevel}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-700">
                        {r.clusterId ? `#${r.clusterId} (${r.clusterSize})` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                        {r.maxTfidfSimilarity.toFixed(2)}
                      </td>
                      <td className="py-2.5 pl-3 text-right text-slate-500">
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 inline" />
                        ) : (
                          <ChevronDown className="w-4 h-4 inline" />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
