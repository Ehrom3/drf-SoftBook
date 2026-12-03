from rest_framework.permissions import BasePermission


class IsCommentAuthor(BasePermission):
    def has_object_permission(self, request, view, obj):
        return obj.author == request.user


class IsLikeAuthor(BasePermission):
    def has_object_permission(self, request, view, obj):
        return obj.author == request.user
