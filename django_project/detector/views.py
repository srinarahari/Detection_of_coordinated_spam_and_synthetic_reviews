"""Django views connecting auth, CSV validation, algorithms, What-If simulator, AI assistant, and SQLite."""

import json

from django.contrib import messages
from django.contrib.auth import login
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_GET, require_POST

from .algorithms import run_federated_detection, score_candidate_against_batch
from .assistant import ask_free_public_ai, fetch_safe_public_csv, inspect_csv_summary
from .csv_validator import validate_and_parse_csv
from .forms import AnalystRegisterForm, CsvAnalysisForm
from .models import AnalysisBatch, FederatedNodeSummary, ReviewResult
from .sample_data import SAMPLE_DATASETS, get_sample_dataset


def home(request):
    """Render project overview page."""
    return render(request, 'detector/home.html')


def documentation_view(request):
    """Render architecture, SQLite schema, assumptions, and VS Code guide."""
    return render(request, 'detector/documentation.html')


def register_view(request):
    """Register a new analyst account and log them in."""
    if request.user.is_authenticated:
        return redirect('detector:analyze')

    if request.method == 'POST':
        form = AnalystRegisterForm(request.POST)
        if form.is_valid():
            user = form.save()
            login(request, user)
            messages.success(request, 'Analyst account created successfully.')
            return redirect('detector:analyze')
    else:
        form = AnalystRegisterForm()

    return render(request, 'detector/register.html', {'form': form})


@login_required
def download_sample_csv(request):
    """Download any of the 6 category demonstration CSV files."""
    dataset = get_sample_dataset(request.GET.get('dataset'))
    response = HttpResponse(dataset['csv_text'], content_type='text/csv; charset=utf-8')
    response['Content-Disposition'] = f'attachment; filename="{dataset["file_name"]}"'
    return response


@require_GET
def sample_csv_preview_api(request):
    """Return metadata and CSV text for any demonstration dataset."""
    dataset = get_sample_dataset(request.GET.get('dataset'))
    return JsonResponse({
        'dataset': {
            'id': dataset['id'],
            'name': dataset['name'],
            'category': dataset['category'],
            'description': dataset['description'],
            'row_count': dataset['row_count'],
            'node_count': dataset['node_count'],
            'file_name': dataset['file_name'],
        },
        'csv_text': dataset['csv_text'],
    })


@login_required
@require_POST
def fetch_csv_url_api(request):
    """Safely fetch and validate a public HTTPS CSV link."""
    try:
        body = json.loads(request.body.decode('utf-8') or '{}')
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON payload.'}, status=400)

    csv_text, file_name, row_count, errors = fetch_safe_public_csv(str(body.get('url') or ''))
    if errors or not csv_text:
        return JsonResponse({'error': errors[0] if errors else 'Invalid remote CSV.', 'details': errors}, status=400)

    return JsonResponse({
        'csv_text': csv_text,
        'file_name': file_name,
        'row_count': row_count,
    })


@login_required
def analyze_view(request):
    """Handle CSV upload, URL import, or category sample load and persist results to SQLite."""
    validation_errors = []

    if request.method == 'POST':
        form = CsvAnalysisForm(request.POST, request.FILES)
        if form.is_valid():
            title = form.cleaned_data['title'].strip()
            dataset_id = form.cleaned_data.get('dataset_id') or 'restaurants'
            use_demo = form.cleaned_data['use_demo']
            uploaded_file = form.cleaned_data['csv_file']
            pasted_text = form.cleaned_data['csv_text'] or ''
            submitted_source = form.cleaned_data.get('source_type') or 'csv_upload'

            if use_demo:
                ds = get_sample_dataset(dataset_id)
                csv_payload = ds['csv_text']
                source_type = 'demo_yelp'
                if not title or title == 'Multi-Category Review Fraud Audit':
                    title = f"Demonstration Dataset — {ds['name']}"
            elif uploaded_file is not None:
                try:
                    csv_payload = uploaded_file.read().decode('utf-8-sig')
                except UnicodeDecodeError:
                    csv_payload = ''
                    validation_errors.append('Uploaded file must be UTF-8 encoded CSV text.')
                source_type = 'csv_upload'
            else:
                csv_payload = pasted_text
                source_type = submitted_source if submitted_source in ('csv_upload', 'demo_yelp', 'url_import') else 'csv_upload'

            if not validation_errors:
                parsed_rows, errors = validate_and_parse_csv(csv_payload)
                if errors:
                    validation_errors.extend(errors)
                else:
                    result = run_federated_detection(parsed_rows)
                    with transaction.atomic():
                        batch = AnalysisBatch.objects.create(
                            owner=request.user,
                            title=title,
                            source_type=source_type,
                            total_reviews=result['total_reviews'],
                            flagged_count=result['flagged_count'],
                            medium_count=result['medium_count'],
                            low_count=result['low_count'],
                            node_count=result['node_count'],
                            cluster_count=result['cluster_count'],
                            has_ground_truth=result['has_ground_truth'],
                            evaluation_json=result['evaluation'],
                            global_weights_json=result['global_weights'],
                            graph_json=result['graph'],
                        )

                        FederatedNodeSummary.objects.bulk_create([
                            FederatedNodeSummary(
                                batch=batch,
                                store_node=node['store_node'],
                                local_review_count=node['local_review_count'],
                                local_flagged_count=node['local_flagged_count'],
                                avg_burst_score=node['avg_burst_score'],
                                avg_similarity=node['avg_similarity'],
                                weight_delta_norm=node['weight_delta_norm'],
                                training_mode=node['training_mode'],
                                local_weights_json=node['local_weights'],
                            )
                            for node in result['federated_nodes']
                        ])

                        ReviewResult.objects.bulk_create([
                            ReviewResult(
                                batch=batch,
                                review_id=rev['review_id'],
                                reviewer_id=rev['reviewer_id'],
                                product_id=rev['product_id'],
                                store_node=rev['store_node'],
                                rating=rev['rating'],
                                timestamp=rev['timestamp'],
                                review_text=rev['review_text'],
                                ground_truth_label=rev['ground_truth_label'],
                                risk_score=rev['risk_score'],
                                risk_level=rev['risk_level'],
                                cluster_id=rev['cluster_id'],
                                cluster_size=rev['cluster_size'],
                                burst_window_count=rev['burst_window_count'],
                                max_tfidf_similarity=rev['max_tfidf_similarity'],
                                synthetic_score=rev['synthetic_score'],
                                signals_json={
                                    'plain_reasons': rev['plain_reasons'],
                                    'contributions': rev['contributions'],
                                },
                            )
                            for rev in result['reviews']
                        ])

                    return redirect('detector:results', batch_id=batch.id)
    else:
        form = CsvAnalysisForm()

    return render(
        request,
        'detector/analyze.html',
        {
            'form': form,
            'validation_errors': validation_errors,
            'sample_datasets': SAMPLE_DATASETS,
        },
    )


@login_required
def results_view(request, batch_id: int):
    """Display explainable detection results, interactive JS graph, threshold tuning, and What-If simulator."""
    batch = get_object_or_404(AnalysisBatch, id=batch_id)
    if batch.owner != request.user and not request.user.is_superuser:
        raise PermissionDenied('You do not have permission to view this batch.')

    risk_filter = request.GET.get('risk', 'all')
    all_reviews = list(batch.review_results.all())
    if risk_filter in ('High Risk', 'Medium Risk', 'Low Risk'):
        reviews_list = [r for r in all_reviews if r.risk_level == risk_filter]
    elif risk_filter == 'clustered':
        reviews_list = [r for r in all_reviews if r.cluster_id is not None]
    else:
        reviews_list = all_reviews

    reviews_payload = [
        {
            'review_id': r.review_id,
            'reviewer_id': r.reviewer_id,
            'product_id': r.product_id,
            'store_node': r.store_node,
            'rating': r.rating,
            'timestamp': r.timestamp,
            'review_text': r.review_text,
            'ground_truth_label': r.ground_truth_label,
            'risk_score': r.risk_score,
            'risk_level': r.risk_level,
            'cluster_id': r.cluster_id,
            'cluster_size': r.cluster_size,
            'burst_window_count': r.burst_window_count,
            'max_tfidf_similarity': r.max_tfidf_similarity,
            'synthetic_score': r.synthetic_score,
            'plain_reasons': (r.signals_json or {}).get('plain_reasons', []),
            'contributions': (r.signals_json or {}).get('contributions', []),
        }
        for r in all_reviews
    ]

    return render(
        request,
        'detector/results.html',
        {
            'batch': batch,
            'nodes': batch.federated_nodes.all(),
            'reviews': reviews_list,
            'risk_filter': risk_filter,
            'graph_json_data': json.dumps(batch.graph_json or {'nodes': [], 'edges': []}),
            'reviews_json_data': json.dumps(reviews_payload),
        },
    )


@login_required
@require_POST
def simulate_review_api(request, batch_id: int):
    """Score a hypothetical What-If review against a saved batch using its FedAvg weights."""
    batch = get_object_or_404(AnalysisBatch, id=batch_id)
    if batch.owner != request.user and not request.user.is_superuser:
        return JsonResponse({'error': 'Permission denied.'}, status=403)

    try:
        body = json.loads(request.body.decode('utf-8') or '{}')
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON payload.'}, status=400)

    reviewer_id = str(body.get('reviewer_id') or '').strip()
    product_id = str(body.get('product_id') or '').strip()
    timestamp = str(body.get('timestamp') or '').strip()
    review_text = str(body.get('review_text') or '').strip()
    try:
        rating = float(body.get('rating', 5))
    except (TypeError, ValueError):
        return JsonResponse({'error': 'Rating must be between 1 and 5.'}, status=400)

    if not reviewer_id or not product_id or not timestamp or len(review_text) < 4 or not (1 <= rating <= 5):
        return JsonResponse({'error': 'Provide reviewer_id, product_id, valid rating (1-5), ISO timestamp, and review text.'}, status=400)

    existing_reviews = list(
        batch.review_results.values(
            'review_id', 'reviewer_id', 'product_id', 'rating', 'timestamp', 'review_text', 'cluster_id', 'cluster_size'
        )
    )
    try:
        scored = score_candidate_against_batch(
            {
                'reviewer_id': reviewer_id,
                'product_id': product_id,
                'rating': rating,
                'timestamp': timestamp,
                'review_text': review_text,
            },
            existing_reviews,
            batch.global_weights_json,
        )
    except ValueError:
        return JsonResponse({'error': 'Timestamp must be a valid ISO-8601 date string.'}, status=400)

    return JsonResponse(scored)


@login_required
def history_view(request):
    """Show private SQLite history of batches owned by the logged-in analyst."""
    batches = AnalysisBatch.objects.filter(owner=request.user)
    return render(request, 'detector/history.html', {'batches': batches})


@login_required
@require_POST
def delete_batch_view(request, batch_id: int):
    """Delete a batch owned by the user (or any batch if superuser)."""
    batch = get_object_or_404(AnalysisBatch, id=batch_id)
    if batch.owner != request.user and not request.user.is_superuser:
        raise PermissionDenied('You do not have permission to delete this batch.')
    batch.delete()
    messages.info(request, f"Deleted batch '{batch.title}'.")
    return redirect('detector:history')


@require_GET
def history_list_api(request):
    """Return user's saved batches for the AI Assistant History picker."""
    if not request.user.is_authenticated:
        return JsonResponse({'batches': []})
    batches = AnalysisBatch.objects.filter(owner=request.user).order_by('-created_at')[:15]
    return JsonResponse({
        'batches': [
            {
                'id': b.id,
                'title': b.title,
                'total_reviews': b.total_reviews,
                'flagged_count': b.flagged_count,
                'cluster_count': b.cluster_count,
            }
            for b in batches
        ]
    })


@require_POST
def assistant_inspect_csv_api(request):
    """Compute a compact summary for an attached CSV without exposing raw rows to the AI."""
    try:
        body = json.loads(request.body.decode('utf-8') or '{}')
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON payload.'}, status=400)

    file_name = str(body.get('file_name') or 'uploaded.csv')
    csv_text = str(body.get('csv_text') or '')
    summary = inspect_csv_summary(file_name, csv_text)
    return JsonResponse({'inspection': summary})


@require_POST
def assistant_chat_api(request):
    """Answer user doubts using free public AI grounded in SQLite History + compact CSV summary."""
    try:
        body = json.loads(request.body.decode('utf-8') or '{}')
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON payload.'}, status=400)

    message = str(body.get('message') or '').strip()
    if not message:
        return JsonResponse({'error': 'Message is required.'}, status=400)

    raw_batch_ids = body.get('batch_ids') or []
    batch_ids = [int(bid) for bid in raw_batch_ids if isinstance(bid, int) or str(bid).isdigit()]
    csv_summary = body.get('csv_summary') if isinstance(body.get('csv_summary'), dict) else None
    history = body.get('history') if isinstance(body.get('history'), list) else []
    simple_mode = bool(body.get('simple_mode', True))

    reply = ask_free_public_ai(
        message=message,
        history=history,
        user=request.user,
        batch_ids=batch_ids,
        csv_summary=csv_summary,
        simple_mode=simple_mode,
    )
    return JsonResponse({'reply': reply})
