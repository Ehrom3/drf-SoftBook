import mimetypes
from pathlib import PurePosixPath
from urllib.parse import quote

from django.conf import settings
from django.core import signing
from django.db.models import Q
from django.http import FileResponse, Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.http import require_safe

from .models import Post, Stories

MEDIA_SALT = "softbook.content-media"
MEDIA_MAX_AGE = 15 * 60
MEDIA_MODELS = {"post": Post, "stories": Stories}


@require_safe
def content_media(request, token, filename):
    try:
        kind, post_id, user_id = signing.loads(
            token, salt=MEDIA_SALT, max_age=MEDIA_MAX_AGE
        )
    except signing.BadSignature as exc:
        raise Http404 from exc

    model = MEDIA_MODELS[kind]
    queryset = model.objects.filter(Q(visibility="public") | Q(author_id=user_id))
    if model is Stories:
        queryset = queryset.filter(Q(expires_at__gt=timezone.now()) | Q(author_id=user_id))

    item = get_object_or_404(queryset, pk=post_id)
    path = PurePosixPath(item.file.name)
    if path.name != filename or path.parts[:1] != ("uploads",) or ".." in path.parts:
        raise Http404

    content_type = mimetypes.guess_type(filename)[0] or "application/octet-stream"
    if not content_type.startswith(("image/", "video/")) and content_type != "audio/ogg":
        raise Http404
    if getattr(settings, "CONTENT_MEDIA_ACCEL_REDIRECT", False):
        response = HttpResponse(content_type=content_type)
        response["X-Accel-Redirect"] = "/_softbook_uploads/" + quote(path.relative_to("uploads").as_posix())
    else:
        try:
            response = FileResponse(item.file.open("rb"), content_type=content_type)
        except FileNotFoundError as exc:
            raise Http404 from exc

    response["Cache-Control"] = "private, no-store"
    response["Content-Security-Policy"] = "sandbox; default-src 'none'"
    response["X-Content-Type-Options"] = "nosniff"
    return response
