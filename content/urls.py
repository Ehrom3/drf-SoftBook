from rest_framework.routers import DefaultRouter

from .views import CommentViewSet, LikeViewSet, PostViewSet, RepostViewSet, StoriesViewSet

router = DefaultRouter()
router.register('posts', PostViewSet, basename='post')
router.register('stories', StoriesViewSet, basename='story')
router.register('likes', LikeViewSet, basename='like')
router.register('reposts', RepostViewSet, basename='repost')
router.register('comments', CommentViewSet, basename='comment')

urlpatterns = router.urls
