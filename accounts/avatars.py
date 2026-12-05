import mimetypes
from pathlib import PurePosixPath

from django.core import signing
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from django.urls import reverse
from django.views.decorators.http import require_safe

from .models import Profile

AVATAR_SALT = "softbook.profile-avatar"
AVATAR_MAX_AGE = 15 * 60


def avatar_url(avatar, request=None):
    if not avatar:
        return None
    token = signing.dumps([avatar.instance.pk, avatar.name], salt=AVATAR_SALT)
    url = reverse("profile-avatar", kwargs={"token": token})
    return request.build_absolute_uri(url) if request else url


@require_safe
def profile_avatar(request, token):
    try:
        profile_id, filename = signing.loads(
            token, salt=AVATAR_SALT, max_age=AVATAR_MAX_AGE
        )
    except signing.BadSignature as exc:
        raise Http404 from exc

    path = PurePosixPath(filename)
    content_type = mimetypes.guess_type(path.name)[0] or ""
    if path.parts[:1] != ("avatars",) or ".." in path.parts or not content_type.startswith("image/"):
        raise Http404

    profile = get_object_or_404(Profile, pk=profile_id, user__is_active=True, avatar=filename)
    try:
        response = FileResponse(profile.avatar.open("rb"), content_type=content_type)
    except FileNotFoundError as exc:
        raise Http404 from exc

    response["Cache-Control"] = "private, no-store"
    response["Content-Security-Policy"] = "sandbox; default-src 'none'"
    response["X-Content-Type-Options"] = "nosniff"
    return response
