from django.urls import path
from . import views

urlpatterns = [
    path('fetch/', views.fetch_metadata, name='fetch_metadata'),
    path('download/', views.initiate_download, name='initiate_download'),
    path('status/<str:task_id>/', views.get_status, name='get_status'),
    path('retrieve/<str:task_id>/', views.retrieve_file, name='retrieve_file'),
]
