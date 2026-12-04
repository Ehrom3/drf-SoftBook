from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import ChangePasswordView, ChangePasswordView, LoginView, RegisterView, RequestCodeView, ResendActivationView, ResetPasswordView, UserCardView, VerifyEmailView, LogoutView, ProfileView


urlpatterns=[
    path("reg",RegisterView.as_view(),name="register"),
    path("activate/",VerifyEmailView.as_view(),name="activate"),
    path("login/",LoginView.as_view(),name="login"),
    path("refresh/",TokenRefreshView.as_view(),name="refresh"),
    path("logout/",LogoutView.as_view(),name="logout"),
    path("users/me/",ProfileView.as_view(),name="my-profile"),
    path("activation/resend/",ResendActivationView.as_view(),name="resend-activation"),
    path("password/change/",ChangePasswordView.as_view(),name="change-password"),
    path("password/reset/",RequestCodeView.as_view(),name="request-password-reset"),
    path("password/reset/confirm/",ResetPasswordView.as_view(),name="confirm-password-reset"),
    path("users/<int:user_id>/",UserCardView.as_view(),name="user-card"),
]