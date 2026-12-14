"""Django forms for analyst registration and CSV batch analysis."""

from django import forms
from django.contrib.auth.forms import UserCreationForm
from django.contrib.auth.models import User


class AnalystRegisterForm(UserCreationForm):
    email = forms.EmailField(required=False, help_text='Optional contact email.')
    first_name = forms.CharField(max_length=50, required=True, label='Display Name')

    class Meta:
        model = User
        fields = ('username', 'first_name', 'email')


class CsvAnalysisForm(forms.Form):
    title = forms.CharField(
        max_length=120,
        initial='Yelp Multi-Store Review Audit',
        label='Analysis Batch Title',
    )
    csv_file = forms.FileField(
        required=False,
        label='Upload Yelp CSV File (.csv)',
        help_text='Up to 5,000 rows per batch.',
    )
    csv_text = forms.CharField(
        required=False,
        widget=forms.Textarea(attrs={'rows': 8, 'placeholder': 'review_id,reviewer_id,product_id,store_node,rating,timestamp,review_text,label'}),
        label='Or Paste CSV Payload Directly',
    )
    use_demo = forms.BooleanField(
        required=False,
        initial=False,
        label='Use Built-In Demonstration Yelp Dataset (30 reviews across 3 store nodes)',
    )
