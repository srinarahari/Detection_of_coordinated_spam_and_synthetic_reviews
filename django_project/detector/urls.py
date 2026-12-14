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
]
