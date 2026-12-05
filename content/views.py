from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from .models import Comment, Like, Post, PostView, Repost, Stories, StoryView
from .permissions import IsAuthorOrReadOnly, IsCommentAuthor, IsLikeAuthor
from .serializers import CommentSerializer, LikeSerializer, PostSerializer, RepostSerializer, StoriesSerializer


def accessible_posts(user):
    return Post.objects.filter(Q(visibility='public') | Q(author=user))


@transaction.atomic
def record_view(instance, view_model, viewer, **target):
    _, created = view_model.objects.get_or_create(viewer=viewer, **target)
    if created:
        type(instance).objects.filter(pk=instance.pk).update(views=F('views') + 1)
    instance.refresh_from_db(fields=('views',))


class PostViewSet(ModelViewSet):
    serializer_class = PostSerializer
    permission_classes = (IsAuthenticated, IsAuthorOrReadOnly)
    queryset = Post.objects.select_related('author')

    def get_queryset(self):
        return self.queryset.filter(Q(visibility='public') | Q(author=self.request.user))

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        if request.method == 'GET' and instance.type == 'post':
            record_view(instance, PostView, request.user, post=instance)
        return Response(self.get_serializer(instance).data)

    @action(detail=True, methods=['post'], url_path='view', permission_classes=[IsAuthenticated])
    def record_playback(self, request, pk=None):
        instance = self.get_object()
        record_view(instance, PostView, request.user, post=instance)
        return Response({'views': instance.views})


class StoriesViewSet(ModelViewSet):
    serializer_class = StoriesSerializer
    permission_classes = (IsAuthenticated, IsAuthorOrReadOnly)
    queryset = Stories.objects.select_related('author')

    def get_queryset(self):
        qs = self.queryset.filter(Q(visibility='public') | Q(author=self.request.user))
        if self.action == 'list':
            return qs.filter(expires_at__gt=timezone.now())
        return qs.filter(Q(expires_at__gt=timezone.now()) | Q(author=self.request.user))

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    @action(detail=True, methods=['post'], url_path='view', permission_classes=[IsAuthenticated])
    def record_playback(self, request, pk=None):
        instance = self.get_object()
        if instance.expires_at <= timezone.now():
            raise NotFound()
        record_view(instance, StoryView, request.user, story=instance)
        return Response({'views': instance.views})


class LikeViewSet(ModelViewSet):
    serializer_class = LikeSerializer
    permission_classes = (IsAuthenticated, IsLikeAuthor)
    queryset = Like.objects.select_related('author', 'post')
    http_method_names = ('get', 'post', 'delete', 'head', 'options')

    def get_queryset(self):
        return self.queryset.filter(post__in=accessible_posts(self.request.user))

    def perform_create(self, serializer):
        post = serializer.validated_data['post']
        if not accessible_posts(self.request.user).filter(pk=post.pk).exists():
            raise PermissionDenied('You do not have access to this post.')
        serializer.save(author=self.request.user)


class RepostViewSet(ModelViewSet):
    serializer_class = RepostSerializer
    permission_classes = (IsAuthenticated, IsAuthorOrReadOnly)
    queryset = Repost.objects.select_related('author', 'post', 'post__author')

    def get_queryset(self):
        return self.queryset.filter(post__in=accessible_posts(self.request.user))

    def perform_create(self, serializer):
        post = serializer.validated_data['post']
        if not accessible_posts(self.request.user).filter(pk=post.pk).exists():
            raise PermissionDenied('You do not have access to this post.')
        if post.type != 'reels':
            raise ValidationError({'post': 'Only reels can be reposted.'})
        serializer.save(author=self.request.user)

    def perform_update(self, serializer):
        post = serializer.validated_data.get('post', serializer.instance.post)
        if not accessible_posts(self.request.user).filter(pk=post.pk).exists():
            raise PermissionDenied('You do not have access to this post.')
        if post.type != 'reels':
            raise ValidationError({'post': 'Only reels can be reposted.'})
        serializer.save()


class CommentViewSet(ModelViewSet):
    serializer_class = CommentSerializer
    permission_classes = (IsAuthenticated, IsCommentAuthor)
    queryset = Comment.objects.select_related('author', 'post')

    def get_queryset(self):
        return self.queryset.filter(post__in=accessible_posts(self.request.user))

    def perform_create(self, serializer):
        post = serializer.validated_data['post']
        if not accessible_posts(self.request.user).filter(pk=post.pk).exists():
            raise PermissionDenied('You do not have access to this post.')
        serializer.save(author=self.request.user)

