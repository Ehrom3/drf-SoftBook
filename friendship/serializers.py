from django.contrib.auth import get_user_model
from drf_spectacular.utils import extend_schema_field, extend_schema_serializer
from rest_framework import serializers

from accounts.avatars import avatar_url

from .models import Friendship, Message

User = get_user_model()


@extend_schema_serializer(component_name="FriendshipUserCard")
class UserCardSerializer(serializers.ModelSerializer):
    avatar = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'avatar']

    def get_avatar(self, obj) -> str | None:
        profile = getattr(obj, 'profile', None)
        return avatar_url(getattr(profile, "avatar", None), self.context.get("request"))


class FriendRequestCreateSerializer(serializers.Serializer):
    receiver_id = serializers.IntegerField()

    def validate_receiver_id(self, value):
        if value == self.context['request'].user.id:
            raise serializers.ValidationError('Нельзя отправить заявку самому себе')
        if not User.objects.filter(id=value, is_active=True).exists():
            raise serializers.ValidationError('Пользователь не найден')
        return value


class FriendRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = Friendship
        fields = ['id', 'sender', 'receiver', 'status', 'created_at']


class IncomingRequestSerializer(serializers.ModelSerializer):
    sender = UserCardSerializer()

    class Meta:
        model = Friendship
        fields = ['id', 'sender', 'status', 'created_at']


class MessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Message
        fields = ['id', 'sender', 'receiver', 'text', 'created_at']
        read_only_fields = ['sender', 'receiver']

    def validate_text(self, value):
        if not value.strip():
            raise serializers.ValidationError('Сообщение не может быть пустым')
        return value


class DialogSerializer(serializers.Serializer):
    user = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()

    @extend_schema_field(UserCardSerializer)
    def get_user(self, obj):
        return UserCardSerializer(obj, context=self.context).data

    @extend_schema_field(MessageSerializer)
    def get_last_message(self, obj):
        return MessageSerializer(Message.objects.get(id=obj.last_message_id)).data
