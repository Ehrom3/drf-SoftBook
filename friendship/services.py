from django.contrib.auth import get_user_model
from django.db.models import Q
from .models import Friendship

User = get_user_model()


def get_friend_ids(user):
    rows = Friendship.objects.filter(Q(sender=user) | Q(receiver=user), status=Friendship.Status.ACCEPTED).values_list('sender_id', 'receiver_id')
    ids = {receiver_id if sender_id == user.id else sender_id for sender_id, receiver_id in rows}
    ids.discard(user.id)
    return set(User.objects.filter(id__in=ids, is_active=True).values_list('id', flat=True))


def are_friends(user, other_id):
    return other_id in get_friend_ids(user)
