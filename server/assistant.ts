import { runFederatedDetection } from './algorithms.ts';
import type { AuthUser } from './auth.ts';
import { validateAndParseYelpCsv } from './csvParser.ts';
import { db } from './db.ts';

export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

export interface AttachedCsvInput {
  fileName: string;
  csvText: string;
}

export interface CsvInspectionPreviewReview {
  reviewId: string;
  reviewerId: string;
  productId: string;
  storeNode: string;
  rating: number;
  riskScore: number;
  riskLevel: 'High Risk' | 'Medium Risk' | 'Low Risk';
  clusterId: number | null;
  plainReasons: string[];
}

export interface CsvInspectionStorePreview {
  storeNode: string;
  localReviewCount: number;
  localFlaggedCount: number;
}

export interface CsvInspectionSummary {
  fileName: string;
  valid: boolean;
  rowCount: number;
  nodeCount: number;
  flaggedCount: number;
  mediumCount: number;
  lowCount: number;
  clusterCount: number;
  errors: string[];
  stores: CsvInspectionStorePreview[];
  topFlagged: CsvInspectionPreviewReview[];
}

export interface AssistantContextRequest {
  batchIds?: number[];
  focusedReviewId?: string;
  highThreshold?: number;
  attachedCsv?: AttachedCsvInput;
  attachedCsvSummary?: CsvInspectionSummary;
  simpleMode?: boolean;
}

const DEVTOOLBOX_AI_URL = 'https://devtoolbox-api.devtoolbox-api.workers.dev/ai/generate';
const POLLINATIONS_AI_URL = 'https://text.pollinations.ai/openai';

function buildBaseSystemInstruction(simpleMode: boolean): string {
  const toneRules = simpleMode
    ? [
        'STYLE (SIMPLE WORDS MODE):',
        '- Explain everything in super simple, everyday English so anyone can understand.',
        '- Start with the direct answer in 1-2 short sentences, then give 2-4 crisp bullet points.',
        '- Whenever you mention a technical term (like FedAvg, TF-IDF similarity, bipartite cluster, or burst window), briefly say what it means in plain words right next to it.',
      ]
    : [
        'STYLE (TECHNICAL MODE):',
        '- Give concise, technical explanations citing FedAvg weights, TF-IDF cosine similarity, bipartite graph clusters, 30-minute burst windows, and feature contributions.',
      ];

  return [
    'You are the FedReview Guard Analyst Assistant, helping users understand fake/coordinated review detection and clear any doubts.',
    '',
    ...toneRules,
    '',
    'PROJECT KNOWLEDGE (FedReview Guard):',
    '- Purpose: Detects coordinated spam rings and synthetic reviews across Restaurants, Hotels, Movies, Electronics, Clothing, and Multi-Domain marketplaces.',
    '- Key Signals: (1) Bipartite reviewer-product clusters (multiple reviewers targeting the same items together), (2) 30-min product burst windows & 45-min reviewer velocity, (3) TF-IDF text similarity (copy-paste or lightly tweaked templates), (4) Synthetic phrasing cues, (5) Rating extremity.',
    '- Federated Averaging (FedAvg): Reviews stay local inside each store_node; each store trains local logistic regression weights (18 epochs) without sharing raw customer reviews, and only weight vectors + bias are averaged centrally.',
    '- CSV Schema: Required columns are review_id, reviewer_id, product_id, store_node, rating (1-5), timestamp (ISO-8601), review_text; optional label (0=genuine, 1=spam). Aliases user_id, business_id, stars, date, text also work.',
    '- Privacy Note: Only compact batch/summary statistics are used here—never the whole raw CSV.',
    '',
    'ACCURACY RULES:',
    '- Ground all data-specific answers strictly in the History / Summary Context below. Never invent review IDs, store names, batch numbers, or accuracy stats.',
    '- If History or a CSV summary is attached, reference specific batch IDs, store nodes, and flagged review IDs from that context to explain clearly.',
    '- If the user asks a general question or doubt about how the system works, answer clearly and helpfully.',
  ].join('\n');
}

export function buildPromptContextFromInspection(summary: CsvInspectionSummary): string {
  const cleanName = (summary.fileName || 'uploaded.csv').trim().slice(0, 140);

  if (!summary.valid) {
    return [
      '',
      `=== COMPACT CSV SUMMARY (VALIDATION ISSUES): "${cleanName}" ===`,
      'Status: Failed CSV schema/row validation (raw CSV omitted).',
      'Validation Errors:',
      ...summary.errors.slice(0, 5).map((e) => `- ${e}`),
    ].join('\n');
  }

  const lines: string[] = [
    '',
    `=== COMPACT CSV SUMMARY (ANALYZED LOCALLY, FULL CSV NOT SENT): "${cleanName}" ===`,
    `Rows: ${summary.rowCount} | Store Nodes: ${summary.nodeCount} | High Risk: ${summary.flaggedCount} | Medium Risk: ${summary.mediumCount} | Low Risk: ${summary.lowCount} | Coordinated Clusters: ${summary.clusterCount}`,
  ];

  if (summary.stores.length > 0) {
    lines.push('Store Breakdown:');
    for (const s of summary.stores.slice(0, 6)) {
      lines.push(`- ${s.storeNode}: ${s.localReviewCount} reviews, ${s.localFlaggedCount} high risk`);
    }
  }

  if (summary.topFlagged.length > 0) {
    lines.push('Top Flagged Reviews:');
    for (const r of summary.topFlagged.slice(0, 5)) {
      lines.push(
        `- ${r.reviewId} (${r.storeNode}, ${r.reviewerId} -> ${r.productId}, ${r.rating}/5): risk=${(r.riskScore * 100).toFixed(0)}% (${r.riskLevel}), cluster=${r.clusterId ?? 'none'} | Reasons: ${r.plainReasons.slice(0, 2).join('; ')}`
      );
    }
  }

  return lines.join('\n');
}

export function inspectCsvForAssistant(
  fileName: string,
  csvText: string
): { summary: CsvInspectionSummary; promptContext: string } {
  const cleanName = fileName.trim().slice(0, 140) || 'uploaded.csv';
  const parsed = validateAndParseYelpCsv(csvText);

  if (!parsed.ok) {
    const summary: CsvInspectionSummary = {
      fileName: cleanName,
      valid: false,
      rowCount: 0,
      nodeCount: 0,
      flaggedCount: 0,
      mediumCount: 0,
      lowCount: 0,
      clusterCount: 0,
      errors: parsed.errors.slice(0, 6),
      stores: [],
      topFlagged: [],
    };
    return {
      summary,
      promptContext: buildPromptContextFromInspection(summary),
    };
  }

  const result = runFederatedDetection(parsed.rows);
  const summary: CsvInspectionSummary = {
    fileName: cleanName,
    valid: true,
    rowCount: result.totalReviews,
    nodeCount: result.nodeCount,
    flaggedCount: result.flaggedCount,
    mediumCount: result.mediumCount,
    lowCount: result.lowCount,
    clusterCount: result.clusterCount,
    errors: [],
    stores: result.federatedNodes.slice(0, 6).map((n) => ({
      storeNode: n.storeNode,
      localReviewCount: n.localReviewCount,
      localFlaggedCount: n.localFlaggedCount,
    })),
    topFlagged: result.reviews.slice(0, 5).map((r) => ({
      reviewId: r.reviewId,
      reviewerId: r.reviewerId,
      productId: r.productId,
      storeNode: r.storeNode,
      rating: r.rating,
      riskScore: r.riskScore,
      riskLevel: r.riskLevel,
      clusterId: r.clusterId,
      plainReasons: r.plainReasons.slice(0, 2),
    })),
  };

  return {
    summary,
    promptContext: buildPromptContextFromInspection(summary),
  };
}

function buildUserHistoryCatalog(user: AuthUser): string {
  const recent = db
    .prepare(
      `SELECT id, title, source_type, total_reviews, flagged_count, node_count, cluster_count, created_at
       FROM analysis_batches
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 6`
    )
    .all(user.id) as Array<{
    id: number;
    title: string;
    source_type: string;
    total_reviews: number;
    flagged_count: number;
    node_count: number;
    cluster_count: number;
    created_at: string;
  }>;

  if (recent.length === 0) {
    return '\n=== USER SAVED HISTORY ===\nNo saved analysis batches yet.';
  }

  return [
    '',
    `=== USER SAVED HISTORY CATALOG (${recent.length} recent batches for ${user.displayName}) ===`,
    ...recent.map(
      (b) =>
        `- Batch #${b.id} "${b.title}": ${b.total_reviews} reviews, ${b.flagged_count} high risk, ${b.node_count} stores, ${b.cluster_count} clusters (${b.created_at.slice(0, 10)})`
    ),
  ].join('\n');
}

function buildSingleBatchSection(
  user: AuthUser,
  batchId: number,
  focusedReviewId: string | undefined,
  thresholdPct: number,
  isCompactComparison: boolean
): { text: string; error?: { status: number; message: string } } {
  const batch = db
    .prepare(
      `SELECT id, user_id, title, source_type, total_reviews, flagged_count, medium_count, low_count,
              node_count, cluster_count, has_ground_truth, evaluation_json, global_weights_json, created_at
       FROM analysis_batches
       WHERE id = ?`
    )
    .get(batchId) as
    | {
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
        has_ground_truth: number;
        evaluation_json: string | null;
        global_weights_json: string;
        created_at: string;
      }
    | undefined;

  if (!batch) {
    return {
      text: '',
      error: { status: 404, message: `Saved batch #${batchId} was not found.` },
    };
  }

  if (batch.user_id !== user.id && user.role !== 'admin') {
    return {
      text: '',
      error: { status: 403, message: `You do not have permission to inspect batch #${batchId}.` },
    };
  }

  const nodes = db
    .prepare(
      `SELECT store_node, local_review_count, local_flagged_count, avg_burst_score, avg_similarity,
              weight_delta_norm, training_mode
       FROM federated_nodes
       WHERE batch_id = ?
       ORDER BY local_review_count DESC
       LIMIT 8`
    )
    .all(batch.id) as Array<{
    store_node: string;
    local_review_count: number;
    local_flagged_count: number;
    avg_burst_score: number;
    avg_similarity: number;
    weight_delta_norm: number;
    training_mode: string;
  }>;

  const reviewLimit = isCompactComparison ? 4 : 6;
  const topFlagged = db
    .prepare(
      `SELECT review_id, reviewer_id, product_id, store_node, rating, timestamp, review_text,
              ground_truth_label, risk_score, risk_level, cluster_id, cluster_size,
              burst_window_count, max_tfidf_similarity, synthetic_score, signals_json
       FROM review_results
       WHERE batch_id = ?
       ORDER BY risk_score DESC
       LIMIT ?`
    )
    .all(batch.id, reviewLimit) as Array<{
    review_id: string;
    reviewer_id: string;
    product_id: string;
    store_node: string;
    rating: number;
    timestamp: string;
    review_text: string;
    ground_truth_label: number | null;
    risk_score: number;
    risk_level: string;
    cluster_id: number | null;
    cluster_size: number;
    burst_window_count: number;
    max_tfidf_similarity: number;
    synthetic_score: number;
    signals_json: string;
  }>;

  let focusedReview = null as (typeof topFlagged)[number] | null;
  if (focusedReviewId) {
    focusedReview =
      (db
        .prepare(
          `SELECT review_id, reviewer_id, product_id, store_node, rating, timestamp, review_text,
                  ground_truth_label, risk_score, risk_level, cluster_id, cluster_size,
                  burst_window_count, max_tfidf_similarity, synthetic_score, signals_json
           FROM review_results
           WHERE batch_id = ? AND review_id = ?`
        )
        .get(batch.id, focusedReviewId) as (typeof topFlagged)[number] | undefined) ?? null;
  }

  const globalWeights = JSON.parse(batch.global_weights_json) as {
    bias: number;
    weights: number[];
    featureNames: string[];
  };

  const lines: string[] = [
    '',
    `=== HISTORY BATCH #${batch.id}: "${batch.title}" ===`,
    `Source: ${batch.source_type} | Saved: ${batch.created_at} | UI Threshold: ${thresholdPct}%`,
    `Summary: Total=${batch.total_reviews}, High Risk=${batch.flagged_count}, Medium=${batch.medium_count}, Low=${batch.low_count}, Store Nodes=${batch.node_count}, Coordinated Clusters=${batch.cluster_count}`,
  ];

  if (batch.has_ground_truth && batch.evaluation_json) {
    const evalObj = JSON.parse(batch.evaluation_json) as {
      labeledCount: number;
      accuracy: number;
      precision: number;
      recall: number;
    };
    lines.push(
      `Evaluation (${evalObj.labeledCount} labeled rows): Accuracy=${(evalObj.accuracy * 100).toFixed(1)}%, Precision=${(evalObj.precision * 100).toFixed(1)}%, Recall=${(evalObj.recall * 100).toFixed(1)}%`
    );
  }

  lines.push(
    `FedAvg Weights: bias=${globalWeights.bias.toFixed(2)}, ` +
      globalWeights.featureNames
        .map((name, i) => `${name}=${(globalWeights.weights[i] ?? 0).toFixed(2)}`)
        .join(', ')
  );

  lines.push('Store Nodes:');
  for (const n of nodes) {
    lines.push(
      `- ${n.store_node}: reviews=${n.local_review_count}, high_risk=${n.local_flagged_count}, avg_burst=${n.avg_burst_score.toFixed(2)}, avg_sim=${n.avg_similarity.toFixed(2)}, mode=${n.training_mode}`
    );
  }

  if (focusedReview) {
    const sig = JSON.parse(focusedReview.signals_json) as {
      plainReasons: string[];
      contributions: Array<{ label: string; contribution: number }>;
    };
    lines.push('');
    lines.push('Selected Review in Inspector:');
    lines.push(
      `- ${focusedReview.review_id} (${focusedReview.store_node}, ${focusedReview.reviewer_id} -> ${focusedReview.product_id}, ${focusedReview.rating}/5): risk=${(focusedReview.risk_score * 100).toFixed(1)}% (${focusedReview.risk_level}), cluster=${focusedReview.cluster_id ? `#${focusedReview.cluster_id} (size ${focusedReview.cluster_size})` : 'none'}, burst=${focusedReview.burst_window_count}, tfidf_sim=${focusedReview.max_tfidf_similarity.toFixed(2)}`
    );
    lines.push(`  Text: "${focusedReview.review_text.slice(0, 180)}"`);
    lines.push(`  Reasons: ${sig.plainReasons.join(' | ')}`);
  }

  lines.push('Top Flagged Reviews:');
  for (const r of topFlagged) {
    const sig = JSON.parse(r.signals_json) as { plainReasons: string[] };
    lines.push(
      `- ${r.review_id} (${r.store_node}, ${r.reviewer_id} -> ${r.product_id}, ${r.rating}/5): ${(r.risk_score * 100).toFixed(0)}% risk, cluster=${r.cluster_id ?? 'none'}, sim=${r.max_tfidf_similarity.toFixed(2)}, burst=${r.burst_window_count} | "${r.review_text.slice(0, 90)}" | ${sig.plainReasons.slice(0, 2).join('; ')}`
    );
  }

  return { text: lines.join('\n') };
}

export function buildAssistantContextSummary(
  user: AuthUser | null,
  ctxReq: AssistantContextRequest
): { summary: string; error?: { status: number; message: string } } {
  let uniqueBatchIds = Array.from(
    new Set((ctxReq.batchIds ?? []).filter((id) => Number.isInteger(id) && id > 0))
  ).slice(0, 3);

  const sections: string[] = [];

  if (user) {
    sections.push(buildUserHistoryCatalog(user));

    // Automatically load the latest History batch when signed in with no explicit batch or CSV summary attached
    if (
      uniqueBatchIds.length === 0 &&
      !ctxReq.attachedCsvSummary &&
      !(ctxReq.attachedCsv && ctxReq.attachedCsv.csvText.trim().length > 0)
    ) {
      const latest = db
        .prepare('SELECT id FROM analysis_batches WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
        .get(user.id) as { id: number } | undefined;
      if (latest) {
        uniqueBatchIds = [latest.id];
      }
    }
  }

  if (uniqueBatchIds.length > 0) {
    if (!user) {
      return {
        summary: '',
        error: { status: 401, message: 'Sign in required to inspect saved History batches.' },
      };
    }

    const thresholdPct =
      typeof ctxReq.highThreshold === 'number' &&
      Number.isFinite(ctxReq.highThreshold) &&
      ctxReq.highThreshold >= 0.35 &&
      ctxReq.highThreshold <= 0.85
        ? Math.round(ctxReq.highThreshold * 100)
        : 68;

    for (const id of uniqueBatchIds) {
      const built = buildSingleBatchSection(
        user,
        id,
        ctxReq.focusedReviewId,
        thresholdPct,
        uniqueBatchIds.length > 1
      );
      if (built.error) {
        return { summary: '', error: built.error };
      }
      sections.push(built.text);
    }
  }

  if (ctxReq.attachedCsvSummary) {
    sections.push(buildPromptContextFromInspection(ctxReq.attachedCsvSummary));
  } else if (ctxReq.attachedCsv && ctxReq.attachedCsv.csvText.trim().length > 0) {
    const inspected = inspectCsvForAssistant(
      ctxReq.attachedCsv.fileName,
      ctxReq.attachedCsv.csvText
    );
    sections.push(inspected.promptContext);
  }

  return { summary: sections.join('\n') };
}

export function classifyAssistantError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.toLowerCase().includes('timeout') || raw.toLowerCase().includes('aborted')) {
    return {
      status: 504,
      message: 'The free public AI service took too long to respond. Please try sending your question again.',
    };
  }
  return {
    status: 502,
    message:
      raw ||
      'Unable to reach the free public AI service right now. Please try again in a moment.',
  };
}

function buildFlatPromptForPublicWorker(params: {
  systemInstruction: string;
  history: ChatTurnInput[];
  message: string;
}): string {
  const recentTurns = params.history
    .slice(-8)
    .filter((t) => t.text.trim().length > 0)
    .map((t) => `${t.role === 'user' ? 'User' : 'Assistant'}: ${t.text.trim().slice(0, 800)}`);

  const parts = [
    params.systemInstruction,
    '',
    ...(recentTurns.length > 0
      ? ['=== RECENT CONVERSATION ===', ...recentTurns, '']
      : []),
    `User: ${params.message}`,
    'Assistant:',
  ];

  return parts.join('\n').slice(0, 10_000);
}

async function callDevToolBoxPublicAi(params: {
  systemInstruction: string;
  history: ChatTurnInput[];
  message: string;
}): Promise<string> {
  const prompt = buildFlatPromptForPublicWorker(params);
  const res = await fetch(DEVTOOLBOX_AI_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
    signal: AbortSignal.timeout(14_000),
  });

  if (!res.ok) {
    throw new Error(`Public AI worker returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as { response?: unknown; error?: unknown };
  const text = typeof data.response === 'string' ? data.response.trim() : '';
  if (!text) {
    throw new Error('Public AI worker returned an empty response.');
  }
  return text;
}

async function callPollinationsPublicAi(params: {
  systemInstruction: string;
  history: ChatTurnInput[];
  message: string;
}): Promise<string> {
  const messages = [
    { role: 'system', content: params.systemInstruction.slice(0, 6000) },
    ...params.history
      .slice(-8)
      .filter((t) => t.text.trim().length > 0)
      .map((t) => ({
        role: t.role === 'model' ? 'assistant' : 'user',
        content: t.text.trim().slice(0, 1200),
      })),
    { role: 'user', content: params.message },
  ];

  const res = await fetch(POLLINATIONS_AI_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'openai',
      messages,
      stream: false,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(`Pollinations public AI returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: unknown } }>;
  };
  const content = data?.choices?.[0]?.message?.content;
  const text = typeof content === 'string' ? content.trim() : '';
  if (!text) {
    throw new Error('Pollinations public AI returned an empty response.');
  }
  return text;
}

export async function streamAssistantReply(params: {
  history: ChatTurnInput[];
  message: string;
  contextSummary: string;
  simpleMode: boolean;
  onChunk: (textChunk: string) => void;
}): Promise<void> {
  const base = buildBaseSystemInstruction(params.simpleMode);
  const systemInstruction = params.contextSummary ? `${base}\n${params.contextSummary}` : base;

  let replyText = '';
  let lastError: unknown;

  try {
    replyText = await callDevToolBoxPublicAi({
      systemInstruction,
      history: params.history,
      message: params.message,
    });
  } catch (primaryErr) {
    lastError = primaryErr;
    try {
      replyText = await callPollinationsPublicAi({
        systemInstruction,
        history: params.history,
        message: params.message,
      });
    } catch (fallbackErr) {
      lastError = fallbackErr;
    }
  }

  if (!replyText) {
    throw lastError instanceof Error
      ? lastError
      : new Error('Free public AI endpoints did not return a response.');
  }

  // Emit smooth word-boundary chunks for responsive SSE rendering
  const tokens = replyText.split(/(\s+)/);
  const BATCH_SIZE = 10;
  for (let i = 0; i < tokens.length; i += BATCH_SIZE) {
    const chunk = tokens.slice(i, i + BATCH_SIZE).join('');
    if (chunk) {
      params.onChunk(chunk);
    }
    if (i + BATCH_SIZE < tokens.length) {
      await new Promise((resolve) => setTimeout(resolve, 12));
    }
  }
}
