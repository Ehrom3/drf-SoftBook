from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import OuterRef, Q, Subquery
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.generics import ListAPIView, ListCreateAPIView
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import Friendship, Message
from .paginations import CustomPagination
from .serializers import *
from .services import are_friends, get_friend_ids

User = get_user_model()


class UserSearchView(ListAPIView):
    serializer_class = UserCardSerializer
    pagination_class = CustomPagination

    def get_queryset(self):
        q = self.request.query_params.get('q', '').strip()
        if not q:
            raise ValidationError({'q': 'Параметр q обязателен'})
        queryset = User.objects.filter(is_active=True).exclude(id=self.request.user.id).filter(Q(username__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q))
        if self.request.query_params.get('friends_only', '').lower() == 'true':
            queryset = queryset.filter(id__in=get_friend_ids(self.request.user))
        return queryset.order_by('username', 'id')


class FriendRequestCreateView(APIView):
    @extend_schema(request=FriendRequestCreateSerializer, responses={201: FriendRequestSerializer})
    def post(self, request):
        serializer = FriendRequestCreateSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        receiver_id = serializer.validated_data['receiver_id']

        exists = Friendship.objects.filter(Q(sender=request.user, receiver_id=receiver_id) | Q(sender_id=receiver_id, receiver=request.user)).exists()
        if exists:
            return Response({'detail': 'Заявка или дружба уже существует'}, status=status.HTTP_409_CONFLICT)
        try:
            with transaction.atomic():
                friendship = Friendship.objects.create(sender=request.user, receiver_id=receiver_id)
        except IntegrityError:
            return Response({'detail': 'Заявка или дружба уже существует'}, status=status.HTTP_409_CONFLICT)
        return Response(FriendRequestSerializer(friendship).data, status=status.HTTP_201_CREATED)


class IncomingRequestListView(ListAPIView):
    serializer_class = IncomingRequestSerializer

    def get_queryset(self):
        return Friendship.objects.filter(
            receiver=self.request.user, status=Friendship.Status.PENDING, sender__is_active=True
        ).select_related('sender').order_by('-created_at', '-id')


class FriendRequestAcceptView(APIView):
    @extend_schema(request=None, responses={200: FriendRequestSerializer})
    def post(self, request, pk):
        updated = Friendship.objects.filter(id=pk, receiver=request.user, status=Friendship.Status.PENDING).update(status=Friendship.Status.ACCEPTED)
        if not updated:
            raise NotFound('Заявка не найдена')
        return Response(FriendRequestSerializer(Friendship.objects.get(id=pk)).data, status=status.HTTP_200_OK)


class FriendRequestRejectView(APIView):
    @extend_schema(request=None, responses={204: None})
    def post(self, request, pk):
        deleted, _ = Friendship.objects.filter(
            id=pk, receiver=request.user, status=Friendship.Status.PENDING
        ).delete()
        if not deleted:
            raise NotFound('Заявка не найдена')
        return Response(status=status.HTTP_204_NO_CONTENT)


class FriendListView(ListAPIView):
    serializer_class = UserCardSerializer

    def get_queryset(self):
        return User.objects.filter(id__in=get_friend_ids(self.request.user)).order_by('username', 'id')


class FriendDeleteView(APIView):
    @extend_schema(responses={204: None})
    def delete(self, request, user_id):
        deleted, _ = Friendship.objects.filter(Q(sender=request.user, receiver_id=user_id) | Q(sender_id=user_id, receiver=request.user), status=Friendship.Status.ACCEPTED,).delete()
        if not deleted:
            raise NotFound('Дружба не найдена')
        return Response(status=status.HTTP_204_NO_CONTENT)


def dialog_messages(user, other_id):
    return Message.objects.filter(Q(sender=user, receiver_id=other_id) | Q(sender_id=other_id, receiver=user))


class DialogListView(ListAPIView):
    serializer_class = DialogSerializer
    pagination_class = CustomPagination

    def get_queryset(self):
        last = dialog_messages(self.request.user, OuterRef('pk')).order_by('-created_at', '-id')
        return User.objects.annotate(
            last_message_id=Subquery(last.values('id')[:1]),
            last_message_at=Subquery(last.values('created_at')[:1]),
        ).filter(last_message_id__isnull=False).order_by('-last_message_at', '-last_message_id')


class MessageListCreateView(ListCreateAPIView):
    serializer_class = MessageSerializer
    pagination_class = CustomPagination

    def get_other(self):
        other = get_object_or_404(User, id=self.kwargs['user_id'])
        if other.id == self.request.user.id:
            raise NotFound('Диалог не найден')
        return other

    def get_queryset(self):
        other = self.get_other()
        queryset = dialog_messages(self.request.user, other.id)
        if not queryset.exists() and not are_friends(self.request.user, other.id):
            raise NotFound('Диалог не найден')
        return queryset.order_by('-created_at', '-id')

    def perform_create(self, serializer):
        other = self.get_other()
        if not are_friends(self.request.user, other.id):
            raise NotFound('Пользователь не найден среди друзей')
        serializer.save(sender=self.request.user, receiver=other)
