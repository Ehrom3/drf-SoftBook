from rest_framework.permissions import AllowAny
from django.contrib.auth.hashers import check_password
from django.core.cache import cache
from rest_framework import generics
from rest_framework.response import Response
from django.contrib.auth import authenticate
from django.db import transaction
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import CustomUser, Profile
from .serializers import RegisterSerializer , VerifyEmailSerializer, LoginSerializer, LogoutSerializer, ProfileSerializer,ChangePasswordSerializer,EmailSerializer,ResetPasswordSerializer,UserCardSerializer
from .tasks import send_email_code

class RegisterView(generics.CreateAPIView):
    serializer_class=RegisterSerializer
    permission_classes=[AllowAny]

    def perform_create(self,serializer):
        user=serializer.save()
        transaction.on_commit(lambda:send_email_code.delay(user.email,"activation"))


class VerifyEmailView(generics.CreateAPIView):
    serializer_class=VerifyEmailSerializer
    permission_classes=[AllowAny]

    def create(self,request,*args,**kwargs):
        serializer=self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email=serializer.validated_data["email"]
        code=serializer.validated_data["otp_code"]
        error={"error":"Код недействителен или истёк."}

        user=CustomUser.objects.filter(email__iexact=email,is_active=False).first()
        if user is None:
            return Response(error,status=400)

        key=f"softbook:activation:{user.id}"
        code_hash=cache.get(key)
        if code_hash is None:
            return Response(error,status=400)

        attempts_key=f"{key}:attempts:{code_hash}"
        cache.add(attempts_key,0,timeout=180)

        if cache.incr(attempts_key)>5 or not check_password(code,code_hash):
            return Response(error,status=400)

        updated=CustomUser.objects.filter(id=user.id,is_active=False).update(is_active=True)
        if not updated:
            return Response(error,status=400)

        cache.delete(key)
        cache.delete(attempts_key)
        return Response({"message":"Email успешно подтверждён."},status=200)
    



class LoginView(generics.CreateAPIView):
    serializer_class=LoginSerializer
    permission_classes=[AllowAny]

    def create(self,request,*args,**kwargs):
        serializer=self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        identifier=serializer.validated_data["identifier"]
        password=serializer.validated_data["password"]

        account=CustomUser.objects.filter(email__iexact=identifier).first()
        username=identifier

        if account is not None:
            username=account.username

        user=authenticate(request,username=username,password=password)

        if user is None or not user.is_active:
            return Response(
                {"error":"Проверьте логин, пароль и активацию аккаунта."},
                status=401,
            )

        refresh=RefreshToken.for_user(user)
        return Response({
            "access":str(refresh.access_token),
            "refresh":str(refresh),
        },status=200)
    


class LogoutView(generics.CreateAPIView):
    serializer_class=LogoutSerializer

    def create(self,request,*args,**kwargs):
        serializer=self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            refresh=RefreshToken(serializer.validated_data["refresh"])
        except TokenError:
            return Response({"error":"Недействительный refresh-токен."},status=400)

        if str(refresh["user_id"])!=str(request.user.id):
            return Response({"error":"Этот токен принадлежит другому пользователю."},status=403)

        refresh.blacklist()
        return Response(status=204)

class ProfileView(generics.RetrieveUpdateAPIView):
    serializer_class=ProfileSerializer
    def get_object(self):
        profile,created=Profile.objects.get_or_create(user=self.request.user)
        return profile
    
class RequestCodeView(generics.CreateAPIView):
    serializer_class=EmailSerializer
    permission_classes=[AllowAny]

    def create(self,request,*args,**kwargs):
        serializer=self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email=serializer.validated_data["email"]
        send_email_code.delay(email,self.purpose)
        return Response({"message":"Если адрес подходит, отправим код."},status=202)


class ResendActivationView(RequestCodeView):
    purpose="activation"


class RequestPasswordResetView(RequestCodeView):
    purpose="reset"


class ChangePasswordView(generics.CreateAPIView):
    serializer_class=ChangePasswordSerializer

    def create(self,request,*args,**kwargs):
        serializer=self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data=serializer.validated_data

        user=request.user
        if not user.check_password(data["old_password"]):
            return Response({"error":"Старый пароль неверный."},status=400)

        user.set_password(data["new_password"])
        user.save()
        return Response(status=204)


class ResetPasswordView(generics.CreateAPIView):
    serializer_class=ResetPasswordSerializer
    permission_classes=[AllowAny]

    def create(self,request,*args,**kwargs):
        serializer=self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data=serializer.validated_data
        error={"error":"Код недействителен или истёк."}

        user=CustomUser.objects.filter(email__iexact=data["email"],is_active=True).first()
        if user is None:
            return Response(error,status=400)

        key=f"softbook:reset:{user.id}"
        code_hash=cache.get(key)
        if code_hash is None:
            return Response(error,status=400)

        attempts_key=f"{key}:attempts:{code_hash}"
        cache.add(attempts_key,0,timeout=180)

        old_password_hash=user.password
        code=data["otp_code"]
        if cache.incr(attempts_key)>5 or not check_password(f"{old_password_hash}:{code}",code_hash):
            return Response(error,status=400)

        user.set_password(data["new_password"])
        updated=CustomUser.objects.filter(
            id=user.id,
            password=old_password_hash,
        ).update(password=user.password)

        if not updated:
            return Response(error,status=400)

        cache.delete(key)
        cache.delete(attempts_key)
        return Response(status=204)


class UserCardView(generics.RetrieveAPIView):
    serializer_class=UserCardSerializer
    queryset=Profile.objects.filter(user__is_active=True).select_related("user")
    lookup_field="user_id"