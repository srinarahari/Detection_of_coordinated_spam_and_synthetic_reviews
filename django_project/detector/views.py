"""Django views connecting authentication, CSV validation, algorithm execution, and SQLite persistence."""

from django.contrib import messages
from django.contrib.auth import login
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_POST

from .algorithms import run_federated_detection
from .csv_validator import validate_and_parse_csv
from .forms import AnalystRegisterForm, CsvAnalysisForm
from .models import AnalysisBatch, FederatedNodeSummary, ReviewResult
from .sample_data import SAMPLE_YELP_CSV


def home(request):
    """Render project overview page."""
    return render(request, 'detector/home.html')


def documentation_view(request):
    """Render architecture, schema, assumptions, limitations, and future improvements."""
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
    """Download the clearly labeled demonstration Yelp CSV file."""
    response = HttpResponse(SAMPLE_YELP_CSV, content_type='text/csv; charset=utf-8')
    response['Content-Disposition'] = 'attachment; filename="yelp_federated_demo.csv"'
    return response


@login_required
def analyze_view(request):
    """Handle CSV file upload / demo load, run server validation, and save results to SQLite."""
    validation_errors = []

    if request.method == 'POST':
        form = CsvAnalysisForm(request.POST, request.FILES)
        if form.is_valid():
            title = form.cleaned_data['title'].strip()
            use_demo = form.cleaned_data['use_demo']
            uploaded_file = form.cleaned_data['csv_file']
            pasted_text = form.cleaned_data['csv_text'] or ''

            if use_demo:
                csv_payload = SAMPLE_YELP_CSV
                source_type = 'demo_yelp'
            elif uploaded_file is not None:
                try:
                    csv_payload = uploaded_file.read().decode('utf-8-sig')
                except UnicodeDecodeError:
                    csv_payload = ''
                    validation_errors.append('Uploaded file must be UTF-8 encoded CSV text.')
                source_type = 'csv_upload'
            else:
                csv_payload = pasted_text
                source_type = 'csv_upload'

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
        {'form': form, 'validation_errors': validation_errors},
    )


@login_required
def results_view(request, batch_id: int):
    """Display explainable detection results and FedAvg breakdown for an authorized user."""
    batch = get_object_or_404(AnalysisBatch, id=batch_id)
    if batch.owner != request.user and not request.user.is_superuser:
        raise PermissionDenied('You do not have permission to view this batch.')

    risk_filter = request.GET.get('risk', 'all')
    reviews_qs = batch.review_results.all()
    if risk_filter in ('High Risk', 'Medium Risk', 'Low Risk'):
        reviews_qs = reviews_qs.filter(risk_level=risk_filter)
    elif risk_filter == 'clustered':
        reviews_qs = reviews_qs.filter(cluster_id__isnull=False)

    return render(
        request,
        'detector/results.html',
        {
            'batch': batch,
            'nodes': batch.federated_nodes.all(),
            'reviews': reviews_qs,
            'risk_filter': risk_filter,
        },
    )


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
