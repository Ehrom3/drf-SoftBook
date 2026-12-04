from django.db import models
from django.conf import settings



class Notification(models.Model):
    class NotificationType(models.TextChoices):
        LIKE = "like", "Лайк"
        COMMENT = "comment", "Комментарий"
        FRIEND_REQUEST = "friend_request", "Заявка в друзья"
        FRIEND_ACCEPTED = "friend_accepted", "Заявка приянта"

    user = models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.CASCADE,related_name="notifications")
    sender = models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.CASCADE,)
    notification_type = models.CharField(max_length=30,choices=NotificationType.choices)
    text = models.CharField(max_length=255)
    post_id = models.PositiveIntegerField(null=True, blank=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        ordering = ["-created_at"]
    
    def __str__(self):
        return f"{self.actor} -> {self.recipient} ({self.notification_type})"


