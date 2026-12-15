"""URL routing for detector app."""

from django.contrib.auth import views as auth_views
from django.urls import path
from . import views

app_name = 'detector'

urlpatterns = [
    path('', views.home, name='home'),
    path('register/', views.register_view, name='register'),
    path(
        'login/',
        auth_views.LoginView.as_view(template_name='detector/login.html'),
        name='login',
    ),
    path('logout/', auth_views.LogoutView.as_view(), name='logout'),
    path('analyze/', views.analyze_view, name='analyze'),
    path('sample-csv/', views.download_sample_csv, name='sample_csv'),
    path('results/<int:batch_id>/', views.results_view, name='results'),
    path('history/', views.history_view, name='history'),
    path('history/delete/<int:batch_id>/', views.delete_batch_view, name='delete_batch'),
    path('documentation/', views.documentation_view, name='documentation'),
    # JSON / JS interactive endpoints
    path('api/sample-csv/', views.sample_csv_preview_api, name='api_sample_csv'),
    path('api/fetch-csv-url/', views.fetch_csv_url_api, name='api_fetch_csv_url'),
    path('api/batches/<int:batch_id>/simulate/', views.simulate_review_api, name='api_simulate'),
    path('api/history/', views.history_list_api, name='api_history'),
    path('api/assistant/inspect-csv/', views.assistant_inspect_csv_api, name='api_assistant_inspect'),
    path('api/assistant/chat/', views.assistant_chat_api, name='api_assistant_chat'),
]
