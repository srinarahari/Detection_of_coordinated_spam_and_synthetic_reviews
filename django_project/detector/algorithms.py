"""
Standalone Detection & Explainable Graph Signals Module (Pure Python)
-------------------------------------------------------------------
Kept strictly independent of Django views and ORM models so it can be
tested, explained, and modified separately.

Implements four complementary methods:
  1. TF-IDF + Cosine Similarity & Synthetic Phrasing Analysis (Mathematical / NLP)
  2. Bipartite Reviewer-Product Graph & Temporal Burstiness Clustering (Mathematical / Graph)
  3. Logistic Regression with Feature Contributions (Machine Learning)
  4. Federated Averaging (FedAvg) Across Simulated Store Nodes (Distributed Learning)
"""

from __future__ import annotations

from collections import defaultdict, deque
from datetime import datetime, timezone
import math
import re


STOPWORDS = {
    'the', 'is', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'for', 'on', 'with',
    'this', 'that', 'it', 'was', 'are', 'as', 'at', 'be', 'by', 'my', 'we', 'i',
    'you', 'very', 'really', 'so', 'had', 'have', 'has', 'were', 'they', 'our',
    'from', 'but', 'not', 'all', 'just', 'here', 'there', 'their', 'about',
}

SYNTHETIC_TEMPLATE_PHRASES = [
    'truly amazing experience',
    'truly amazing stay',
    'truly amazing product',
    'truly amazing quality',
    'absolute masterpiece',
    'best place ever',
    'best hotel ever',
    'best movie of the year',
    'best earbuds ever',
    'best charger ever',
    'best sweater ever',
    'best shoes ever',
    'outstanding service',
    'outstanding hospitality',
    'outstanding sound quality',
    'outstanding performance',
    'outstanding quality',
    'exceeded expectations',
    'will definitely come back',
    'will definitely book again',
    'will definitely buy again',
    'will definitely order again',
    'must watch immediately',
    'five stars',
    'highly recommend',
    'do not waste your money',
    'worst restaurant in town',
    'worst hotel in the city',
    'worst movie ever made',
    'worst monitor ever sold',
    'worst jacket ever sold',
    'from start to finish',
]

FEATURE_LABELS = [
    'Synchronized Burst Activity',
    'Co-Review Cluster Membership',
    'TF-IDF Cross-Review Similarity',
    'Synthetic Template & Low Diversity',
    'Polarized Rating Alignment',
    'Rapid Reviewer Velocity',
]

BASE_BIAS = -2.1
BASE_WEIGHTS = [1.45, 1.55, 1.40, 1.10, 0.45, 0.85]


def _clamp(val: float, low: float, high: float) -> float:
    return max(low, min(high, val))


def _sigmoid(z: float) -> float:
    if z > 30:
        return 1.0
    if z < -30:
        return 0.0
    return 1.0 / (1.0 + math.exp(-z))


def _parse_iso_seconds(ts: str) -> float:
    cleaned = ts.strip()
    if cleaned.endswith('Z'):
        cleaned = cleaned[:-1] + '+00:00'
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.timestamp()


def _tokenize(text: str) -> list[str]:
    words = re.sub(r'[^a-z0-9\s]', ' ', text.lower()).split()
    return [w for w in words if len(w) > 1 and w not in STOPWORDS]


def _compute_synthetic_score(text: str) -> tuple[float, float, int]:
    lower = text.lower()
    raw_words = [w for w in re.sub(r'[^a-z0-9\s]', ' ', lower).split() if w]
    lexical_diversity = len(set(raw_words)) / len(raw_words) if raw_words else 1.0

    phrase_hits = sum(1 for phrase in SYNTHETIC_TEMPLATE_PHRASES if phrase in lower)

    seen_bigrams = set()
    repeated_bigrams = 0
    for idx in range(len(raw_words) - 1):
        bg = f"{raw_words[idx]} {raw_words[idx + 1]}"
        if bg in seen_bigrams:
            repeated_bigrams += 1
        seen_bigrams.add(bg)

    diversity_penalty = _clamp((0.88 - lexical_diversity) / 0.45, 0.0, 1.0)
    phrase_signal = _clamp(phrase_hits / 3.0, 0.0, 1.0)
    repetition_signal = _clamp(repeated_bigrams / 2.0, 0.0, 1.0)
    score = _clamp(0.55 * phrase_signal + 0.30 * diversity_penalty + 0.15 * repetition_signal, 0.0, 1.0)
    return score, lexical_diversity, phrase_hits


def _build_tfidf_vectors(docs_tokens: list[list[str]]) -> list[dict[str, float]]:
    doc_count = len(docs_tokens)
    df: dict[str, int] = defaultdict(int)
    for tokens in docs_tokens:
        for term in set(tokens):
            df[term] += 1

    vectors: list[dict[str, float]] = []
    for tokens in docs_tokens:
        tf: dict[str, int] = defaultdict(int)
        for term in tokens:
            tf[term] += 1

        vec: dict[str, float] = {}
        norm_sq = 0.0
        for term, count in tf.items():
            weight = (1.0 + math.log(count)) * (math.log((1.0 + doc_count) / (1.0 + df[term])) + 1.0)
            vec[term] = weight
            norm_sq += weight * weight

        norm = math.sqrt(norm_sq)
        if norm > 0:
            vec = {term: val / norm for term, val in vec.items()}
        vectors.append(vec)

    return vectors


def _cosine_sim(vec_a: dict[str, float], vec_b: dict[str, float]) -> float:
    if len(vec_a) > len(vec_b):
        vec_a, vec_b = vec_b, vec_a
    return sum(val * vec_b[term] for term, val in vec_a.items() if term in vec_b)


def _train_local_logistic_regression(
    feature_matrix: list[list[float]],
    labels: list[int],
    initial_bias: float,
    initial_weights: list[float],
) -> tuple[float, list[float], float]:
    bias = initial_bias
    weights = list(initial_weights)
    lr = 0.18
    l2 = 0.02
    epochs = 18
    n = len(feature_matrix)

    if n == 0:
        return bias, weights, 0.0

    for _ in range(epochs):
        grad_b = 0.0
        grad_w = [0.0] * len(weights)

        for x, target in zip(feature_matrix, labels):
            z = bias + sum(w * xi for w, xi in zip(weights, x))
            pred = _sigmoid(z)
            err = pred - target
            grad_b += err
            for j, xi in enumerate(x):
                grad_w[j] += err * xi

        bias -= lr * (grad_b / n)
        for j in range(len(weights)):
            weights[j] -= lr * (grad_w[j] / n + l2 * (weights[j] - initial_weights[j]))

    delta_sq = (bias - initial_bias) ** 2 + sum(
        (w - w0) ** 2 for w, w0 in zip(weights, initial_weights)
    )
    return round(bias, 4), [round(w, 4) for w in weights], round(math.sqrt(delta_sq), 4)


def run_federated_detection(reviews: list[dict]) -> dict:
    """Execute TF-IDF, Bipartite Graph Clustering, FedAvg, and Explainable Scoring."""
    n = len(reviews)
    docs_tokens = [_tokenize(r['review_text']) for r in reviews]
    tfidf_vectors = _build_tfidf_vectors(docs_tokens)

    posting_list: dict[str, list[int]] = defaultdict(list)
    for idx, vec in enumerate(tfidf_vectors):
        for term in vec:
            posting_list[term].append(idx)

    max_cosine_sim = [0.0] * n
    top_matched_ids: list[list[str]] = [[] for _ in range(n)]
    high_sim_pairs: list[tuple[int, int, float]] = []

    for i in range(n):
        candidates: dict[int, float] = defaultdict(float)
        for term, wi in tfidf_vectors[i].items():
            for j in posting_list[term]:
                if j <= i:
                    continue
                candidates[j] += wi * tfidf_vectors[j][term]

        for j, sim in candidates.items():
            rounded = round(sim, 4)
            if rounded > max_cosine_sim[i]:
                max_cosine_sim[i] = rounded
            if rounded > max_cosine_sim[j]:
                max_cosine_sim[j] = rounded
            if rounded >= 0.55:
                top_matched_ids[i].append(reviews[j]['review_id'])
                top_matched_ids[j].append(reviews[i]['review_id'])
                high_sim_pairs.append((i, j, rounded))

    synthetic_results = [_compute_synthetic_score(r['review_text']) for r in reviews]
    timestamps_sec = [_parse_iso_seconds(r['timestamp']) for r in reviews]
    burst_window_sec = 30 * 60

    by_product: dict[str, list[int]] = defaultdict(list)
    by_reviewer: dict[str, list[int]] = defaultdict(list)
    for idx, r in enumerate(reviews):
        by_product[r['product_id']].append(idx)
        by_reviewer[r['reviewer_id']].append(idx)

    burst_counts = [1] * n
    burst_scores = [0.0] * n
    for indices in by_product.values():
        for i in indices:
            count = 1
            ri = reviews[i]['rating']
            for j in indices:
                if i == j:
                    continue
                rj = reviews[j]['rating']
                same_polarity = (ri >= 4 and rj >= 4) or (ri <= 2 and rj <= 2) or (ri == 3 and rj == 3)
                if abs(timestamps_sec[i] - timestamps_sec[j]) <= burst_window_sec and same_polarity:
                    count += 1
            burst_counts[i] = count
            burst_scores[i] = _clamp((count - 1) / 3.0, 0.0, 1.0)

    reviewer_rapid_counts = [1] * n
    for indices in by_reviewer.values():
        for i in indices:
            rapid = 1
            for j in indices:
                if i != j and abs(timestamps_sec[i] - timestamps_sec[j]) <= 45 * 60:
                    rapid += 1
            reviewer_rapid_counts[i] = rapid

    reviewer_adj: dict[str, set[str]] = defaultdict(set)

    def add_edge(u: str, v: str):
        if u != v:
            reviewer_adj[u].add(v)
            reviewer_adj[v].add(u)

    pair_counts: dict[tuple[str, str], int] = defaultdict(int)
    for indices in by_product.values():
        prod_reviewers = sorted({reviews[idx]['reviewer_id'] for idx in indices})
        if 2 <= len(prod_reviewers) <= 200:
            for a in range(len(prod_reviewers)):
                for b in range(a + 1, len(prod_reviewers)):
                    pair_counts[(prod_reviewers[a], prod_reviewers[b])] += 1
    for (u, v), overlap in pair_counts.items():
        if overlap >= 2:
            add_edge(u, v)

    for indices in by_product.values():
        for a in range(len(indices)):
            for b in range(a + 1, len(indices)):
                i, j = indices[a], indices[b]
                if abs(timestamps_sec[i] - timestamps_sec[j]) <= burst_window_sec and reviews[i]['rating'] == reviews[j]['rating']:
                    add_edge(reviews[i]['reviewer_id'], reviews[j]['reviewer_id'])

    for i, j, sim in high_sim_pairs:
        if sim >= 0.65:
            add_edge(reviews[i]['reviewer_id'], reviews[j]['reviewer_id'])

    reviewer_cluster_id: dict[str, int] = {}
    cluster_sizes: dict[int, int] = {}
    next_cluster = 1

    for reviewer in by_reviewer:
        if reviewer in reviewer_cluster_id or not reviewer_adj.get(reviewer):
            continue
        queue = deque([reviewer])
        component = []
        reviewer_cluster_id[reviewer] = next_cluster
        while queue:
            curr = queue.popleft()
            component.append(curr)
            for nxt in reviewer_adj[curr]:
                if nxt not in reviewer_cluster_id:
                    reviewer_cluster_id[nxt] = next_cluster
                    queue.append(nxt)
        if len(component) >= 2:
            cluster_sizes[next_cluster] = len(component)
            next_cluster += 1
        else:
            del reviewer_cluster_id[reviewer]

    feature_matrix: list[list[float]] = []
    for i, r in enumerate(reviews):
        cid = reviewer_cluster_id.get(r['reviewer_id'])
        csize = cluster_sizes.get(cid, 1) if cid is not None else 1
        cluster_feat = _clamp((csize - 1) / 3.0, 0.0, 1.0) if csize >= 2 else 0.0
        polarized_feat = 1.0 if r['rating'] in (1, 5) else 0.0
        rapid_feat = _clamp((reviewer_rapid_counts[i] - 1) / 2.0, 0.0, 1.0) if reviewer_rapid_counts[i] >= 2 else 0.0
        feature_matrix.append([
            round(burst_scores[i], 4),
            round(cluster_feat, 4),
            round(max_cosine_sim[i], 4),
            round(synthetic_results[i][0], 4),
            polarized_feat,
            round(rapid_feat, 4),
        ])

    by_store: dict[str, list[int]] = defaultdict(list)
    for idx, r in enumerate(reviews):
        by_store[r['store_node']].append(idx)

    node_updates = []
    for store_node, indices in by_store.items():
        local_features = [feature_matrix[idx] for idx in indices]
        has_labels = all(reviews[idx].get('ground_truth_label') is not None for idx in indices)
        if has_labels:
            targets = [1 if reviews[idx]['ground_truth_label'] == 1 else 0 for idx in indices]
            mode = 'supervised_csv_labels'
        else:
            targets = [1 if (x[0] + x[1] + x[2] + x[3]) >= 1.35 else 0 for x in local_features]
            mode = 'graph_consensus_calibration'

        local_bias, local_weights, delta_norm = _train_local_logistic_regression(
            local_features, targets, BASE_BIAS, BASE_WEIGHTS
        )
        node_updates.append({
            'store_node': store_node,
            'indices': indices,
            'local_bias': local_bias,
            'local_weights': local_weights,
            'delta_norm': delta_norm,
            'training_mode': mode,
        })

    global_bias = 0.0
    global_weights = [0.0] * len(BASE_WEIGHTS)
    for node in node_updates:
        share = len(node['indices']) / n if n > 0 else 0.0
        global_bias += share * node['local_bias']
        for j in range(len(global_weights)):
            global_weights[j] += share * node['local_weights'][j]

    global_bias = round(global_bias, 4)
    global_weights = [round(w, 4) for w in global_weights]

    flagged_count = medium_count = low_count = 0
    tp = fp = tn = fn = labeled_count = 0
    analyzed_reviews = []

    for i, r in enumerate(reviews):
        x = feature_matrix[i]
        contributions = []
        z = global_bias
        for j, (w, xi) in enumerate(zip(global_weights, x)):
            contrib = round(w * xi, 4)
            z += contrib
            contributions.append({
                'label': FEATURE_LABELS[j],
                'normalized_value': xi,
                'weight': w,
                'contribution': contrib,
            })

        risk_score = round(_sigmoid(z), 4)
        if risk_score >= 0.68:
            risk_level = 'High Risk'
            flagged_count += 1
        elif risk_score >= 0.40:
            risk_level = 'Medium Risk'
            medium_count += 1
        else:
            risk_level = 'Low Risk'
            low_count += 1

        gt = r.get('ground_truth_label')
        if gt is not None:
            labeled_count += 1
            pred_pos = risk_score >= 0.50
            act_pos = gt == 1
            if pred_pos and act_pos:
                tp += 1
            elif pred_pos and not act_pos:
                fp += 1
            elif not pred_pos and not act_pos:
                tn += 1
            else:
                fn += 1

        cid = reviewer_cluster_id.get(r['reviewer_id'])
        csize = cluster_sizes.get(cid, 1) if cid is not None else 1
        syn_score, lex_div, phrase_hits = synthetic_results[i]

        reasons = []
        if burst_counts[i] >= 2:
            reasons.append(
                f"Synchronized timing burst: {burst_counts[i]} matching-polarity reviews on {r['product_id']} within 30 minutes."
            )
        if cid is not None and csize >= 2:
            reasons.append(
                f"Part of coordinated reviewer Cluster #{cid} ({csize} linked accounts across co-reviews or bursts)."
            )
        if max_cosine_sim[i] >= 0.55:
            sample_matches = ', '.join(top_matched_ids[i][:3])
            reasons.append(
                f"High TF-IDF text similarity ({max_cosine_sim[i]:.2f}) with {len(top_matched_ids[i])} review(s) ({sample_matches})."
            )
        if phrase_hits >= 1 or syn_score >= 0.40:
            reasons.append(
                f"Synthetic template markers detected ({phrase_hits} generic phrase(s), lexical diversity {lex_div:.2f})."
            )
        if reviewer_rapid_counts[i] >= 2:
            reasons.append(
                f"Rapid account activity: reviewer posted {reviewer_rapid_counts[i]} reviews within 45 minutes."
            )
        if not reasons:
            reasons.append(
                "No coordinated burst, cluster overlap, or high cross-review text duplication detected."
            )

        analyzed_reviews.append({
            'review_id': r['review_id'],
            'reviewer_id': r['reviewer_id'],
            'product_id': r['product_id'],
            'store_node': r['store_node'],
            'rating': r['rating'],
            'timestamp': r['timestamp'],
            'review_text': r['review_text'],
            'ground_truth_label': gt,
            'risk_score': risk_score,
            'risk_level': risk_level,
            'cluster_id': cid,
            'cluster_size': csize,
            'burst_window_count': burst_counts[i],
            'max_tfidf_similarity': max_cosine_sim[i],
            'synthetic_score': round(syn_score, 4),
            'plain_reasons': reasons,
            'contributions': contributions,
        })

    # Bipartite graph nodes & edges for SVG rendering in JS
    reviewer_risks: dict[str, list[float]] = defaultdict(list)
    product_risks: dict[str, list[float]] = defaultdict(list)
    for rev in analyzed_reviews:
        reviewer_risks[rev['reviewer_id']].append(rev['risk_score'])
        product_risks[rev['product_id']].append(rev['risk_score'])

    sorted_reviewers = sorted(
        reviewer_risks.keys(),
        key=lambda rid: max(reviewer_risks[rid]),
        reverse=True,
    )[:28]
    sorted_products = sorted(
        product_risks.keys(),
        key=lambda pid: max(product_risks[pid]),
        reverse=True,
    )[:14]
    kept_reviewers = set(sorted_reviewers)
    kept_products = set(sorted_products)

    graph_nodes = []
    for idx, rid in enumerate(sorted_reviewers):
        avg_r = sum(reviewer_risks[rid]) / len(reviewer_risks[rid])
        graph_nodes.append({
            'id': f"R:{rid}",
            'label': rid,
            'kind': 'reviewer',
            'cluster_id': reviewer_cluster_id.get(rid),
            'avg_risk': round(avg_r, 3),
            'x': 150,
            'y': round(45 + idx * (350 / max(1, len(sorted_reviewers))), 1),
        })
    for idx, pid in enumerate(sorted_products):
        avg_p = sum(product_risks[pid]) / len(product_risks[pid])
        graph_nodes.append({
            'id': f"P:{pid}",
            'label': pid,
            'kind': 'product',
            'cluster_id': None,
            'avg_risk': round(avg_p, 3),
            'x': 570,
            'y': round(55 + idx * (330 / max(1, len(sorted_products))), 1),
        })

    graph_edges = []
    seen_edges = set()
    for rev in analyzed_reviews:
        if rev['reviewer_id'] in kept_reviewers and rev['product_id'] in kept_products:
            ek = (rev['reviewer_id'], rev['product_id'])
            if ek not in seen_edges:
                seen_edges.add(ek)
                graph_edges.append({
                    'source': f"R:{rev['reviewer_id']}",
                    'target': f"P:{rev['product_id']}",
                    'risk_score': rev['risk_score'],
                    'is_burst': rev['burst_window_count'] >= 2,
                })

    federated_nodes = []
    for node in node_updates:
        idxs = node['indices']
        node_flagged = sum(1 for idx in idxs if analyzed_reviews[idx]['risk_level'] == 'High Risk')
        avg_burst = sum(burst_scores[idx] for idx in idxs) / max(1, len(idxs))
        avg_sim = sum(max_cosine_sim[idx] for idx in idxs) / max(1, len(idxs))
        federated_nodes.append({
            'store_node': node['store_node'],
            'local_review_count': len(idxs),
            'local_flagged_count': node_flagged,
            'avg_burst_score': round(avg_burst, 3),
            'avg_similarity': round(avg_sim, 3),
            'weight_delta_norm': node['delta_norm'],
            'training_mode': node['training_mode'],
            'local_weights': {
                'bias': node['local_bias'],
                'weights': node['local_weights'],
            },
        })

    evaluation = None
    if labeled_count > 0:
        evaluation = {
            'labeled_count': labeled_count,
            'true_positives': tp,
            'false_positives': fp,
            'true_negatives': tn,
            'false_negatives': fn,
            'accuracy': round((tp + tn) / labeled_count, 4),
            'precision': round(tp / (tp + fp), 4) if (tp + fp) > 0 else 0.0,
            'recall': round(tp / (tp + fn), 4) if (tp + fn) > 0 else 0.0,
        }

    return {
        'total_reviews': n,
        'flagged_count': flagged_count,
        'medium_count': medium_count,
        'low_count': low_count,
        'node_count': len(federated_nodes),
        'cluster_count': len(cluster_sizes),
        'has_ground_truth': labeled_count > 0,
        'evaluation': evaluation,
        'global_weights': {
            'bias': global_bias,
            'weights': global_weights,
            'feature_names': FEATURE_LABELS,
        },
        'federated_nodes': federated_nodes,
        'graph': {
            'nodes': graph_nodes,
            'edges': graph_edges,
        },
        'reviews': analyzed_reviews,
    }


def score_candidate_against_batch(
    candidate: dict,
    existing_reviews: list[dict],
    global_weights: dict,
) -> dict:
    """Score a single What-If review against an existing batch using its trained FedAvg weights."""
    all_texts = [r['review_text'] for r in existing_reviews] + [candidate['review_text']]
    vectors = _build_tfidf_vectors([_tokenize(t) for t in all_texts])
    cand_vec = vectors[-1]

    max_sim = 0.0
    matched_ids = []
    for idx, existing in enumerate(existing_reviews):
        sim = round(_cosine_sim(cand_vec, vectors[idx]), 4)
        if sim > max_sim:
            max_sim = sim
        if sim >= 0.55:
            matched_ids.append(existing['review_id'])

    syn_score, lex_div, phrase_hits = _compute_synthetic_score(candidate['review_text'])
    cand_ts = _parse_iso_seconds(candidate['timestamp'])
    burst_window_sec = 30 * 60
    cand_rating = float(candidate['rating'])

    burst_count = 1
    existing_cluster_id = None
    existing_cluster_size = 1
    rapid_count = 1

    for r in existing_reviews:
        r_ts = _parse_iso_seconds(r['timestamp'])
        if r['product_id'] == candidate['product_id']:
            rr = float(r['rating'])
            same_polarity = (cand_rating >= 4 and rr >= 4) or (cand_rating <= 2 and rr <= 2) or (cand_rating == 3 and rr == 3)
            if abs(cand_ts - r_ts) <= burst_window_sec and same_polarity:
                burst_count += 1
        if r['reviewer_id'] == candidate['reviewer_id']:
            if abs(cand_ts - r_ts) <= 45 * 60:
                rapid_count += 1
            if r.get('cluster_id'):
                existing_cluster_id = r['cluster_id']
                existing_cluster_size = max(existing_cluster_size, r.get('cluster_size', 1))

    burst_feat = round(_clamp((burst_count - 1) / 3.0, 0.0, 1.0), 4)
    cluster_feat = round(_clamp((existing_cluster_size - 1) / 3.0, 0.0, 1.0), 4) if existing_cluster_size >= 2 else 0.0
    polarized_feat = 1.0 if cand_rating in (1.0, 5.0) else 0.0
    rapid_feat = round(_clamp((rapid_count - 1) / 2.0, 0.0, 1.0), 4) if rapid_count >= 2 else 0.0

    features = [burst_feat, cluster_feat, round(max_sim, 4), round(syn_score, 4), polarized_feat, rapid_feat]
    weights = global_weights.get('weights', BASE_WEIGHTS)
    bias = float(global_weights.get('bias', BASE_BIAS))

    z = bias
    contributions = []
    for idx, (w, xi) in enumerate(zip(weights, features)):
        contrib = round(float(w) * xi, 4)
        z += contrib
        contributions.append({
            'label': FEATURE_LABELS[idx],
            'normalized_value': xi,
            'weight': float(w),
            'contribution': contrib,
        })

    risk_score = round(_sigmoid(z), 4)
    risk_level = 'High Risk' if risk_score >= 0.68 else ('Medium Risk' if risk_score >= 0.40 else 'Low Risk')

    reasons = []
    if burst_count >= 2:
        reasons.append(f"Synchronized timing burst: {burst_count} matching-polarity reviews on {candidate['product_id']} within 30 minutes.")
    if existing_cluster_id:
        reasons.append(f"Reviewer belongs to coordinated Cluster #{existing_cluster_id} ({existing_cluster_size} accounts).")
    if max_sim >= 0.55:
        reasons.append(f"High TF-IDF text similarity ({max_sim:.2f}) with {', '.join(matched_ids[:3])}.")
    if phrase_hits >= 1 or syn_score >= 0.40:
        reasons.append(f"Synthetic template markers detected ({phrase_hits} generic phrase(s), lexical diversity {lex_div:.2f}).")
    if rapid_count >= 2:
        reasons.append(f"Rapid account activity: {rapid_count} reviews within 45 minutes.")
    if not reasons:
        reasons.append("No burst timing, cluster overlap, or high template duplication detected.")

    return {
        'risk_score': risk_score,
        'risk_level': risk_level,
        'burst_window_count': burst_count,
        'max_tfidf_similarity': round(max_sim, 4),
        'synthetic_score': round(syn_score, 4),
        'plain_reasons': reasons,
        'contributions': contributions,
    }
