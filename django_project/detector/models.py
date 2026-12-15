"""SQLite models for storing submitted review CSV batches, federated nodes, and review signals."""

from django.conf import settings
from django.db import models


class AnalysisBatch(models.Model):
    SOURCE_CHOICES = [
        ('csv_upload', 'Uploaded CSV'),
        ('demo_yelp', 'Demonstration Dataset'),
        ('url_import', 'Online URL CSV'),
    ]

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='analysis_batches',
    )
    title = models.CharField(max_length=120)
    source_type = models.CharField(max_length=20, choices=SOURCE_CHOICES, default='csv_upload')
    total_reviews = models.PositiveIntegerField()
    flagged_count = models.PositiveIntegerField()
    medium_count = models.PositiveIntegerField()
    low_count = models.PositiveIntegerField()
    node_count = models.PositiveIntegerField()
    cluster_count = models.PositiveIntegerField()
    has_ground_truth = models.BooleanField(default=False)
    evaluation_json = models.JSONField(null=True, blank=True)
    global_weights_json = models.JSONField()
    graph_json = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.title} ({self.owner.username})"


class FederatedNodeSummary(models.Model):
    batch = models.ForeignKey(
        AnalysisBatch,
        on_delete=models.CASCADE,
        related_name='federated_nodes',
    )
    store_node = models.CharField(max_length=100)
    local_review_count = models.PositiveIntegerField()
    local_flagged_count = models.PositiveIntegerField()
    avg_burst_score = models.FloatField()
    avg_similarity = models.FloatField()
    weight_delta_norm = models.FloatField()
    training_mode = models.CharField(max_length=40)
    local_weights_json = models.JSONField()

    def __str__(self):
        return f"{self.store_node} (Batch #{self.batch_id})"


class ReviewResult(models.Model):
    batch = models.ForeignKey(
        AnalysisBatch,
        on_delete=models.CASCADE,
        related_name='review_results',
    )
    review_id = models.CharField(max_length=80)
    reviewer_id = models.CharField(max_length=80)
    product_id = models.CharField(max_length=80)
    store_node = models.CharField(max_length=100)
    rating = models.FloatField()
    timestamp = models.CharField(max_length=64)
    review_text = models.TextField()
    ground_truth_label = models.IntegerField(null=True, blank=True)
    risk_score = models.FloatField()
    risk_level = models.CharField(max_length=20)
    cluster_id = models.IntegerField(null=True, blank=True)
    cluster_size = models.PositiveIntegerField(default=1)
    burst_window_count = models.PositiveIntegerField(default=1)
    max_tfidf_similarity = models.FloatField()
    synthetic_score = models.FloatField()
    signals_json = models.JSONField()

    class Meta:
        ordering = ['-risk_score']

    def __str__(self):
        return f"{self.review_id} - {self.risk_level} ({self.risk_score:.2f})"
