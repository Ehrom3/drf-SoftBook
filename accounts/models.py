from django.contrib.auth.models import AbstractUser, UserManager
from django.db import models


class CustomUser(AbstractUser):
    email=models.EmailField(unique=True)
    friends=models.ManyToManyField("self",blank=True)

    objects = UserManager()

    USERNAME_FIELD="username"
    REQUIRED_FIELDS=["email"]


class Profile(models.Model):
    user=models.OneToOneField(CustomUser,on_delete=models.CASCADE,related_name="profile")
    avatar=models.ImageField(upload_to="avatars/",blank=True)
    birth_date=models.DateField(null=True,blank=True)
    is_channel=models.BooleanField(default=False)
    subscribers=models.ManyToManyField(CustomUser,related_name="channel_subscriptions",blank=True)

    def full_name(self):
        return self.user.get_full_name()

    def __str__(self):
        return self.user.username


class EmailCode(models.Model):
    class Purpose(models.TextChoices):
        ACTIVATION="activation","Активация аккаунта"
        RESET="reset","Восстановление пароля"

    user=models.ForeignKey(CustomUser,on_delete=models.CASCADE,related_name="email_codes")
    purpose=models.CharField(max_length=10,choices=Purpose.choices)
    code_hash=models.CharField(max_length=128)
    expires_at=models.DateTimeField()
    attempts=models.PositiveSmallIntegerField(default=0)
    used_at=models.DateTimeField(null=True,blank=True)
    created_at=models.DateTimeField(auto_now_add=True)
