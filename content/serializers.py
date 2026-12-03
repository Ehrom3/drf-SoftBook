from rest_framework.serializers import ModelSerializer

from .models import Comment, Like, Post, Stories


class PostSerializer(ModelSerializer):
    class Meta:
        model = Post
        fields = '__all__'


class StoriesSerializer(ModelSerializer):
    class Meta:
        model = Stories
        fields = '__all__'


class LikeSerializer(ModelSerializer):
    class Meta:
        model = Like
        fields = '__all__'


class CommentSerializer(ModelSerializer):
    class Meta:
        model = Comment
        fields = '__all__'
