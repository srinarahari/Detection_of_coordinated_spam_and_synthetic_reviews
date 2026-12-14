"""Django Admin registrations for reviewing saved batches, store nodes, and review results."""

from django.contrib import admin
from .models import AnalysisBatch, FederatedNodeSummary, ReviewResult


@admin.register(AnalysisBatch)
class AnalysisBatchAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'title',
        'owner',
        'source_type',
        'total_reviews',
        'flagged_count',
        'node_count',
        'cluster_count',
        'created_at',
    )
    list_filter = ('source_type', 'has_ground_truth', 'created_at')
    search_fields = ('title', 'owner__username')
    readonly_fields = ('created_at',)


@admin.register(FederatedNodeSummary)
class FederatedNodeSummaryAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'batch',
        'store_node',
        'local_review_count',
        'local_flagged_count',
        'avg_burst_score',
        'avg_similarity',
        'training_mode',
    )
    list_filter = ('training_mode', 'store_node')
    search_fields = ('store_node', 'batch__title')


@admin.register(ReviewResult)
class ReviewResultAdmin(admin.ModelAdmin):
    list_display = (
        'review_id',
        'batch',
        'reviewer_id',
        'product_id',
        'store_node',
        'risk_score',
        'risk_level',
        'cluster_id',
    )
    list_filter = ('risk_level', 'store_node')
    search_fields = ('review_id', 'reviewer_id', 'product_id', 'review_text')
