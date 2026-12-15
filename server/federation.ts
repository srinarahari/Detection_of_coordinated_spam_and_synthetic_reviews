import crypto from 'node:crypto';
import { runFederatedDetection, type FederatedNodeSummary } from './algorithms.ts';
import type { AuthUser } from './auth.ts';
import { validateAndParseYelpCsv } from './csvParser.ts';
import { db } from './db.ts';
import { getSampleDataset } from './sampleYelpData.ts';

export interface StoredWeightsVector {
  bias: number;
  weights: number[];
  featureNames?: string[];
}

export interface EdgeClientTelemetry {
  storeNode: string;
  localReviewCount: number;
  sampleShare: number;
  localFlaggedCount: number;
  avgBurstScore: number;
  avgSimilarity: number;
  weightDeltaNorm: number;
  localEpochsCompleted: number;
  totalLocalEpochs: number;
  trainingMode: 'supervised_csv_labels' | 'graph_consensus_calibration';
  cosineAlignmentWithGlobal: number;
  localWeightNorm: number;
  syncStatus: 'Synchronized' | 'High Divergence';
  weightsSha256: string;
  shortHash: string;
  localWeights: {
    bias: number;
    weights: number[];
  };
}

export interface RoundProgressItem {
  roundNumber: number;
  batchId: number;
  title: string;
  sourceType: string;
  createdAt: string;
  ownerUsername: string;
  totalReviews: number;
  flaggedCount: number;
  nodeCount: number;
  clusterCount: number;
  avgDeltaNorm: number;
  globalWeightNorm: number;
  globalWeightsSha256: string;
  shortHash: string;
  integrityVerified: boolean;
  maxReconstructionDrift: number;
  accuracy: number | null;
}

export interface WeightsIntegrityReport {
  verified: boolean;
  verifiedAt: string;
  globalWeightsSha256: string;
  reconstructedGlobalSha256: string;
  shortGlobalHash: string;
  globalBias: number;
  globalWeightNorm: number;
  maxReconstructionDrift: number;
  allWeightsFinite: boolean;
  boundedUpdates: boolean;
  maxClientDeltaNorm: number;
  driftThreshold: number;
  deltaBoundThreshold: number;
  reconstructedGlobal: {
    bias: number;
    weights: number[];
  };
}

export interface FederationStatusResponse {
  isReferencePreview: boolean;
  viewerRole: 'guest' | 'analyst' | 'admin';
  verifiedAt: string;
  selectedBatchId: number | null;
  summary: {
    totalRounds: number;
    activeClientsCount: number;
    totalClientsInRound: number;
    roundSyncPercentage: number;
    totalSamplesAcrossRounds: number;
    verifiedRoundsCount: number;
  };
  rounds: RoundProgressItem[];
  activeRound: {
    roundNumber: number;
    batchId: number;
    title: string;
    sourceType: string;
    createdAt: string;
    totalReviews: number;
    flaggedCount: number;
    mediumCount: number;
    lowCount: number;
    clusterCount: number;
    globalWeights: {
      bias: number;
      weights: number[];
      featureNames: string[];
    };
    integrity: WeightsIntegrityReport;
    clients: EdgeClientTelemetry[];
  } | null;
  error?: { status: number; message: string };
}

const DEFAULT_FEATURE_NAMES = [
  'Synchronized Burst Activity',
  'Co-Review Cluster Membership',
  'TF-IDF Cross-Review Similarity',
  'Synthetic Template & Low Diversity',
  'Polarized Rating Alignment',
  'Rapid Reviewer Velocity',
];

const DRIFT_TOLERANCE = 0.002;
const DELTA_BOUND_THRESHOLD = 3.5;
const DIVERGENCE_DELTA_THRESHOLD = 1.6;

function round4(val: number): number {
  return Number((Number.isFinite(val) ? val : 0).toFixed(4));
}

export function computeWeightsSha256(bias: number, weights: number[]): string {
  const canonical = JSON.stringify({
    bias: round4(bias),
    weights: weights.map((w) => round4(w)),
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function vectorNorm(weights: number[]): number {
  const sumSq = weights.reduce((acc, w) => acc + w * w, 0);
  return Number(Math.sqrt(sumSq).toFixed(4));
}

function vectorCosine(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom <= 1e-9) return 1;
  return Number(Math.max(-1, Math.min(1, dot / denom)).toFixed(4));
}

function evaluateRoundIntegrityAndClients(
  totalReviews: number,
  globalWeights: StoredWeightsVector,
  nodes: FederatedNodeSummary[],
  verifiedAt: string
): {
  integrity: WeightsIntegrityReport;
  clients: EdgeClientTelemetry[];
} {
  const safeTotal = Math.max(
    1,
    nodes.reduce((acc, n) => acc + n.localReviewCount, 0) || totalReviews
  );

  let reconBias = 0;
  const weightLen = globalWeights.weights.length || 6;
  const reconWeights = new Array<number>(weightLen).fill(0);

  let allFinite =
    Number.isFinite(globalWeights.bias) &&
    globalWeights.weights.every((w) => Number.isFinite(w));
  let maxClientDelta = 0;

  for (const node of nodes) {
    const share = node.localReviewCount / safeTotal;
    reconBias += share * node.localWeights.bias;
    for (let j = 0; j < weightLen; j += 1) {
      const val = node.localWeights.weights[j] ?? 0;
      if (!Number.isFinite(val)) allFinite = false;
      reconWeights[j] += share * val;
    }
    if (!Number.isFinite(node.localWeights.bias)) allFinite = false;
    if (node.weightDeltaNorm > maxClientDelta) {
      maxClientDelta = node.weightDeltaNorm;
    }
  }

  const roundedReconBias = round4(reconBias);
  const roundedReconWeights = reconWeights.map((w) => round4(w));

  let maxDrift = Math.abs(round4(globalWeights.bias) - roundedReconBias);
  for (let j = 0; j < weightLen; j += 1) {
    const drift = Math.abs(round4(globalWeights.weights[j] ?? 0) - roundedReconWeights[j]);
    if (drift > maxDrift) maxDrift = drift;
  }
  maxDrift = Number(maxDrift.toFixed(5));

  const globalSha256 = computeWeightsSha256(globalWeights.bias, globalWeights.weights);
  const reconstructedSha256 = computeWeightsSha256(roundedReconBias, roundedReconWeights);
  const boundedUpdates = maxClientDelta <= DELTA_BOUND_THRESHOLD;
  const verified = allFinite && maxDrift <= DRIFT_TOLERANCE && boundedUpdates;

  const clients: EdgeClientTelemetry[] = nodes.map((node) => {
    const sha = computeWeightsSha256(node.localWeights.bias, node.localWeights.weights);
    const alignment = vectorCosine(node.localWeights.weights, globalWeights.weights);
    const highDivergence =
      node.weightDeltaNorm > DIVERGENCE_DELTA_THRESHOLD || alignment < 0.72;

    return {
      storeNode: node.storeNode,
      localReviewCount: node.localReviewCount,
      sampleShare: Number(((node.localReviewCount / safeTotal) * 100).toFixed(1)),
      localFlaggedCount: node.localFlaggedCount,
      avgBurstScore: node.avgBurstScore,
      avgSimilarity: node.avgSimilarity,
      weightDeltaNorm: node.weightDeltaNorm,
      localEpochsCompleted: 18,
      totalLocalEpochs: 18,
      trainingMode: node.trainingMode,
      cosineAlignmentWithGlobal: alignment,
      localWeightNorm: vectorNorm(node.localWeights.weights),
      syncStatus: highDivergence ? 'High Divergence' : 'Synchronized',
      weightsSha256: sha,
      shortHash: sha.slice(0, 12),
      localWeights: node.localWeights,
    };
  });

  return {
    integrity: {
      verified,
      verifiedAt,
      globalWeightsSha256: globalSha256,
      reconstructedGlobalSha256: reconstructedSha256,
      shortGlobalHash: globalSha256.slice(0, 12),
      globalBias: round4(globalWeights.bias),
      globalWeightNorm: vectorNorm(globalWeights.weights),
      maxReconstructionDrift: maxDrift,
      allWeightsFinite: allFinite,
      boundedUpdates,
      maxClientDeltaNorm: Number(maxClientDelta.toFixed(4)),
      driftThreshold: DRIFT_TOLERANCE,
      deltaBoundThreshold: DELTA_BOUND_THRESHOLD,
      reconstructedGlobal: {
        bias: roundedReconBias,
        weights: roundedReconWeights,
      },
    },
    clients,
  };
}

function buildReferencePreviewStatus(
  requestedBatchId: number | null,
  verifiedAt: string
): FederationStatusResponse {
  const sampleConfigs = [
    { id: 'restaurants', syntheticId: 1, title: 'Round 1 · Restaurants & Dining Baseline', timeOffsetMs: -3600_000 },
    { id: 'electronics', syntheticId: 2, title: 'Round 2 · Electronics & Tech Edge Nodes', timeOffsetMs: -1800_000 },
    { id: 'multi_domain', syntheticId: 3, title: 'Round 3 · Multi-Domain Cross-Store FedAvg', timeOffsetMs: -60_000 },
  ];

  const baseNow = Date.now();
  const evaluated = sampleConfigs.map((cfg, idx) => {
    const ds = getSampleDataset(cfg.id);
    const parsed = validateAndParseYelpCsv(ds.csvText);
    const rows = parsed.ok ? parsed.rows : [];
    const res = runFederatedDetection(rows);
    const { integrity, clients } = evaluateRoundIntegrityAndClients(
      res.totalReviews,
      res.globalWeights,
      res.federatedNodes,
      verifiedAt
    );

    const avgDelta =
      clients.reduce((acc, c) => acc + c.weightDeltaNorm, 0) / Math.max(1, clients.length);

    return {
      roundNumber: idx + 1,
      batchId: cfg.syntheticId,
      title: cfg.title,
      sourceType: 'demo_yelp',
      createdAt: new Date(baseNow + cfg.timeOffsetMs).toISOString(),
      ownerUsername: 'reference_baseline',
      res,
      integrity,
      clients,
      avgDelta: Number(avgDelta.toFixed(4)),
    };
  });

  const rounds: RoundProgressItem[] = evaluated.map((item) => ({
    roundNumber: item.roundNumber,
    batchId: item.batchId,
    title: item.title,
    sourceType: item.sourceType,
    createdAt: item.createdAt,
    ownerUsername: item.ownerUsername,
    totalReviews: item.res.totalReviews,
    flaggedCount: item.res.flaggedCount,
    nodeCount: item.res.nodeCount,
    clusterCount: item.res.clusterCount,
    avgDeltaNorm: item.avgDelta,
    globalWeightNorm: item.integrity.globalWeightNorm,
    globalWeightsSha256: item.integrity.globalWeightsSha256,
    shortHash: item.integrity.shortGlobalHash,
    integrityVerified: item.integrity.verified,
    maxReconstructionDrift: item.integrity.maxReconstructionDrift,
    accuracy: item.res.evaluation ? item.res.evaluation.accuracy : null,
  }));

  const selected =
    (requestedBatchId
      ? evaluated.find((e) => e.batchId === requestedBatchId)
      : undefined) ?? evaluated[evaluated.length - 1];

  const totalSamples = rounds.reduce((acc, r) => acc + r.totalReviews, 0);
  const verifiedCount = rounds.filter((r) => r.integrityVerified).length;

  return {
    isReferencePreview: true,
    viewerRole: 'guest',
    verifiedAt,
    selectedBatchId: selected.batchId,
    summary: {
      totalRounds: rounds.length,
      activeClientsCount: selected.clients.length,
      totalClientsInRound: selected.res.nodeCount,
      roundSyncPercentage: 100,
      totalSamplesAcrossRounds: totalSamples,
      verifiedRoundsCount: verifiedCount,
    },
    rounds,
    activeRound: {
      roundNumber: selected.roundNumber,
      batchId: selected.batchId,
      title: selected.title,
      sourceType: selected.sourceType,
      createdAt: selected.createdAt,
      totalReviews: selected.res.totalReviews,
      flaggedCount: selected.res.flaggedCount,
      mediumCount: selected.res.mediumCount,
      lowCount: selected.res.lowCount,
      clusterCount: selected.res.clusterCount,
      globalWeights: selected.res.globalWeights,
      integrity: selected.integrity,
      clients: selected.clients,
    },
  };
}

export function buildFederationStatus(
  user: AuthUser | null,
  requestedBatchId: number | null
): FederationStatusResponse {
  const verifiedAt = new Date().toISOString();

  if (!user) {
    return buildReferencePreviewStatus(requestedBatchId, verifiedAt);
  }

  const batchQuery =
    user.role === 'admin'
      ? `SELECT b.id, b.user_id, b.title, b.source_type, b.total_reviews, b.flagged_count,
                b.medium_count, b.low_count, b.node_count, b.cluster_count,
                b.evaluation_json, b.global_weights_json, b.created_at,
                u.username AS owner_username
         FROM analysis_batches b
         JOIN users u ON u.id = b.user_id
         ORDER BY b.created_at ASC, b.id ASC`
      : `SELECT b.id, b.user_id, b.title, b.source_type, b.total_reviews, b.flagged_count,
                b.medium_count, b.low_count, b.node_count, b.cluster_count,
                b.evaluation_json, b.global_weights_json, b.created_at,
                u.username AS owner_username
         FROM analysis_batches b
         JOIN users u ON u.id = b.user_id
         WHERE b.user_id = ?
         ORDER BY b.created_at ASC, b.id ASC`;

  const batchRows = (
    user.role === 'admin'
      ? db.prepare(batchQuery).all()
      : db.prepare(batchQuery).all(user.id)
  ) as Array<{
    id: number;
    user_id: number;
    title: string;
    source_type: string;
    total_reviews: number;
    flagged_count: number;
    medium_count: number;
    low_count: number;
    node_count: number;
    cluster_count: number;
    evaluation_json: string | null;
    global_weights_json: string;
    created_at: string;
    owner_username: string;
  }>;

  if (requestedBatchId !== null) {
    const foundRow = db
      .prepare('SELECT id, user_id FROM analysis_batches WHERE id = ?')
      .get(requestedBatchId) as { id: number; user_id: number } | undefined;

    if (!foundRow) {
      return {
        isReferencePreview: false,
        viewerRole: user.role,
        verifiedAt,
        selectedBatchId: null,
        summary: {
          totalRounds: batchRows.length,
          activeClientsCount: 0,
          totalClientsInRound: 0,
          roundSyncPercentage: 0,
          totalSamplesAcrossRounds: 0,
          verifiedRoundsCount: 0,
        },
        rounds: [],
        activeRound: null,
        error: { status: 404, message: 'Requested federated round batch not found.' },
      };
    }

    if (foundRow.user_id !== user.id && user.role !== 'admin') {
      return {
        isReferencePreview: false,
        viewerRole: user.role,
        verifiedAt,
        selectedBatchId: null,
        summary: {
          totalRounds: batchRows.length,
          activeClientsCount: 0,
          totalClientsInRound: 0,
          roundSyncPercentage: 0,
          totalSamplesAcrossRounds: 0,
          verifiedRoundsCount: 0,
        },
        rounds: [],
        activeRound: null,
        error: { status: 403, message: 'You do not have permission to view that federated round.' },
      };
    }
  }

  if (batchRows.length === 0) {
    return {
      isReferencePreview: false,
      viewerRole: user.role,
      verifiedAt,
      selectedBatchId: null,
      summary: {
        totalRounds: 0,
        activeClientsCount: 0,
        totalClientsInRound: 0,
        roundSyncPercentage: 0,
        totalSamplesAcrossRounds: 0,
        verifiedRoundsCount: 0,
      },
      rounds: [],
      activeRound: null,
    };
  }

  const selectNodesStmt = db.prepare(
    `SELECT store_node, local_review_count, local_flagged_count,
            avg_burst_score, avg_similarity, weight_delta_norm,
            training_mode, local_weights_json
     FROM federated_nodes
     WHERE batch_id = ?
     ORDER BY local_review_count DESC, store_node ASC`
  );

  const computedRounds = batchRows.map((row, idx) => {
    const rawNodes = selectNodesStmt.all(row.id) as Array<{
      store_node: string;
      local_review_count: number;
      local_flagged_count: number;
      avg_burst_score: number;
      avg_similarity: number;
      weight_delta_norm: number;
      training_mode: 'supervised_csv_labels' | 'graph_consensus_calibration';
      local_weights_json: string;
    }>;

    const parsedNodes: FederatedNodeSummary[] = rawNodes.map((n) => ({
      storeNode: n.store_node,
      localReviewCount: n.local_review_count,
      localFlaggedCount: n.local_flagged_count,
      avgBurstScore: n.avg_burst_score,
      avgSimilarity: n.avg_similarity,
      weightDeltaNorm: n.weight_delta_norm,
      trainingMode: n.training_mode,
      localWeights: JSON.parse(n.local_weights_json) as {
        bias: number;
        weights: number[];
      },
    }));

    const parsedGlobal = JSON.parse(row.global_weights_json) as StoredWeightsVector;
    const globalWeights = {
      bias: Number(parsedGlobal.bias ?? 0),
      weights: Array.isArray(parsedGlobal.weights) ? parsedGlobal.weights : [],
      featureNames:
        Array.isArray(parsedGlobal.featureNames) && parsedGlobal.featureNames.length > 0
          ? parsedGlobal.featureNames
          : DEFAULT_FEATURE_NAMES,
    };

    const parsedEval = row.evaluation_json
      ? (JSON.parse(row.evaluation_json) as { accuracy?: number })
      : null;

    const { integrity, clients } = evaluateRoundIntegrityAndClients(
      row.total_reviews,
      globalWeights,
      parsedNodes,
      verifiedAt
    );

    const avgDelta =
      clients.reduce((acc, c) => acc + c.weightDeltaNorm, 0) / Math.max(1, clients.length);

    return {
      roundNumber: idx + 1,
      row,
      globalWeights,
      accuracy: typeof parsedEval?.accuracy === 'number' ? parsedEval.accuracy : null,
      integrity,
      clients,
      avgDelta: Number(avgDelta.toFixed(4)),
    };
  });

  const rounds: RoundProgressItem[] = computedRounds.map((item) => ({
    roundNumber: item.roundNumber,
    batchId: item.row.id,
    title: item.row.title,
    sourceType: item.row.source_type,
    createdAt: item.row.created_at,
    ownerUsername: item.row.owner_username,
    totalReviews: item.row.total_reviews,
    flaggedCount: item.row.flagged_count,
    nodeCount: item.row.node_count,
    clusterCount: item.row.cluster_count,
    avgDeltaNorm: item.avgDelta,
    globalWeightNorm: item.integrity.globalWeightNorm,
    globalWeightsSha256: item.integrity.globalWeightsSha256,
    shortHash: item.integrity.shortGlobalHash,
    integrityVerified: item.integrity.verified,
    maxReconstructionDrift: item.integrity.maxReconstructionDrift,
    accuracy: item.accuracy,
  }));

  const selected =
    (requestedBatchId
      ? computedRounds.find((c) => c.row.id === requestedBatchId)
      : undefined) ?? computedRounds[computedRounds.length - 1];

  const totalSamples = rounds.reduce((acc, r) => acc + r.totalReviews, 0);
  const verifiedCount = rounds.filter((r) => r.integrityVerified).length;
  const reportedClients = selected.clients.length;
  const expectedClients = Math.max(1, selected.row.node_count);
  const syncPct = Math.min(100, Math.round((reportedClients / expectedClients) * 100));

  return {
    isReferencePreview: false,
    viewerRole: user.role,
    verifiedAt,
    selectedBatchId: selected.row.id,
    summary: {
      totalRounds: rounds.length,
      activeClientsCount: reportedClients,
      totalClientsInRound: selected.row.node_count,
      roundSyncPercentage: syncPct,
      totalSamplesAcrossRounds: totalSamples,
      verifiedRoundsCount: verifiedCount,
    },
    rounds,
    activeRound: {
      roundNumber: selected.roundNumber,
      batchId: selected.row.id,
      title: selected.row.title,
      sourceType: selected.row.source_type,
      createdAt: selected.row.created_at,
      totalReviews: selected.row.total_reviews,
      flaggedCount: selected.row.flagged_count,
      mediumCount: selected.row.medium_count,
      lowCount: selected.row.low_count,
      clusterCount: selected.row.cluster_count,
      globalWeights: selected.globalWeights,
      integrity: selected.integrity,
      clients: selected.clients,
    },
  };
}
