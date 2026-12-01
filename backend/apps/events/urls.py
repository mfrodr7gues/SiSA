from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import EventViewSet, SubeventViewSet, EventSessionViewSet, SubeventSessionViewSet

r = DefaultRouter()
r.register('eventos', EventViewSet, basename='evento')
r.register('atividades', SubeventViewSet, basename='atividade')
r.register('sessoes-eventos', EventSessionViewSet, basename='sessao-evento')
r.register('sessoes-atividades', SubeventSessionViewSet, basename='sessao-atividade')
urlpatterns = [path('', include(r.urls))]
