from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import EventAttendanceViewSet, SubeventAttendanceViewSet, AttendanceSheetViewSet, SubeventAttendanceSheetView

r = DefaultRouter()
r.register('frequencias-eventos', EventAttendanceViewSet, basename='frequencia-evento')
r.register('frequencias-atividades', SubeventAttendanceViewSet, basename='frequencia-atividade')
r.register('listas-frequencia', AttendanceSheetViewSet, basename='lista-frequencia')
urlpatterns = [
    path('listas-frequencia/atividades/<uuid:pk>/', SubeventAttendanceSheetView.as_view(), name='lista-frequencia-atividade'),
    path('', include(r.urls)),
]
