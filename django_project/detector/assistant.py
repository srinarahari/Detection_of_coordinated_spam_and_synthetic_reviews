"""
Pure-Python AI Assistant, Compact CSV Summary Inspector, and Safe HTTPS CSV Importer
Uses keyless free public AI endpoints and keeps full raw CSV files local.
"""

from __future__ import annotations

import ipaddress
import json
import socket
import urllib.error
import urllib.parse
import urllib.request

from .algorithms import run_federated_detection
from .csv_validator import validate_and_parse_csv
from .models import AnalysisBatch

DEVTOOLBOX_AI_URL = 'https://devtoolbox-api.devtoolbox-api.workers.dev/ai/generate'
POLLINATIONS_AI_URL = 'https://text.pollinations.ai/openai'

MAX_REMOTE_CSV_BYTES = 5 * 1024 * 1024


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _is_blocked_ip(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return True
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def fetch_safe_public_csv(raw_url: str) -> tuple[str | None, str | None, int, list[str]]:
    """Download and validate a public HTTPS CSV without allowing local/private network access."""
    parsed = urllib.parse.urlparse((raw_url or '').strip())
    if parsed.scheme.lower() != 'https' or not parsed.hostname:
        return None, None, 0, ['Please enter a valid public https:// URL pointing to a CSV file.']

    host = parsed.hostname.lower()
    if host in ('localhost', '127.0.0.1', '::1') or host.endswith('.local') or host.endswith('.internal'):
        return None, None, 0, ['Local or private hostnames are blocked for security.']

    try:
        addr_info = socket.getaddrinfo(host, parsed.port or 443, type=socket.SOCK_STREAM)
    except OSError:
        return None, None, 0, ['Could not resolve that hostname.']

    if not addr_info:
        return None, None, 0, ['Could not resolve that hostname.']

    for info in addr_info:
        ip_str = info[4][0]
        if _is_blocked_ip(ip_str):
            return None, None, 0, ['Links pointing to private or local network IP addresses are blocked.']

    opener = urllib.request.build_opener(_NoRedirectHandler())
    req = urllib.request.Request(
        parsed.geturl(),
        headers={
            'User-Agent': 'FedReview-Guard-Django/1.0',
            'Accept': 'text/csv,text/plain,*/*',
        },
        method='GET',
    )

    try:
        with opener.open(req, timeout=8) as resp:
            if resp.status != 200:
                return None, None, 0, [f"Remote server returned HTTP {resp.status}."]
            raw_bytes = resp.read(MAX_REMOTE_CSV_BYTES + 1)
    except urllib.error.HTTPError as exc:
        if 300 <= exc.code < 400:
            return None, None, 0, ['Redirects are not followed for security. Use the direct final HTTPS CSV URL.']
        return None, None, 0, [f"Remote server returned HTTP {exc.code}."]
    except Exception:
        return None, None, 0, ['Could not fetch CSV from that URL within 8 seconds.']

    if len(raw_bytes) > MAX_REMOTE_CSV_BYTES:
        return None, None, 0, ['Remote CSV file exceeds the 5 MB online import limit.']

    try:
        csv_text = raw_bytes.decode('utf-8-sig')
    except UnicodeDecodeError:
        return None, None, 0, ['Downloaded file is not valid UTF-8 CSV text.']

    rows, errors = validate_and_parse_csv(csv_text)
    if errors:
        return None, None, 0, errors

    file_name = (parsed.path.rsplit('/', 1)[-1] or 'online_reviews.csv')[:120]
    return csv_text, file_name, len(rows), []


def inspect_csv_summary(file_name: str, csv_text: str) -> dict:
    """Validate and run local analysis, returning only a compact summary (never full raw CSV)."""
    clean_name = (file_name or 'uploaded.csv').strip()[:120]
    rows, errors = validate_and_parse_csv(csv_text)
    if errors:
        return {
            'file_name': clean_name,
            'valid': False,
            'row_count': 0,
            'node_count': 0,
            'flagged_count': 0,
            'medium_count': 0,
            'low_count': 0,
            'cluster_count': 0,
            'errors': errors[:6],
            'stores': [],
            'top_flagged': [],
        }

    result = run_federated_detection(rows)
    sorted_reviews = sorted(result['reviews'], key=lambda r: r['risk_score'], reverse=True)
    return {
        'file_name': clean_name,
        'valid': True,
        'row_count': result['total_reviews'],
        'node_count': result['node_count'],
        'flagged_count': result['flagged_count'],
        'medium_count': result['medium_count'],
        'low_count': result['low_count'],
        'cluster_count': result['cluster_count'],
        'errors': [],
        'stores': [
            {
                'store_node': n['store_node'],
                'local_review_count': n['local_review_count'],
                'local_flagged_count': n['local_flagged_count'],
            }
            for n in result['federated_nodes'][:6]
        ],
        'top_flagged': [
            {
                'review_id': r['review_id'],
                'reviewer_id': r['reviewer_id'],
                'product_id': r['product_id'],
                'store_node': r['store_node'],
                'rating': r['rating'],
                'risk_score': r['risk_score'],
                'risk_level': r['risk_level'],
                'cluster_id': r['cluster_id'],
                'plain_reasons': r['plain_reasons'][:2],
            }
            for r in sorted_reviews[:5]
        ],
    }


def build_history_context_for_user(user, batch_ids: list[int] | None = None) -> str:
    """Build compact grounded context from the user's SQLite History without leaking raw CSVs."""
    if not user or not user.is_authenticated:
        return ''

    recent_batches = list(AnalysisBatch.objects.filter(owner=user).order_by('-created_at')[:10])
    if not recent_batches:
        return '\n=== SAVED HISTORY ===\nNo saved batches yet for this analyst.'

    lines = ['\n=== SAVED HISTORY CATALOG ===']
    for b in recent_batches:
        lines.append(
            f"- Batch #{b.id} \"{b.title}\" ({b.total_reviews} reviews, {b.flagged_count} high risk, {b.node_count} stores, {b.cluster_count} clusters)"
        )

    selected_ids = batch_ids or [recent_batches[0].id]
    for bid in selected_ids[:3]:
        batch = AnalysisBatch.objects.filter(id=bid, owner=user).first()
        if not batch:
            continue
        lines.append(f"\n=== ATTACHED BATCH #{batch.id}: \"{batch.title}\" ===")
        lines.append(
            f"Summary: {batch.total_reviews} reviews | High Risk: {batch.flagged_count} | Medium: {batch.medium_count} | Low: {batch.low_count} | Clusters: {batch.cluster_count}"
        )
        if batch.evaluation_json:
            ev = batch.evaluation_json
            lines.append(
                f"Evaluation: accuracy={ev.get('accuracy')}, precision={ev.get('precision')}, recall={ev.get('recall')}"
            )
        for node in batch.federated_nodes.all()[:6]:
            lines.append(
                f"- Store {node.store_node}: {node.local_review_count} reviews, {node.local_flagged_count} flagged, avg_burst={node.avg_burst_score}, avg_sim={node.avg_similarity}"
            )
        for rev in batch.review_results.order_by('-risk_score')[:5]:
            reasons = '; '.join((rev.signals_json or {}).get('plain_reasons', [])[:2])
            lines.append(
                f"- Review {rev.review_id} ({rev.store_node}, {rev.reviewer_id} -> {rev.product_id}): risk={rev.risk_score:.2f} ({rev.risk_level}) | {reasons}"
            )

    return '\n'.join(lines)


def _format_csv_summary_context(summary: dict | None) -> str:
    if not summary:
        return ''
    name = str(summary.get('file_name') or 'uploaded.csv')[:120]
    if not summary.get('valid'):
        errs = '\n'.join(f"- {e}" for e in summary.get('errors', [])[:5])
        return f"\n=== COMPACT CSV SUMMARY (NEEDS FIXING): \"{name}\" ===\n{errs}"

    lines = [
        f"\n=== COMPACT CSV SUMMARY (WHOLE CSV NOT SENT): \"{name}\" ===",
        f"Rows: {summary.get('row_count')} | High Risk: {summary.get('flagged_count')} | Low Risk: {summary.get('low_count')} | Clusters: {summary.get('cluster_count')}",
    ]
    for st in summary.get('stores', [])[:6]:
        lines.append(f"- {st['store_node']}: {st['local_review_count']} reviews, {st['local_flagged_count']} flagged")
    for rev in summary.get('top_flagged', [])[:5]:
        reasons = '; '.join(rev.get('plain_reasons', [])[:2])
        lines.append(
            f"- {rev['review_id']} ({rev['store_node']}, {rev['reviewer_id']} -> {rev['product_id']}): risk={rev['risk_score']:.2f} | {reasons}"
        )
    return '\n'.join(lines)


def ask_free_public_ai(
    message: str,
    history: list[dict] | None,
    user,
    batch_ids: list[int] | None = None,
    csv_summary: dict | None = None,
    simple_mode: bool = True,
) -> str:
    """Query keyless free public AI APIs grounded in History and compact CSV summary."""
    tone = (
        "Explain everything in super simple, everyday words in 1-2 short sentences first, followed by 2-4 crisp bullet points. Briefly explain technical terms like FedAvg or TF-IDF in plain words."
        if simple_mode
        else "Give a clear, technical summary citing FedAvg store weights, TF-IDF cosine similarity, bipartite clusters, and 30-minute burst windows."
    )
    system_prompt = (
        "You are the FedReview Guard Analyst Assistant helping users understand fake/coordinated review detection and clear doubts.\n"
        f"STYLE: {tone}\n"
        "PROJECT FACTS: Detects coordinated spam across Restaurants, Hotels, Movies, Electronics, Clothing, and Multi-Domain datasets using Bipartite Clusters, 30-min bursts, TF-IDF similarity, synthetic cues, and FedAvg across store_node partitions.\n"
        "ACCURACY: Ground data-specific claims strictly in the History or Compact CSV Summary context below. Never invent review IDs or numbers."
        + build_history_context_for_user(user, batch_ids)
        + _format_csv_summary_context(csv_summary)
    )

    chat_messages = [{'role': 'system', 'content': system_prompt}]
    for turn in (history or [])[-8:]:
        role = 'assistant' if turn.get('role') in ('model', 'assistant') else 'user'
        text = str(turn.get('text') or '').strip()
        if text:
            chat_messages.append({'role': role, 'content': text[:2000]})
    chat_messages.append({'role': 'user', 'content': message.strip()[:2000]})

    # Primary keyless public endpoint
    try:
        payload = json.dumps({
            'model': '@cf/meta/llama-3.2-3b-instruct',
            'messages': chat_messages,
            'max_tokens': 700,
        }).encode('utf-8')
        req = urllib.request.Request(
            DEVTOOLBOX_AI_URL,
            data=payload,
            headers={'Content-Type': 'application/json', 'User-Agent': 'FedReview-Guard-Django/1.0'},
            method='POST',
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read().decode('utf-8'))
            answer = (
                data.get('response')
                or (data.get('result') or {}).get('response')
                or ''
            ).strip()
            if answer:
                return answer
    except Exception:
        pass

    # Fallback keyless public endpoint
    try:
        payload = json.dumps({
            'model': 'openai',
            'messages': chat_messages,
            'seed': 42,
        }).encode('utf-8')
        req = urllib.request.Request(
            POLLINATIONS_AI_URL,
            data=payload,
            headers={'Content-Type': 'application/json', 'User-Agent': 'FedReview-Guard-Django/1.0'},
            method='POST',
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read().decode('utf-8'))
            choices = data.get('choices') or []
            if choices:
                content = (choices[0].get('message') or {}).get('content', '').strip()
                if content:
                    return content
    except Exception:
        pass

    return (
        "The free public AI endpoint is temporarily busy. "
        "Meanwhile, your local Python detector and SQLite history remain 100% available—check the Risk Score, Burst Count, and Plain Reasons directly in the Review Inspector."
    )
