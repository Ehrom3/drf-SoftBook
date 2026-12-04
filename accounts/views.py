from rest_framework.permissions import AllowAny
from django.contrib.auth.hashers import check_password
from django.core.cache import cache
from rest_framework import generics
from rest_framework.response import Response
from django.contrib.auth import authenticate
from rest_framework_simplejwt.tokens import RefreshToken

from .models import CustomUser
from .serializers import RegisterSerializer , VerifyEmailSerializer, LoginSerializer, LogoutSerializer

class RegisterView(generics.CreateAPIView):
    serializer_class=RegisterSerializer
    permission_classes=[AllowAny]
    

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