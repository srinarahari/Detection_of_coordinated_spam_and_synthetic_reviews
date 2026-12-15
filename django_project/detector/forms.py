"""Django forms for analyst registration and multi-domain CSV batch analysis."""

from django import forms
from django.contrib.auth.forms import UserCreationForm
from django.contrib.auth.models import User

from .sample_data import SAMPLE_DATASETS


class AnalystRegisterForm(UserCreationForm):
    email = forms.EmailField(required=False, help_text='Optional contact email.')
    first_name = forms.CharField(max_length=50, required=True, label='Display Name')

    class Meta:
        model = User
        fields = ('username', 'first_name', 'email')


DATASET_CHOICES = [(ds['id'], f"{ds['name']} ({ds['row_count']} rows · {ds['node_count']} nodes)") for ds in SAMPLE_DATASETS]


class CsvAnalysisForm(forms.Form):
    title = forms.CharField(
        max_length=120,
        initial='Multi-Category Review Fraud Audit',
        label='Analysis Batch Title',
    )
    dataset_id = forms.ChoiceField(
        choices=DATASET_CHOICES,
        required=False,
        initial='restaurants',
        label='Sample Dataset Category',
    )
    csv_file = forms.FileField(
        required=False,
        label='Upload Local CSV File (.csv)',
        help_text='Up to 5,000 rows per batch.',
    )
    csv_text = forms.CharField(
        required=False,
        widget=forms.Textarea(attrs={
            'rows': 8,
            'placeholder': 'review_id,reviewer_id,product_id,store_node,rating,timestamp,review_text,label',
        }),
        label='Or Paste CSV Payload / Preview Loaded Data',
    )
    use_demo = forms.BooleanField(
        required=False,
        initial=False,
        label='Run Selected Built-In Demonstration Dataset Directly',
    )
    source_type = forms.CharField(
        required=False,
        widget=forms.HiddenInput(),
        initial='csv_upload',
    )
