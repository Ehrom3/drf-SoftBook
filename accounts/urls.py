from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import LoginView, RegisterView, VerifyEmailView, LogoutView


urlpatterns=[
    path("reg",RegisterView.as_view(),name="register"),
    path("activate/",VerifyEmailView.as_view(),name="activate"),
    path("login/",LoginView.as_view(),name="login"),
    path("refresh/",TokenRefreshView.as_view(),name="refresh"),
    path("logout/",LogoutView.as_view(),name="logout"),
]