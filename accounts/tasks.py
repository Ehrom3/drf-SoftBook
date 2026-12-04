from secrets import randbelow
from celery import shared_task
from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.core.mail import send_mail

from .models import CustomUser


from secrets import randbelow

from celery import shared_task
from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.core.mail import send_mail

from .models import CustomUser


@shared_task(ignore_result=True)
def send_email_code(email,purpose):
    user=CustomUser.objects.filter(email__iexact=email,is_active=(purpose=="reset"),).first()

    if user is None:
        return
    
    key=f"softbook:{purpose}:{user.id}"
    if not cache.add(f"{key}:cooldown",1,timeout=60):
        return

    code=f"{randbelow(1_000_000):06d}"
    value=code
    subject="Активация SoftBook"

    if purpose=="reset":
        value=f"{user.password}:{code}"
        subject="Восстановление пароля SoftBook"

    cache.set(key,make_password(value),timeout=180)

    send_mail(
        subject=subject,
        message=f"Ваш код: {code}. Он действует 3 минуты.",
        from_email=None,
        recipient_list=[user.email],
    )