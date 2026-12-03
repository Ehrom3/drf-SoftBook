from django.urls import path

from .views import RegisterView


urlpatterns=[
    path("reg",RegisterView.as_view(),name="register"),
]