from django.urls import path

from .views import RegisterView, VerifyEmailView


urlpatterns=[
    path("reg",RegisterView.as_view(),name="register"),
    path("activate/",VerifyEmailView.as_view(),name="activate"),
]