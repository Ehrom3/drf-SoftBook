from django.urls import path

from .views import *

urlpatterns = [
    path('users/search/', UserSearchView.as_view(), name='user-search'),
    path('friend-requests/', FriendRequestCreateView.as_view(), name='friend-request-create'),
    path('friend-requests/incoming/', IncomingRequestListView.as_view(), name='friend-request-incoming'),
    path('friend-requests/<int:pk>/accept/', FriendRequestAcceptView.as_view(), name='friend-request-accept'),
    path('friend-requests/<int:pk>/reject/', FriendRequestRejectView.as_view(), name='friend-request-reject'),
    path('friends/', FriendListView.as_view(), name='friend-list'),
    path('friends/<int:user_id>/', FriendDeleteView.as_view(), name='friend-delete'),
    path('dialogs/', DialogListView.as_view(), name='dialog-list'),
    path('dialogs/<int:user_id>/messages/', MessageListCreateView.as_view(), name='dialog-messages'),
]
