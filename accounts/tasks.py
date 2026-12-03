from secrets import randbelow
from celery import shared_task
from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.core.mail import send_mail

from .models import CustomUser


@shared_task(ignore_result=True)
def send_activation_code(user_id):
    user=CustomUser.objects.filter(id=user_id,is_active=False).first()
    if user is None:
        return

    code=f"{randbelow(1_000_000):06d}"
    key=f"softbook:activation:{user.id}"

    cache.set(key,make_password(code),timeout=180)
    
    send_mail(
        subject="Активация SoftBook",
        message=f"Ваш код: {code}. Он действует 3 минуты.",
        from_email=None,
        recipient_list=[user.email],
    )