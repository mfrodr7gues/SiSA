from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import CertificateViewSet, CertificateVerifyViewSet

r = DefaultRouter()
r.register('certificados', CertificateViewSet, basename='certificado')
urlpatterns = [
    path('certificados/validar/<str:pk>/', CertificateVerifyViewSet.as_view({'get': 'retrieve'}), name='validar-certificado'),
    path('', include(r.urls)),
]
