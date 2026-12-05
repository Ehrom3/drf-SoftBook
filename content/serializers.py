from pathlib import PurePosixPath

from django.core import signing
from django.urls import reverse
from rest_framework import serializers
from rest_framework.serializers import ModelSerializer

from .media import MEDIA_SALT
from .models import Comment, Like, Post, Repost, Stories


class ContentMediaFileField(serializers.FileField):
    def to_representation(self, value):
        request = self.context.get("request")
        if not value or request is None:
            return super().to_representation(value)
        item = value.instance
        token = signing.dumps(
            [item._meta.model_name, item.pk, request.user.pk], salt=MEDIA_SALT
        )
        url = reverse(
            "content-media",
            kwargs={"token": token, "filename": PurePosixPath(value.name).name},
        )
        return request.build_absolute_uri(url)


class PostSerializer(ModelSerializer):
    file = ContentMediaFileField()

    class Meta:
        model = Post
        fields = '__all__'
        read_only_fields = ('author', 'created_at', 'updated_at', 'views')


class StoriesSerializer(ModelSerializer):
    file = ContentMediaFileField()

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
