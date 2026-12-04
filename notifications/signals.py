from django.db.models.signals import post_save
from django.dispatch import receiver
from content.models import Like, Comment
from .models import Notification


@receiver(post_save, sender=Like)
def create_like_notification(sender, instance, created, **kwargs):
    if not created:
        return
    user = instance.post.author
    sender = instance.author
    if user != sender:
        Notification.objects.create(
            user=user,sender=sender,notification_type=Notification.NotificationType.LIKE,
            text=f"{sender.username} лайкнул ваш пост",
            post_id=instance.post.id
        )


@receiver(post_save, sender=Comment)
def create_comment_notification(sender, instance, created, **kwargs):
    if not created:
        return
    user = instance.post.author
    sender = instance.author
    if user != sender:
        Notification.objects.create(
            user=user,sender=sender,notification_type=Notification.NotificationType.COMMENT,
            text=f'{sender.username} оставил комментарий: "{instance.text}"'[:255],
            post_id=instance.post.id
        )
