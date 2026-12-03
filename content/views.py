from rest_framework.viewsets import ModelViewSet
from .models import Post, Stories, Like, Comment
from .serializers import PostSerializer, StoriesSerializer, LikeSerializer, CommentSerializer