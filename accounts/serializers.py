from rest_framework import serializers

from .avatars import avatar_url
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
    
class AvatarImageField(serializers.ImageField):
    def to_representation(self, value):
        return avatar_url(value, self.context.get("request"))


class ProfileSerializer(serializers.ModelSerializer):
    avatar = AvatarImageField(required=False)
    id=serializers.IntegerField(source="user.id",read_only=True)
    username=serializers.CharField(source="user.username",read_only=True)
    email=serializers.EmailField(source="user.email",read_only=True)
    first_name=serializers.CharField(source="user.first_name",max_length=150,required=False,allow_blank=True)
    last_name=serializers.CharField(source="user.last_name",max_length=150,required=False,allow_blank=True)

    class Meta:
        model=Profile
        fields=["id","username","email","first_name","last_name","avatar","birth_date"]

    def update(self,instance,validated_data):
        user_data=validated_data.pop("user",{})

        if user_data:
            user=instance.user
            user.first_name=user_data.get("first_name",user.first_name)
            user.last_name=user_data.get("last_name",user.last_name)
            user.save(update_fields=list(user_data))

        return super().update(instance,validated_data)
    

class EmailSerializer(serializers.Serializer):
    email=serializers.EmailField()


class NewPasswordSerializer(serializers.Serializer):
    new_password=serializers.CharField(write_only=True,trim_whitespace=False)
    new_password2=serializers.CharField(write_only=True,trim_whitespace=False)

    def validate(self,attrs):
        if attrs["new_password"]!=attrs["new_password2"]:
            raise serializers.ValidationError({"new_password2":"Пароли не совпадают."})
        return attrs


class ChangePasswordSerializer(NewPasswordSerializer):
    old_password=serializers.CharField(write_only=True,trim_whitespace=False)


class ResetPasswordSerializer(NewPasswordSerializer):
    email=serializers.EmailField()
    otp_code=serializers.CharField(min_length=6,max_length=6)


class UserCardSerializer(serializers.ModelSerializer):
    avatar = AvatarImageField(read_only=True)
    username=serializers.CharField(source="user.username",read_only=True)
    first_name=serializers.CharField(source="user.first_name",read_only=True)
    last_name=serializers.CharField(source="user.last_name",read_only=True)

    class Meta:
        model=Profile
        fields=["username","first_name","last_name","avatar","is_channel"]