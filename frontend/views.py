from django.views.decorators.cache import never_cache
from django.views.generic import TemplateView


# The whole interface is one page; screens switch on the client (#/feed, #/friends, ...)
# and talk to the API with JWT tokens.
index = never_cache(TemplateView.as_view(template_name="frontend/index.html"))
