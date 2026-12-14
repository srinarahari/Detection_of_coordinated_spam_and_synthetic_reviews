export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: 'analyst' | 'admin';
}

export interface AuthBootstrapStatus {
  envAdminConfigured: boolean;
  adminClaimed: boolean;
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

export interface DetectionBatchResult {
  batchId: number;
  title: string;
  sourceType: string;
  createdAt: string;
  ownerUsername?: string;
  ownerDisplayName?: string;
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

export interface BatchListItem {
  id: number;
  title: string;
  source_type: string;
  total_reviews: number;
  flagged_count: number;
  medium_count: number;
  low_count: number;
  node_count: number;
  cluster_count: number;
  has_ground_truth: number;
  created_at: string;
}

export interface SampleDatasetMeta {
  id: string;
  name: string;
  category: string;
  description: string;
  rowCount: number;
  nodeCount: number;
  fileName: string;
}
