from django.contrib import admin
<<<<<<< HEAD
from django.urls import include, path

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('content.urls')),
=======
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path("api/notifications/", include("notifications.urls")),
>>>>>>> caidovaym
]
