from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import Notification
from .serializers import NotificationSerializer


class NotificationListView(ListAPIView):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user).select_related("sender")


class MarkNotificationReadView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=None,
        responses=inline_serializer(
            name="NotificationRead",
            fields={
                "message": serializers.CharField(),
                "id": serializers.IntegerField(),
                "is_read": serializers.BooleanField(),
            },
        ),
    )
    def post(self, request, pk):
        notification = get_object_or_404(Notification,pk=pk,user=request.user)

        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=["is_read"])

        return Response(
            {
                "message": "Уведомление прочитано",
                "id": notification.id,
                "is_read": notification.is_read
            },status=status.HTTP_200_OK)
