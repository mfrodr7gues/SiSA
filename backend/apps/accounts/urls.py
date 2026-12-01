
from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from drf_spectacular.utils import extend_schema, extend_schema_view

from .views import (
    RegisterView,
    LoginView,
    LogoutView,
    MeView,
    PasswordRecoveryView,
    PasswordResetView,
    PasswordRecoveryVerifyView,
    ChangePasswordView,
    ChangeEmailView,
    ConfirmEmailView,
)


TokenRefreshViewDocumented = extend_schema_view(
    post=extend_schema(
        summary='Atualizar token de acesso',
        description=(
            'Gera um novo token de acesso a partir de um refresh token válido.'
        ),
        tags=['Contas'],
    )
)(TokenRefreshView)


urlpatterns = [
    path('contas/cadastro/', RegisterView.as_view(), name='cadastro'),
    path('contas/login/', LoginView.as_view(), name='login'),
    path(
        'contas/atualizar-token/',
        TokenRefreshViewDocumented.as_view(),
        name='atualizar-token',
    ),
    path('contas/logout/', LogoutView.as_view(), name='logout'),
    path(
        'contas/recuperacao-senha/',
        PasswordRecoveryView.as_view(),
        name='recuperacao-senha',
    ),
    path(
        'contas/redefinir-senha/',
        PasswordResetView.as_view(),
        name='redefinir-senha',
    ),
    path(
        'contas/verificar-codigo/',
        PasswordRecoveryVerifyView.as_view(),
        name='verificar-codigo',
    ),
    path('usuarios/meu-perfil/', MeView.as_view(), name='meu-perfil'),
    path('usuarios/alterar-senha/', ChangePasswordView.as_view(), name='alterar-senha'),
    path('usuarios/alterar-email/', ChangeEmailView.as_view(), name='alterar-email'),
    path('usuarios/confirmar-email/', ConfirmEmailView.as_view(), name='confirmar-email'),
]
