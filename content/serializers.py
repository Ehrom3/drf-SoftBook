from rest_framework import serializers
from rest_framework.serializers import ModelSerializer

from .models import Comment, Like, Post, Repost, Stories


class PostSerializer(ModelSerializer):
    class Meta:
        model = Post
        fields = '__all__'
        read_only_fields = ('author', 'created_at', 'updated_at', 'views')


class StoriesSerializer(ModelSerializer):
    class Meta:
        model = Stories
        fields = '__all__'
        read_only_fields = ('author', 'created_at', 'views')


class LikeSerializer(ModelSerializer):
    class Meta:
        model = Like
        fields = '__all__'
        read_only_fields = ('author', 'created_at')


class RepostSerializer(ModelSerializer):
    class Meta:
        model = Repost
        fields = '__all__'
        read_only_fields = ('author', 'created_at')


class CommentSerializer(ModelSerializer):
    class Meta:
        model = Comment
        fields = '__all__'
        read_only_fields = ('author', 'created_at', 'updated_at')
