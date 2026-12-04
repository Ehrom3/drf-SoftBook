from rest_framework import serializers

from .models import CustomUser, Profile


class RegisterSerializer(serializers.ModelSerializer):
    password=serializers.CharField(write_only=True,trim_whitespace=False)
    password2=serializers.CharField(write_only=True,trim_whitespace=False)

    class Meta:
        model=CustomUser
        fields=["id","username","email","first_name","last_name","password","password2"]
        read_only_fields=["id"]

    def validate_username(self,value):
        if "@" in value:
            raise serializers.ValidationError("Username не должен содержать @.")
        return value

    def validate_email(self,value):
        email=value.lower()
        if CustomUser.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError("Этот email уже зарегистрирован.")
        return email

    def validate(self,attrs):
        if attrs["password"]!=attrs["password2"]:
            raise serializers.ValidationError({"password2":"Пароли не совпадают."})
        return attrs

    def create(self,validated_data):
        validated_data.pop("password2")
        user=CustomUser.objects.create_user(**validated_data,is_active=False)
        Profile.objects.create(user=user)
        return user

class VerifyEmailSerializer(serializers.Serializer):
    email=serializers.EmailField()
    otp_code=serializers.CharField(min_length=6,max_length=6)

    def validate_otp_code(self,value):
        if not value.isascii() or not value.isdigit():
            raise serializers.ValidationError("Код должен состоять из 6 цифр.")
        return value
    
class LoginSerializer(serializers.Serializer):
    identifier=serializers.CharField(max_length=254)
    password=serializers.CharField(write_only=True,trim_whitespace=False)
    
class LogoutSerializer(serializers.Serializer):
    refresh=serializers.CharField()