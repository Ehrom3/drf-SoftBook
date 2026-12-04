from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.viewsets import ModelViewSet

from .models import Comment, Like, Post, Stories
from .permissions import IsAuthorOrReadOnly, IsCommentAuthor, IsLikeAuthor
from .serializers import CommentSerializer, LikeSerializer, PostSerializer, StoriesSerializer


class PostViewSet(ModelViewSet):
    serializer_class = PostSerializer
    permission_classes = (IsAuthenticated, IsAuthorOrReadOnly)
    queryset = Post.objects.select_related('author')

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class StoriesViewSet(ModelViewSet):
    serializer_class = StoriesSerializer
    permission_classes = (IsAuthenticated, IsAuthorOrReadOnly)
    queryset = Stories.objects.select_related('author')

    def get_queryset(self):
        return super().get_queryset().filter(expires_at__gt=timezone.now())

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class LikeViewSet(ModelViewSet):
    serializer_class = LikeSerializer
    permission_classes = (IsAuthenticated, IsLikeAuthor)
    queryset = Like.objects.select_related('author', 'post')
    http_method_names = ('get', 'post', 'delete', 'head', 'options')

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class CommentViewSet(ModelViewSet):
    serializer_class = CommentSerializer
    permission_classes = (IsAuthenticated, IsCommentAuthor)
    queryset = Comment.objects.select_related('author', 'post') 

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)
