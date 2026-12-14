/**
 * Standalone Detection & Explainable Graph Signals Module
 * ------------------------------------------------------
 * Kept intentionally independent of Express HTTP routes and database logic.
 * Implements four complementary methods:
 *   1. TF-IDF + Cosine Similarity & Synthetic Phrasing Analysis (Mathematical / NLP)
 *   2. Bipartite Reviewer-Product Graph & Temporal Burstiness Clustering (Mathematical / Graph)
 *   3. Logistic Regression with Transparent Feature Attributions (Machine Learning)
 *   4. Federated Averaging (FedAvg) Across Simulated Store Nodes (Distributed Learning)
 */

export interface RawReviewInput {
  reviewId: string;
  reviewerId: string;
  productId: string;
  storeNode: string;
  rating: number;
  timestamp: string;
  reviewText: string;
  groundTruthLabel: number | null;
}

export interface FeatureContribution {
  featureKey: string;
  label: string;
  normalizedValue: number;
  weight: number;
  contribution: number;
}

export interface AnalyzedReview {
  reviewId: string;
  reviewerId: string;
  productId: string;
  storeNode: string;
  rating: number;
  timestamp: string;
  reviewText: string;
  groundTruthLabel: number | null;
  riskScore: number;
  riskLevel: 'High Risk' | 'Medium Risk' | 'Low Risk';
  clusterId: number | null;
  clusterSize: number;
  burstWindowCount: number;
  maxTfidfSimilarity: number;
  syntheticScore: number;
  plainReasons: string[];
  contributions: FeatureContribution[];
  matchedReviewIds: string[];
}

export interface FederatedNodeSummary {
  storeNode: string;
  localReviewCount: number;
  localFlaggedCount: number;
  avgBurstScore: number;
  avgSimilarity: number;
  weightDeltaNorm: number;
  trainingMode: 'supervised_csv_labels' | 'graph_consensus_calibration';
  localWeights: {
    bias: number;
    weights: number[];
  };
}

export interface GraphNodePayload {
  id: string;
  label: string;
  kind: 'reviewer' | 'product';
  storeNode: string;
  riskLevel: 'High Risk' | 'Medium Risk' | 'Low Risk';
  clusterId: number | null;
  degree: number;
}

export interface GraphEdgePayload {
  source: string;
  target: string;
  edgeKind: 'review' | 'coordination';
  riskScore: number;
  reason: string;
}

export interface GroundTruthEvaluation {
  labeledCount: number;
  truePositives: number;
  falsePositives: number;
  trueNegatives: number;
  falseNegatives: number;
  accuracy: number;
  precision: number;
  recall: number;
}

export interface DetectionAnalysisResult {
  totalReviews: number;
  flaggedCount: number;
  mediumCount: number;
  lowCount: number;
  nodeCount: number;
  clusterCount: number;
  hasGroundTruth: boolean;
  evaluation: GroundTruthEvaluation | null;
  globalWeights: {
    bias: number;
    weights: number[];
    featureNames: string[];
  };
  federatedNodes: FederatedNodeSummary[];
  graph: {
    nodes: GraphNodePayload[];
    edges: GraphEdgePayload[];
  };
  reviews: AnalyzedReview[];
}

const STOPWORDS = new Set([
  'the', 'is', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'for', 'on', 'with',
  'this', 'that', 'it', 'was', 'are', 'as', 'at', 'be', 'by', 'my', 'we', 'i',
  'you', 'very', 'really', 'so', 'had', 'have', 'has', 'were', 'they', 'our',
  'from', 'but', 'not', 'all', 'just', 'here', 'there', 'their', 'about',
]);

const SYNTHETIC_TEMPLATE_PHRASES = [
  'truly amazing experience',
  'best place ever',
  'outstanding service',
  'exceeded expectations',
  'will definitely come back',
  'five stars',
  'highly recommend',
  'do not waste your money',
  'worst restaurant in town',
  'from start to finish',
];

const FEATURE_LABELS = [
  'Synchronized Burst Activity',
  'Co-Review Cluster Membership',
  'TF-IDF Cross-Review Similarity',
  'Synthetic Template & Low Diversity',
  'Polarized Rating Alignment',
  'Rapid Reviewer Velocity',
];

const BASE_BIAS = -2.1;
const BASE_WEIGHTS = [1.45, 1.55, 1.4, 1.1, 0.45, 0.85];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function sigmoid(z: number): number {
  if (z > 30) return 1;
  if (z < -30) return 0;
  return 1 / (1 + Math.exp(-z));
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length > 1 && !STOPWORDS.has(tok));
}

function computeSyntheticScore(text: string): {
  score: number;
  lexicalDiversity: number;
  phraseHits: number;
} {
  const lower = text.toLowerCase();
  const rawWords = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const uniqueWords = new Set(rawWords);
  const lexicalDiversity = rawWords.length > 0 ? uniqueWords.size / rawWords.length : 1;

  let phraseHits = 0;
  for (const phrase of SYNTHETIC_TEMPLATE_PHRASES) {
    if (lower.includes(phrase)) {
      phraseHits += 1;
    }
  }

  let repeatedBigrams = 0;
  const seenBigrams = new Set<string>();
  for (let i = 0; i < rawWords.length - 1; i += 1) {
    const bg = `${rawWords[i]} ${rawWords[i + 1]}`;
    if (seenBigrams.has(bg)) repeatedBigrams += 1;
    seenBigrams.add(bg);
  }

  const diversityPenalty = clamp((0.88 - lexicalDiversity) / 0.45, 0, 1);
  const phraseSignal = clamp(phraseHits / 3, 0, 1);
  const repetitionSignal = clamp(repeatedBigrams / 2, 0, 1);
  const score = clamp(0.55 * phraseSignal + 0.3 * diversityPenalty + 0.15 * repetitionSignal, 0, 1);

  return { score, lexicalDiversity, phraseHits };
}

function buildTfidfVectors(docsTokens: string[][]): Map<string, number>[] {
  const docCount = docsTokens.length;
  const df = new Map<string, number>();

  for (const tokens of docsTokens) {
    const unique = new Set(tokens);
    for (const term of unique) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }

  return docsTokens.map((tokens) => {
    const tf = new Map<string, number>();
    for (const term of tokens) {
      tf.set(term, (tf.get(term) ?? 0) + 1);
    }

    const vec = new Map<string, number>();
    let normSq = 0;
    for (const [term, count] of tf.entries()) {
      const termTf = 1 + Math.log(count);
      const idf = Math.log((1 + docCount) / (1 + (df.get(term) ?? 0))) + 1;
      const weight = termTf * idf;
      vec.set(term, weight);
      normSq += weight * weight;
    }

    const norm = Math.sqrt(normSq);
    if (norm > 0) {
      for (const [term, weight] of vec.entries()) {
        vec.set(term, weight / norm);
      }
    }
    return vec;
  });
}

function trainLocalLogisticRegression(
  featureMatrix: number[][],
  labels: number[],
  initialBias: number,
  initialWeights: number[]
): { bias: number; weights: number[]; deltaNorm: number } {
  let bias = initialBias;
  const weights = [...initialWeights];
  const lr = 0.18;
  const l2 = 0.02;
  const epochs = 18;
  const n = featureMatrix.length;

  if (n === 0) {
    return { bias, weights, deltaNorm: 0 };
  }

  for (let epoch = 0; epoch < epochs; epoch += 1) {
    let gradB = 0;
    const gradW = new Array<number>(weights.length).fill(0);

    for (let i = 0; i < n; i += 1) {
      const x = featureMatrix[i];
      let z = bias;
      for (let j = 0; j < weights.length; j += 1) {
        z += weights[j] * x[j];
      }
      const pred = sigmoid(z);
      const err = pred - labels[i];
      gradB += err;
      for (let j = 0; j < weights.length; j += 1) {
        gradW[j] += err * x[j];
      }
    }

    bias -= lr * (gradB / n);
    for (let j = 0; j < weights.length; j += 1) {
      weights[j] -= lr * (gradW[j] / n + l2 * (weights[j] - initialWeights[j]));
    }
  }

  let deltaSq = (bias - initialBias) ** 2;
  for (let j = 0; j < weights.length; j += 1) {
    deltaSq += (weights[j] - initialWeights[j]) ** 2;
  }

  return {
    bias: Number(bias.toFixed(4)),
    weights: weights.map((w) => Number(w.toFixed(4))),
    deltaNorm: Number(Math.sqrt(deltaSq).toFixed(4)),
  };
}

export function runFederatedDetection(reviews: RawReviewInput[]): DetectionAnalysisResult {
  const n = reviews.length;
  const docsTokens = reviews.map((r) => tokenize(r.reviewText));
  const tfidfVectors = buildTfidfVectors(docsTokens);

  // Inverted index for fast sparse cosine similarity
  const postingList = new Map<string, number[]>();
  for (let i = 0; i < n; i += 1) {
    for (const term of tfidfVectors[i].keys()) {
      const list = postingList.get(term);
      if (list) list.push(i);
      else postingList.set(term, [i]);
    }
  }

  const maxCosineSimilarity = new Array<number>(n).fill(0);
  const topMatchedIds: string[][] = Array.from({ length: n }, () => []);
  const highSimPairs: Array<[number, number, number]> = [];

  for (let i = 0; i < n; i += 1) {
    const candidates = new Map<number, number>();
    for (const [term, wi] of tfidfVectors[i].entries()) {
      const postings = postingList.get(term) ?? [];
      for (const j of postings) {
        if (j <= i) continue;
        const wj = tfidfVectors[j].get(term) ?? 0;
        candidates.set(j, (candidates.get(j) ?? 0) + wi * wj);
      }
    }

    for (const [j, sim] of candidates.entries()) {
      const rounded = Number(sim.toFixed(4));
      if (rounded > maxCosineSimilarity[i]) {
        maxCosineSimilarity[i] = rounded;
      }
      if (rounded > maxCosineSimilarity[j]) {
        maxCosineSimilarity[j] = rounded;
      }
      if (rounded >= 0.55) {
        topMatchedIds[i].push(reviews[j].reviewId);
        topMatchedIds[j].push(reviews[i].reviewId);
        highSimPairs.push([i, j, rounded]);
      }
    }
  }

  // Synthetic phrasing cues
  const syntheticResults = reviews.map((r) => computeSyntheticScore(r.reviewText));

  // Parse timestamps and compute temporal burstiness per product & reviewer velocity
  const timestampsMs = reviews.map((r) => Date.parse(r.timestamp));
  const BURST_WINDOW_MS = 30 * 60 * 1000;

  const byProduct = new Map<string, number[]>();
  const byReviewer = new Map<string, number[]>();

  for (let i = 0; i < n; i += 1) {
    const pList = byProduct.get(reviews[i].productId);
    if (pList) pList.push(i);
    else byProduct.set(reviews[i].productId, [i]);

    const rList = byReviewer.get(reviews[i].reviewerId);
    if (rList) rList.push(i);
    else byReviewer.set(reviews[i].reviewerId, [i]);
  }

  const burstWindowCount = new Array<number>(n).fill(1);
  const burstScores = new Array<number>(n).fill(0);
  const reviewerRapidCounts = new Array<number>(n).fill(1);

  for (const indices of byProduct.values()) {
    for (const i of indices) {
      let count = 1;
      const isPositive = reviews[i].rating >= 4;
      const isNegative = reviews[i].rating <= 2;
      for (const j of indices) {
        if (i === j) continue;
        const delta = Math.abs(timestampsMs[i] - timestampsMs[j]);
        const samePolarity =
          (isPositive && reviews[j].rating >= 4) ||
          (isNegative && reviews[j].rating <= 2) ||
          (!isPositive && !isNegative && reviews[j].rating === reviews[i].rating);
        if (delta <= BURST_WINDOW_MS && samePolarity) {
          count += 1;
        }
      }
      burstWindowCount[i] = count;
      burstScores[i] = clamp((count - 1) / 3, 0, 1);
    }
  }

  for (const indices of byReviewer.values()) {
    for (const i of indices) {
      let rapid = 1;
      for (const j of indices) {
        if (i === j) continue;
        if (Math.abs(timestampsMs[i] - timestampsMs[j]) <= 45 * 60 * 1000) {
          rapid += 1;
        }
      }
      reviewerRapidCounts[i] = rapid;
    }
  }

  // Build Reviewer Co-Review & Coordination Graph
  const reviewerAdjacency = new Map<string, Set<string>>();
  const coordinationReasons = new Map<string, string>();
  const addReviewerEdge = (u: string, v: string, reason: string) => {
    if (u === v) return;
    if (!reviewerAdjacency.has(u)) reviewerAdjacency.set(u, new Set());
    if (!reviewerAdjacency.has(v)) reviewerAdjacency.set(v, new Set());
    reviewerAdjacency.get(u)!.add(v);
    reviewerAdjacency.get(v)!.add(u);
    const key = u < v ? `${u}::${v}` : `${v}::${u}`;
    if (!coordinationReasons.has(key)) {
      coordinationReasons.set(key, reason);
    }
  };

  // Edge rule 1: Reviewers hitting >= 2 shared products (inverted co-occurrence)
  const allReviewers = Array.from(byReviewer.keys());
  const pairCounts = new Map<string, number>();
  for (const indices of byProduct.values()) {
    const prodReviewers = Array.from(new Set(indices.map((idx) => reviews[idx].reviewerId)));
    if (prodReviewers.length < 2 || prodReviewers.length > 200) continue;
    for (let a = 0; a < prodReviewers.length; a += 1) {
      for (let b = a + 1; b < prodReviewers.length; b += 1) {
        const ra = prodReviewers[a];
        const rb = prodReviewers[b];
        const key = ra < rb ? `${ra}::${rb}` : `${rb}::${ra}`;
        pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
      }
    }
  }
  for (const [key, overlap] of pairCounts.entries()) {
    if (overlap >= 2) {
      const [ra, rb] = key.split('::');
      addReviewerEdge(ra, rb, `Co-reviewed ${overlap} shared products`);
    }
  }

  // Edge rule 2: Synchronized burst on same product with similar phrasing
  for (const [productId, indices] of byProduct.entries()) {
    for (let a = 0; a < indices.length; a += 1) {
      for (let b = a + 1; b < indices.length; b += 1) {
        const i = indices[a];
        const j = indices[b];
        const delta = Math.abs(timestampsMs[i] - timestampsMs[j]);
        if (delta <= BURST_WINDOW_MS && reviews[i].rating === reviews[j].rating) {
          addReviewerEdge(
            reviews[i].reviewerId,
            reviews[j].reviewerId,
            `Synchronized ${reviews[i].rating}-star burst on ${productId}`
          );
        }
      }
    }
  }

  // Edge rule 3: High cross-store TF-IDF cosine similarity (>= 0.65)
  for (const [i, j, sim] of highSimPairs) {
    if (sim >= 0.65) {
      addReviewerEdge(
        reviews[i].reviewerId,
        reviews[j].reviewerId,
        `High text similarity (${sim.toFixed(2)}) across reviews`
      );
    }
  }

  // BFS Connected Components for Reviewer Coordination Clusters
  const reviewerClusterId = new Map<string, number>();
  const clusterSizes = new Map<number, number>();
  let nextClusterId = 1;

  for (const reviewer of allReviewers) {
    if (reviewerClusterId.has(reviewer)) continue;
    const neighbors = reviewerAdjacency.get(reviewer);
    if (!neighbors || neighbors.size === 0) continue;

    const queue = [reviewer];
    const component: string[] = [];
    reviewerClusterId.set(reviewer, nextClusterId);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      component.push(curr);
      for (const nxt of reviewerAdjacency.get(curr) ?? []) {
        if (!reviewerClusterId.has(nxt)) {
          reviewerClusterId.set(nxt, nextClusterId);
          queue.push(nxt);
        }
      }
    }

    if (component.length >= 2) {
      clusterSizes.set(nextClusterId, component.length);
      nextClusterId += 1;
    } else {
      reviewerClusterId.delete(reviewer);
    }
  }

  const totalClusters = clusterSizes.size;

  // Build 6-dimensional interpretable feature vectors per review
  const featureMatrix: number[][] = reviews.map((r, i) => {
    const cId = reviewerClusterId.get(r.reviewerId) ?? null;
    const cSize = cId !== null ? clusterSizes.get(cId) ?? 1 : 1;
    const clusterFeat = cSize >= 2 ? clamp((cSize - 1) / 3, 0, 1) : 0;
    const polarizedFeat = r.rating === 5 || r.rating === 1 ? 1 : 0;
    const rapidFeat = reviewerRapidCounts[i] >= 2 ? clamp((reviewerRapidCounts[i] - 1) / 2, 0, 1) : 0;

    return [
      Number(burstScores[i].toFixed(4)),
      Number(clusterFeat.toFixed(4)),
      Number(maxCosineSimilarity[i].toFixed(4)),
      Number(syntheticResults[i].score.toFixed(4)),
      polarizedFeat,
      Number(rapidFeat.toFixed(4)),
    ];
  });

  // Partition strictly by store_node for Federated Averaging (FedAvg)
  const byStoreNode = new Map<string, number[]>();
  for (let i = 0; i < n; i += 1) {
    const list = byStoreNode.get(reviews[i].storeNode);
    if (list) list.push(i);
    else byStoreNode.set(reviews[i].storeNode, [i]);
  }

  const federatedNodesRaw: Array<{
    storeNode: string;
    indices: number[];
    localBias: number;
    localWeights: number[];
    deltaNorm: number;
    trainingMode: 'supervised_csv_labels' | 'graph_consensus_calibration';
  }> = [];

  for (const [storeNode, indices] of byStoreNode.entries()) {
    const localFeatures = indices.map((idx) => featureMatrix[idx]);
    const hasAllLabels = indices.every((idx) => reviews[idx].groundTruthLabel !== null);

    let localTargets: number[];
    let trainingMode: 'supervised_csv_labels' | 'graph_consensus_calibration';

    if (hasAllLabels) {
      localTargets = indices.map((idx) => (reviews[idx].groundTruthLabel === 1 ? 1 : 0));
      trainingMode = 'supervised_csv_labels';
    } else {
      // Self-supervised consensus signal from multi-modal graph + text evidence
      localTargets = localFeatures.map((x) => {
        const consensus = x[0] + x[1] + x[2] + x[3];
        return consensus >= 1.35 ? 1 : 0;
      });
      trainingMode = 'graph_consensus_calibration';
    }

    const trained = trainLocalLogisticRegression(
      localFeatures,
      localTargets,
      BASE_BIAS,
      BASE_WEIGHTS
    );

    federatedNodesRaw.push({
      storeNode,
      indices,
      localBias: trained.bias,
      localWeights: trained.weights,
      deltaNorm: trained.deltaNorm,
      trainingMode,
    });
  }

  // Central Coordinator: FedAvg weight aggregation (weighted by local sample count)
  let globalBias = 0;
  const globalWeights = new Array<number>(BASE_WEIGHTS.length).fill(0);

  for (const node of federatedNodesRaw) {
    const weightShare = n > 0 ? node.indices.length / n : 0;
    globalBias += weightShare * node.localBias;
    for (let j = 0; j < globalWeights.length; j += 1) {
      globalWeights[j] += weightShare * node.localWeights[j];
    }
  }

  globalBias = Number(globalBias.toFixed(4));
  const roundedGlobalWeights = globalWeights.map((w) => Number(w.toFixed(4)));

  // Score every review using FedAvg Global Model + generate transparent explanations
  let flaggedCount = 0;
  let mediumCount = 0;
  let lowCount = 0;

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let labeledCount = 0;

  const analyzedReviews: AnalyzedReview[] = reviews.map((r, i) => {
    const x = featureMatrix[i];
    let z = globalBias;
    const contributions: FeatureContribution[] = [];

    for (let j = 0; j < roundedGlobalWeights.length; j += 1) {
      const contrib = Number((roundedGlobalWeights[j] * x[j]).toFixed(4));
      z += contrib;
      contributions.push({
        featureKey: `f_${j}`,
        label: FEATURE_LABELS[j],
        normalizedValue: x[j],
        weight: roundedGlobalWeights[j],
        contribution: contrib,
      });
    }

    const riskScore = Number(sigmoid(z).toFixed(4));
    let riskLevel: 'High Risk' | 'Medium Risk' | 'Low Risk' = 'Low Risk';
    if (riskScore >= 0.68) {
      riskLevel = 'High Risk';
      flaggedCount += 1;
    } else if (riskScore >= 0.4) {
      riskLevel = 'Medium Risk';
      mediumCount += 1;
    } else {
      lowCount += 1;
    }

    if (r.groundTruthLabel !== null) {
      labeledCount += 1;
      const predPositive = riskScore >= 0.5;
      const actualPositive = r.groundTruthLabel === 1;
      if (predPositive && actualPositive) tp += 1;
      else if (predPositive && !actualPositive) fp += 1;
      else if (!predPositive && !actualPositive) tn += 1;
      else fn += 1;
    }

    const cId = reviewerClusterId.get(r.reviewerId) ?? null;
    const cSize = cId !== null ? clusterSizes.get(cId) ?? 1 : 1;

    const plainReasons: string[] = [];
    if (burstWindowCount[i] >= 2) {
      plainReasons.push(
        `Synchronized timing burst: ${burstWindowCount[i]} matching-polarity reviews on ${r.productId} within 30 minutes.`
      );
    }
    if (cId !== null && cSize >= 2) {
      plainReasons.push(
        `Part of coordinated reviewer Cluster #${cId} (${cSize} linked accounts across co-reviews or bursts).`
      );
    }
    if (maxCosineSimilarity[i] >= 0.55) {
      const sampleMatches = topMatchedIds[i].slice(0, 3).join(', ');
      plainReasons.push(
        `High TF-IDF text similarity (${maxCosineSimilarity[i].toFixed(2)}) with ${topMatchedIds[i].length} review(s)${sampleMatches ? ` (${sampleMatches})` : ''}.`
      );
    }
    if (syntheticResults[i].phraseHits >= 1 || syntheticResults[i].score >= 0.4) {
      plainReasons.push(
        `Synthetic template markers detected (${syntheticResults[i].phraseHits} generic template phrase(s), lexical diversity ${syntheticResults[i].lexicalDiversity.toFixed(2)}).`
      );
    }
    if (reviewerRapidCounts[i] >= 2) {
      plainReasons.push(
        `Rapid account activity: reviewer posted ${reviewerRapidCounts[i]} reviews within 45 minutes.`
      );
    }
    if (plainReasons.length === 0) {
      plainReasons.push(
        'No coordinated burst, cluster overlap, or high cross-review text duplication detected.'
      );
    }

    return {
      reviewId: r.reviewId,
      reviewerId: r.reviewerId,
      productId: r.productId,
      storeNode: r.storeNode,
      rating: r.rating,
      timestamp: r.timestamp,
      reviewText: r.reviewText,
      groundTruthLabel: r.groundTruthLabel,
      riskScore,
      riskLevel,
      clusterId: cId,
      clusterSize: cSize,
      burstWindowCount: burstWindowCount[i],
      maxTfidfSimilarity: maxCosineSimilarity[i],
      syntheticScore: Number(syntheticResults[i].score.toFixed(4)),
      plainReasons,
      contributions,
      matchedReviewIds: topMatchedIds[i].slice(0, 5),
    };
  });

  // Summarize Federated Nodes without exposing raw cross-store data
  const federatedNodes: FederatedNodeSummary[] = federatedNodesRaw.map((node) => {
    const nodeReviews = node.indices.map((idx) => analyzedReviews[idx]);
    const nodeFlagged = nodeReviews.filter((r) => r.riskLevel === 'High Risk').length;
    const avgBurst =
      nodeReviews.reduce((acc, r) => acc + burstScores[reviews.indexOf(reviews.find((raw) => raw.reviewId === r.reviewId)!)], 0) /
      Math.max(1, nodeReviews.length);
    const avgSim =
      nodeReviews.reduce((acc, r) => acc + r.maxTfidfSimilarity, 0) /
      Math.max(1, nodeReviews.length);

    return {
      storeNode: node.storeNode,
      localReviewCount: node.indices.length,
      localFlaggedCount: nodeFlagged,
      avgBurstScore: Number(avgBurst.toFixed(3)),
      avgSimilarity: Number(avgSim.toFixed(3)),
      weightDeltaNorm: node.deltaNorm,
      trainingMode: node.trainingMode,
      localWeights: {
        bias: node.localBias,
        weights: node.localWeights,
      },
    };
  });

  // Build Bipartite + Coordination Graph Payload (bounded cleanly for readable SVG rendering)
  const reviewerMaxRisk = new Map<string, number>();
  const productMaxRisk = new Map<string, number>();
  const reviewerStore = new Map<string, string>();
  const productStore = new Map<string, string>();

  for (const r of analyzedReviews) {
    reviewerMaxRisk.set(r.reviewerId, Math.max(reviewerMaxRisk.get(r.reviewerId) ?? 0, r.riskScore));
    productMaxRisk.set(r.productId, Math.max(productMaxRisk.get(r.productId) ?? 0, r.riskScore));
    if (!reviewerStore.has(r.reviewerId)) reviewerStore.set(r.reviewerId, r.storeNode);
    if (!productStore.has(r.productId)) productStore.set(r.productId, r.storeNode);
  }

  const sortedReviewers = Array.from(reviewerMaxRisk.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 28)
    .map(([id]) => id);
  const selectedReviewerSet = new Set(sortedReviewers);

  const selectedProductSet = new Set<string>();
  for (const r of analyzedReviews) {
    if (selectedReviewerSet.has(r.reviewerId)) {
      selectedProductSet.add(r.productId);
    }
  }

  const graphNodes: GraphNodePayload[] = [];
  for (const revId of sortedReviewers) {
    const score = reviewerMaxRisk.get(revId) ?? 0;
    graphNodes.push({
      id: `R:${revId}`,
      label: revId,
      kind: 'reviewer',
      storeNode: reviewerStore.get(revId) ?? 'Unknown',
      riskLevel: score >= 0.68 ? 'High Risk' : score >= 0.4 ? 'Medium Risk' : 'Low Risk',
      clusterId: reviewerClusterId.get(revId) ?? null,
      degree: byReviewer.get(revId)?.length ?? 0,
    });
  }
  for (const prodId of selectedProductSet) {
    const score = productMaxRisk.get(prodId) ?? 0;
    graphNodes.push({
      id: `P:${prodId}`,
      label: prodId,
      kind: 'product',
      storeNode: productStore.get(prodId) ?? 'Unknown',
      riskLevel: score >= 0.68 ? 'High Risk' : score >= 0.4 ? 'Medium Risk' : 'Low Risk',
      clusterId: null,
      degree: byProduct.get(prodId)?.length ?? 0,
    });
  }

  const graphEdges: GraphEdgePayload[] = [];
  const seenReviewEdge = new Set<string>();
  for (const r of analyzedReviews) {
    if (!selectedReviewerSet.has(r.reviewerId) || !selectedProductSet.has(r.productId)) continue;
    const key = `${r.reviewerId}::${r.productId}`;
    if (seenReviewEdge.has(key)) continue;
    seenReviewEdge.add(key);
    graphEdges.push({
      source: `R:${r.reviewerId}`,
      target: `P:${r.productId}`,
      edgeKind: 'review',
      riskScore: r.riskScore,
      reason: r.plainReasons[0] ?? 'Submitted review',
    });
  }

  for (const [key, reason] of coordinationReasons.entries()) {
    const [u, v] = key.split('::');
    if (selectedReviewerSet.has(u) && selectedReviewerSet.has(v)) {
      const riskScore = Math.max(reviewerMaxRisk.get(u) ?? 0, reviewerMaxRisk.get(v) ?? 0);
      graphEdges.push({
        source: `R:${u}`,
        target: `R:${v}`,
        edgeKind: 'coordination',
        riskScore,
        reason,
      });
    }
  }

  let evaluation: GroundTruthEvaluation | null = null;
  if (labeledCount > 0) {
    const accuracy = (tp + tn) / labeledCount;
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    evaluation = {
      labeledCount,
      truePositives: tp,
      falsePositives: fp,
      trueNegatives: tn,
      falseNegatives: fn,
      accuracy: Number(accuracy.toFixed(4)),
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
    };
  }

  return {
    totalReviews: n,
    flaggedCount,
    mediumCount,
    lowCount,
    nodeCount: federatedNodes.length,
    clusterCount: totalClusters,
    hasGroundTruth: labeledCount > 0,
    evaluation,
    globalWeights: {
      bias: globalBias,
      weights: roundedGlobalWeights,
      featureNames: FEATURE_LABELS,
    },
    federatedNodes,
    graph: {
      nodes: graphNodes,
      edges: graphEdges,
    },
    reviews: analyzedReviews,
  };
}

export function scoreCandidateAgainstBatch(
  existingReviews: Array<
    RawReviewInput & { clusterId?: number | null; clusterSize?: number }
  >,
  candidate: RawReviewInput,
  globalWeights: { bias: number; weights: number[] }
): AnalyzedReview {
  const allDocs = [...existingReviews, candidate];
  const docsTokens = allDocs.map((r) => tokenize(r.reviewText));
  const tfidfVectors = buildTfidfVectors(docsTokens);
  const candVec = tfidfVectors[tfidfVectors.length - 1];

  let maxSim = 0;
  const matchedIds: string[] = [];
  for (let i = 0; i < existingReviews.length; i += 1) {
    let dot = 0;
    for (const [term, w] of candVec.entries()) {
      const otherW = tfidfVectors[i].get(term);
      if (otherW) dot += w * otherW;
    }
    const rounded = Number(dot.toFixed(4));
    if (rounded > maxSim) maxSim = rounded;
    if (rounded >= 0.55) {
      matchedIds.push(existingReviews[i].reviewId);
    }
  }

  const synthetic = computeSyntheticScore(candidate.reviewText);
  const candMs = Date.parse(candidate.timestamp);
  const BURST_WINDOW_MS = 30 * 60 * 1000;

  let burstCount = 1;
  let sameReviewerRapid = 1;
  let inheritedClusterId: number | null = null;
  let inheritedClusterSize = 1;

  for (const r of existingReviews) {
    const rMs = Date.parse(r.timestamp);
    const delta = Math.abs(candMs - rMs);
    if (r.productId === candidate.productId && delta <= BURST_WINDOW_MS) {
      const samePolarity =
        (candidate.rating >= 4 && r.rating >= 4) ||
        (candidate.rating <= 2 && r.rating <= 2) ||
        (candidate.rating === 3 && r.rating === 3);
      if (samePolarity) {
        burstCount += 1;
        if (r.clusterId && (r.clusterSize ?? 1) > inheritedClusterSize) {
          inheritedClusterId = r.clusterId;
          inheritedClusterSize = r.clusterSize ?? 2;
        }
      }
    }
    if (r.reviewerId === candidate.reviewerId && delta <= 45 * 60 * 1000) {
      sameReviewerRapid += 1;
    }
  }

  const burstFeat = Number(clamp((burstCount - 1) / 3, 0, 1).toFixed(4));
  const clusterFeat =
    inheritedClusterSize >= 2 ? Number(clamp((inheritedClusterSize - 1) / 3, 0, 1).toFixed(4)) : 0;
  const simFeat = Number(maxSim.toFixed(4));
  const synFeat = Number(synthetic.score.toFixed(4));
  const polarizedFeat = candidate.rating === 5 || candidate.rating === 1 ? 1 : 0;
  const rapidFeat =
    sameReviewerRapid >= 2 ? Number(clamp((sameReviewerRapid - 1) / 2, 0, 1).toFixed(4)) : 0;

  const featureValues = [burstFeat, clusterFeat, simFeat, synFeat, polarizedFeat, rapidFeat];
  let z = globalWeights.bias;
  const contributions: FeatureContribution[] = featureValues.map((val, j) => {
    const w = globalWeights.weights[j] ?? BASE_WEIGHTS[j];
    const contrib = Number((w * val).toFixed(4));
    z += contrib;
    return {
      featureKey: `f_${j}`,
      label: FEATURE_LABELS[j],
      normalizedValue: val,
      weight: w,
      contribution: contrib,
    };
  });

  const riskScore = Number(sigmoid(z).toFixed(4));
  const riskLevel: AnalyzedReview['riskLevel'] =
    riskScore >= 0.68 ? 'High Risk' : riskScore >= 0.4 ? 'Medium Risk' : 'Low Risk';

  const plainReasons: string[] = [];
  if (burstCount >= 2) {
    plainReasons.push(
      `Synchronized timing burst: ${burstCount} matching-polarity reviews on ${candidate.productId} within 30 minutes.`
    );
  }
  if (inheritedClusterId !== null) {
    plainReasons.push(
      `Timing and target overlap aligns with Cluster #${inheritedClusterId} (${inheritedClusterSize} linked accounts).`
    );
  }
  if (maxSim >= 0.55) {
    plainReasons.push(
      `High TF-IDF text similarity (${maxSim.toFixed(2)}) with ${matchedIds.length} existing review(s) (${matchedIds.slice(0, 3).join(', ')}).`
    );
  }
  if (synthetic.phraseHits >= 1 || synthetic.score >= 0.4) {
    plainReasons.push(
      `Synthetic template markers detected (${synthetic.phraseHits} generic template phrase(s), lexical diversity ${synthetic.lexicalDiversity.toFixed(2)}).`
    );
  }
  if (sameReviewerRapid >= 2) {
    plainReasons.push(
      `Rapid account activity: reviewer posted ${sameReviewerRapid} reviews within 45 minutes.`
    );
  }
  if (plainReasons.length === 0) {
    plainReasons.push(
      'No coordinated burst, cluster overlap, or high cross-review text duplication detected.'
    );
  }

  return {
    reviewId: candidate.reviewId,
    reviewerId: candidate.reviewerId,
    productId: candidate.productId,
    storeNode: candidate.storeNode,
    rating: candidate.rating,
    timestamp: candidate.timestamp,
    reviewText: candidate.reviewText,
    groundTruthLabel: null,
    riskScore,
    riskLevel,
    clusterId: inheritedClusterId,
    clusterSize: inheritedClusterSize,
    burstWindowCount: burstCount,
    maxTfidfSimilarity: maxSim,
    syntheticScore: synFeat,
    plainReasons,
    contributions,
    matchedReviewIds: matchedIds.slice(0, 5),
  };
}

