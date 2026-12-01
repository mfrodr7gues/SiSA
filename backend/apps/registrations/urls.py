from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import RegistrationViewSet, SubeventRegistrationViewSet

r = DefaultRouter()
r.register('inscricoes', RegistrationViewSet, basename='inscricao')
r.register('inscricoes-atividades', SubeventRegistrationViewSet, basename='inscricao-atividade')
urlpatterns = [path('', include(r.urls))]
