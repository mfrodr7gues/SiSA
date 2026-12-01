from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    AdminUserViewSet, OrganizerRequestViewSet, OrganizerReassignmentView, DashboardView, AuditViewSet,
    RelatorioParticipantesView, RelatorioEventosView, RelatorioEventoDetalhadoView,
)

r = DefaultRouter()
r.register('administracao/usuarios', AdminUserViewSet, basename='administracao-usuario')
r.register('administracao/solicitacoes-organizador', OrganizerRequestViewSet, basename='solicitacao-organizador')
r.register('administracao/registros-auditoria', AuditViewSet, basename='registro-auditoria')
urlpatterns = [
    path('administracao/eventos/<uuid:pk>/responsavel/', OrganizerReassignmentView.as_view(), name='transferir-responsavel'),
    path('administracao/painel/', DashboardView.as_view(), name='painel-administrativo'),
    path('administracao/relatorios/participantes/', RelatorioParticipantesView.as_view(), name='relatorio-participantes'),
    path('administracao/relatorios/eventos/', RelatorioEventosView.as_view(), name='relatorio-eventos'),
    path('administracao/relatorios/eventos/<uuid:pk>/', RelatorioEventoDetalhadoView.as_view(), name='relatorio-evento-detalhado'),
    path('', include(r.urls)),
]
