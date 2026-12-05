from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from accounts.avatars import profile_avatar
from content.media import content_media

urlpatterns = [
    path("admin/", admin.site.urls),
    path("media/profile-avatar/<str:token>", profile_avatar, name="profile-avatar"),
    path("media/content/<str:token>/<str:filename>", content_media, name="content-media"),
    path("", include("accounts.urls")),
    path("api/notifications/", include("notifications.urls")),
    path("api/", include("content.urls")),
    path("api/", include("friendship.urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("swagger/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger"),
    path("", include("frontend.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
