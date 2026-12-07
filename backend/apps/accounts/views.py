
# Endpoints de conta: autenticação JWT, perfil e recuperação de acesso.
# As permissões são verificadas no servidor; o frontend não deve decidir sozinho quem pode acessar cada operação.


import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import make_password, check_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import transaction, IntegrityError
from django.utils import timezone

from rest_framework import generics, serializers
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import (
    OutstandingToken,
    BlacklistedToken,
)

from drf_spectacular.utils import (
    extend_schema,
    extend_schema_view,
    OpenApiResponse,
    inline_serializer,
)

from .models import User, RecoveryCode, EmailChangeRequest
from .serializers import (
    RegisterSerializer,
    LoginSerializer,
    UserSerializer,
    ChangePasswordSerializer,
    ChangeEmailSerializer,
    RecoveryRequestSerializer,
    RecoveryResetSerializer,
    RecoveryVerifySerializer,
    ConfirmEmailSerializer,
)

import logging
logger = logging.getLogger(__name__)


RESPOSTA_RECUPERACAO = {
    'detail': 'Se a conta existir, enviaremos um código de recuperação.'
}

RESPOSTA_CODIGO_INVALIDO = {
    'detail': 'Código inválido ou expirado.'
}


def revogar_refresh_tokens(user):
    """Invalida todos os refresh tokens registrados para o usuário."""
    tokens = OutstandingToken.objects.filter(user=user)

    for token in tokens:
        BlacklistedToken.objects.get_or_create(token=token)


# Decorador
@extend_schema(
    summary='Cadastrar participante',
    description=(
        'Cria uma conta de participante. A solicitação de perfil de '
        'organizador é opcional e, quando enviada, exige SIAPE e e-mail '
        'institucional. A solicitação não concede automaticamente o perfil '
        'de organizador.'
    ),
    tags=['Contas'],
)
class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]

    def perform_create(self, serializer):
        with transaction.atomic():
            serializer.save()


class LoginView(APIView):
    permission_classes = [AllowAny]

    # Decorador
    @extend_schema(
        summary='Realizar login',
        description=(
            'Autentica o usuário e retorna os tokens JWT de acesso e '
            'atualização, além dos dados do usuário. Participantes e '
            'administradores utilizam e-mail; organizadores utilizam SIAPE.'
        ),
        tags=['Contas'],
        request=LoginSerializer,
        responses={
            200: inline_serializer(
                name='LoginResponse',
                fields={
                    'access': serializers.CharField(),
                    'refresh': serializers.CharField(),
                    'user': UserSerializer(),
                },
            ),
            400: OpenApiResponse(
                description='Dados de autenticação inválidos.'
            ),
        },
    )
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = serializer.validated_data['user']
        refresh = RefreshToken.for_user(user)

        return Response({
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': UserSerializer(
                user,
                context={'request': request},
            ).data,
        })


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    # Decorador
    @extend_schema(
        summary='Realizar logout',
        description=(
            'Invalida o refresh token informado. Exige autenticação '
            'e aceita somente um token pertencente ao usuário autenticado.'
        ),
        tags=['Contas'],
        request=inline_serializer(
            name='LogoutRequest',
            fields={
                'refresh': serializers.CharField(),
            },
        ),
        responses={
            204: OpenApiResponse(
                description='Sessão encerrada com sucesso.'
            ),
            400: OpenApiResponse(
                response=inline_serializer(
                    name='LogoutErrorResponse',
                    fields={
                        'detail': serializers.CharField(),
                    },
                ),
                description='Refresh token inválido.',
            ),
        },
    )
    def post(self, request):
        try:
            refresh = RefreshToken(request.data['refresh'])

            if str(refresh.get('user_id')) != str(request.user.pk):
                return Response(
                    {'detail': 'Refresh token inválido.'},
                    status=400,
                )

            refresh.blacklist()

        except (KeyError, TokenError, AttributeError, TypeError, ValueError):
            return Response(
                {'detail': 'Refresh token inválido.'},
                status=400,
            )

        return Response(status=204)

# Decorador
@extend_schema_view(
    get=extend_schema(
        summary='Consultar meu perfil',
        description=(
            'Retorna os dados do perfil do usuário autenticado. '
            'A consulta sempre utiliza a conta associada ao token JWT.'
        ),
        tags=['Usuários'],
        responses={200: UserSerializer},
    ),
    put=extend_schema(
        summary='Atualizar meu perfil',
        description=(
            'Atualiza os dados editáveis do perfil do usuário autenticado. '
            'Os campos definidos como somente leitura não podem ser alterados '
            'por esta operação.'
        ),
        tags=['Usuários'],
        request=UserSerializer,
        responses={200: UserSerializer},
    ),
    patch=extend_schema(
        summary='Atualizar parcialmente meu perfil',
        description=(
            'Atualiza parcialmente os dados editáveis do perfil do usuário '
            'autenticado. Os campos definidos como somente leitura não podem '
            'ser alterados por esta operação.'
        ),
        tags=['Usuários'],
        request=UserSerializer,
        responses={200: UserSerializer},
    ),
)
class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return self.request.user


class PasswordRecoveryView(APIView):
    permission_classes = [AllowAny]

    # Decorador
    @extend_schema(
        summary='Solicitar recuperação de senha',
        description=(
            'Recebe o e-mail da conta e solicita o envio de um código de '
            'recuperação. O código possui validade de 15 minutos. A resposta '
            'é genérica, independentemente da existência da conta, para '
            'evitar a identificação de e-mails cadastrados.'
        ),
        tags=['Contas'],
        request=RecoveryRequestSerializer,
        responses={
            200: OpenApiResponse(
                description=(
                    'Solicitação recebida. Se a conta existir, o código '
                    'será enviado ao e-mail cadastrado.'
                )
            ),
            503: OpenApiResponse(
                description='Não foi possível enviar o código.'
            ),
        },
    )
    def post(self, request):
        serializer = RecoveryRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data['email']
        user = User.objects.filter(
            email__iexact=email,
            is_active=True,
        ).first()

        if not user:
            return Response(RESPOSTA_RECUPERACAO)

        agora = timezone.now()

        try:
            with transaction.atomic():
                usuario = User.objects.select_for_update().get(
                    pk=user.pk,
                    is_active=True,
                )

                ultimo_codigo = RecoveryCode.objects.filter(
                    user=usuario
                ).order_by('-created_at').first()

                if (
                    ultimo_codigo
                    and ultimo_codigo.created_at
                    > agora - timedelta(seconds=60)
                ):
                    return Response(RESPOSTA_RECUPERACAO)

                codigo = f'{secrets.randbelow(10000):04d}'

                RecoveryCode.objects.filter(
                    user=usuario,
                    used_at__isnull=True,
                ).update(used_at=agora)

                RecoveryCode.objects.create(
                    user=usuario,
                    code_hash=make_password(codigo),
                    expires_at=agora + timedelta(minutes=15),
                )

                send_mail(
                    'SiSA — recuperação de senha',
                    (
                        f'Seu código de recuperação é {codigo}. '
                        'Válido por 15 minutos.'
                    ),
                    settings.DEFAULT_FROM_EMAIL,
                    [usuario.email],
                    fail_silently=False,
                )

        except Exception:
            return Response(
                {'detail': 'Não foi possível enviar o código. Tente novamente.'},
                status=503,
            )

        return Response(RESPOSTA_RECUPERACAO)


class PasswordResetView(APIView):
    permission_classes = [AllowAny]

    # Decorador
    @extend_schema(
        summary='Redefinir senha',
        description=(
            'Redefine a senha utilizando o e-mail da conta, o código de '
            'recuperação válido e a nova senha. O código expira em 15 minutos '
            'e permite no máximo cinco tentativas. Após a redefinição, os '
            'refresh tokens registrados para o usuário são revogados.'
        ),
        tags=['Contas'],
        request=RecoveryResetSerializer,
        responses={
            200: OpenApiResponse(
                description='Senha redefinida com sucesso.'
            ),
            400: OpenApiResponse(
                description='Código inválido, expirado ou nova senha inválida.'
            ),
        },
    )
    def post(self, request):
        serializer = RecoveryResetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data['email']
        codigo = serializer.validated_data['code']
        nova_senha = serializer.validated_data['new_password']

        user = User.objects.filter(
            email__iexact=email,
            is_active=True,
        ).first()

        if not user:
            return Response(
                RESPOSTA_CODIGO_INVALIDO,
                status=400,
            )

        try:
            with transaction.atomic():
                usuario = User.objects.select_for_update().get(
                    pk=user.pk,
                    is_active=True,
                )

                registro = RecoveryCode.objects.select_for_update().filter(
                    user=usuario,
                    used_at__isnull=True,
                ).order_by('-created_at').first()

                agora = timezone.now()

                if (
                    not registro
                    or registro.expires_at <= agora
                    or registro.attempts >= 5
                ):
                    return Response(
                        RESPOSTA_CODIGO_INVALIDO,
                        status=400,
                    )

                if not check_password(codigo, registro.code_hash):
                    registro.attempts += 1
                    registro.save(update_fields=['attempts'])

                    return Response(
                        RESPOSTA_CODIGO_INVALIDO,
                        status=400,
                    )

                try:
                    validate_password(nova_senha, usuario)
                except DjangoValidationError as erro:
                    return Response(
                        {'new_password': erro.messages},
                        status=400,
                    )

                usuario.set_password(nova_senha)
                usuario.save(update_fields=['password'])

                registro.used_at = agora
                registro.save(update_fields=['used_at'])

                revogar_refresh_tokens(usuario)

        except User.DoesNotExist:
            return Response(
                RESPOSTA_CODIGO_INVALIDO,
                status=400,
            )

        return Response({'detail': 'Senha redefinida.'})


class PasswordRecoveryVerifyView(APIView):
    """Valida o código antes da etapa de nova senha no React."""

    permission_classes = [AllowAny]

    # Decorador
    @extend_schema(
        summary='Verificar código de recuperação',
        description=(
            'Verifica se o código de recuperação informado corresponde '
            'à conta e continua válido. O código possui validade de 15 '
            'minutos e permite no máximo cinco tentativas. Esta operação '
            'não altera a senha nem consome o código.'
        ),
        tags=['Contas'],
        request=RecoveryVerifySerializer,
        responses={
            200: OpenApiResponse(
                description='Código válido.'
            ),
            400: OpenApiResponse(
                description='Código inválido ou expirado.'
            ),
        },
    )
    def post(self, request):
        serializer = RecoveryVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data['email']
        codigo = serializer.validated_data['code']

        user = User.objects.filter(
            email__iexact=email,
            is_active=True,
        ).first()

        if not user:
            return Response(
                RESPOSTA_CODIGO_INVALIDO,
                status=400,
            )

        with transaction.atomic():
            usuario = User.objects.select_for_update().filter(
                pk=user.pk,
                is_active=True,
            ).first()

            if not usuario:
                return Response(
                    RESPOSTA_CODIGO_INVALIDO,
                    status=400,
                )

            registro = RecoveryCode.objects.select_for_update().filter(
                user=usuario,
                used_at__isnull=True,
            ).order_by('-created_at').first()

            agora = timezone.now()

            if (
                not registro
                or registro.expires_at <= agora
                or registro.attempts >= 5
            ):
                return Response(
                    RESPOSTA_CODIGO_INVALIDO,
                    status=400,
                )

            if not check_password(codigo, registro.code_hash):
                registro.attempts += 1
                registro.save(update_fields=['attempts'])

                return Response(
                    RESPOSTA_CODIGO_INVALIDO,
                    status=400,
                )

        return Response({'detail': 'Código válido.'})


class ChangePasswordView(APIView):
    """Troca a senha de uma sessão autenticada, exigindo a senha atual."""

    permission_classes = [IsAuthenticated]

    # Decorador
    @extend_schema(
        summary='Alterar senha',
        description=(
            'Altera a senha do usuário autenticado mediante confirmação '
            'da senha atual. A nova senha passa pela validação configurada '
            'no sistema. Após a alteração, os refresh tokens registrados '
            'para o usuário são revogados.'
        ),
        tags=['Usuários'],
        request=ChangePasswordSerializer,
        responses={
            200: OpenApiResponse(
                description='Senha alterada com sucesso.'
            ),
            400: OpenApiResponse(
                description='Senha atual incorreta ou nova senha inválida.'
            ),
            404: OpenApiResponse(
                description='Usuário não encontrado.'
            ),
        },
    )
    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data,
            context={'request': request},
        )
        serializer.is_valid(raise_exception=True)

        try:
            with transaction.atomic():
                usuario = User.objects.select_for_update().get(
                    pk=request.user.pk
                )

                if not usuario.check_password(
                    serializer.validated_data['current_password']
                ):
                    return Response(
                        {'current_password': 'Senha atual incorreta.'},
                        status=400,
                    )

                nova_senha = serializer.validated_data['new_password']

                try:
                    validate_password(nova_senha, usuario)
                except DjangoValidationError as erro:
                    return Response(
                        {'new_password': erro.messages},
                        status=400,
                    )

                usuario.set_password(nova_senha)
                usuario.save(update_fields=['password'])

                revogar_refresh_tokens(usuario)

        except User.DoesNotExist:
            return Response(
                {'detail': 'Usuário não encontrado.'},
                status=404,
            )

        return Response({
            'detail': 'Senha alterada. Faça login novamente.'
        })


class ChangeEmailView(APIView):
    """Solicita a alteração do e-mail; a troca exige confirmação."""

    permission_classes = [IsAuthenticated]

    # Decorador
    @extend_schema(
        summary='Solicitar alteração de e-mail',
        description=(
            'Solicita a alteração do e-mail da conta autenticada. Exige '
            'a senha atual e envia um código de confirmação ao novo endereço. '
            'O código possui validade de 15 minutos. O e-mail da conta só '
            'é atualizado após a confirmação do código.'
        ),
        tags=['Usuários'],
        request=ChangeEmailSerializer,
        responses={
            202: OpenApiResponse(
                description='Código enviado ao novo e-mail.'
            ),
            400: OpenApiResponse(
                description='Senha atual incorreta ou e-mail já cadastrado.'
            ),
            429: OpenApiResponse(
                description='Aguarde antes de solicitar outro código.'
            ),
            503: OpenApiResponse(
                description='Não foi possível enviar o código.'
            ),
        },
    )
    def post(self, request):
        serializer = ChangeEmailSerializer(
            data=request.data,
            context={'request': request},
        )
        serializer.is_valid(raise_exception=True)

        novo_email = serializer.validated_data['new_email']
        agora = timezone.now()

        try:
            with transaction.atomic():
                usuario = User.objects.select_for_update().get(
                    pk=request.user.pk
                )

                if not usuario.check_password(
                    serializer.validated_data['current_password']
                ):
                    return Response(
                        {'current_password': 'Senha atual incorreta.'},
                        status=400,
                    )

                if User.objects.filter(
                    email__iexact=novo_email
                ).exclude(pk=usuario.pk).exists():
                    return Response(
                        {'new_email': 'E-mail já cadastrado.'},
                        status=400,
                    )

                ultimo_pedido = EmailChangeRequest.objects.filter(
                    user=usuario
                ).order_by('-created_at').first()

                if (
                    ultimo_pedido
                    and ultimo_pedido.created_at
                    > agora - timedelta(seconds=60)
                ):
                    return Response(
                        {
                            'detail': (
                                'Aguarde 60 segundos antes de '
                                'solicitar outro código.'
                            )
                        },
                        status=429,
                    )

                codigo = f'{secrets.randbelow(10000):04d}'

                EmailChangeRequest.objects.filter(
                    user=usuario,
                    confirmed_at__isnull=True,
                    expires_at__gt=agora,
                ).update(expires_at=agora)

                EmailChangeRequest.objects.create(
                    user=usuario,
                    new_email=novo_email,
                    code_hash=make_password(codigo),
                    expires_at=agora + timedelta(minutes=15),
                )

                send_mail(
                    'SiSA — confirmação de novo e-mail',
                    (
                        f'Seu código de confirmação é {codigo}. '
                        'Válido por 15 minutos.'
                    ),
                    settings.DEFAULT_FROM_EMAIL,
                    [novo_email],
                    fail_silently=False,
                )

        except Exception:
            logger.exception(
                'Erro ao solicitar alteração de e-mail.'
            )
            return Response(
                {
                    'detail': (
                        'Não foi possível enviar o código. '
                        'Tente novamente.'
                    )
                },
                status=503,
            )

        return Response(
            {
                'detail': (
                    'Enviamos um código de confirmação ao novo e-mail.'
                )
            },
            status=202,
        )


class ConfirmEmailView(APIView):
    permission_classes = [IsAuthenticated]

    # Decorador
    @extend_schema(
        summary='Confirmar alteração de e-mail',
        description=(
            'Confirma a alteração do e-mail utilizando o código enviado '
            'ao novo endereço. O código possui validade de 15 minutos e '
            'permite no máximo cinco tentativas. Após a confirmação, '
            'o novo endereço passa a ser o e-mail da conta.'
        ),
        tags=['Usuários'],
        request=ConfirmEmailSerializer,
        responses={
            200: UserSerializer,
            400: OpenApiResponse(
                description='Código inválido, expirado ou e-mail já cadastrado.'
            ),
            404: OpenApiResponse(
                description='Usuário não encontrado.'
            ),
        },
    )
    def post(self, request):
        serializer = ConfirmEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        codigo = serializer.validated_data['code']
        agora = timezone.now()

        try:
            with transaction.atomic():
                usuario = User.objects.select_for_update().get(
                    pk=request.user.pk
                )

                pedido = EmailChangeRequest.objects.select_for_update().filter(
                    user=usuario,
                    confirmed_at__isnull=True,
                ).order_by('-created_at').first()

                if (
                    not pedido
                    or pedido.expires_at <= agora
                    or pedido.attempts >= 5
                ):
                    return Response(
                        RESPOSTA_CODIGO_INVALIDO,
                        status=400,
                    )

                if not check_password(codigo, pedido.code_hash):
                    pedido.attempts += 1
                    pedido.save(update_fields=['attempts'])

                    return Response(
                        RESPOSTA_CODIGO_INVALIDO,
                        status=400,
                    )

                if User.objects.filter(
                    email__iexact=pedido.new_email
                ).exclude(pk=usuario.pk).exists():
                    return Response(
                        {'detail': 'Este e-mail já está cadastrado.'},
                        status=400,
                    )

                usuario.email = pedido.new_email.strip().lower()

                try:
                    with transaction.atomic():
                        usuario.save(update_fields=['email', 'username'])
                except IntegrityError:
                    return Response(
                        {'detail': 'Este e-mail já está cadastrado.'},
                        status=400,
                    )

                pedido.confirmed_at = agora
                pedido.save(update_fields=['confirmed_at'])

        except User.DoesNotExist:
            return Response(
                {'detail': 'Usuário não encontrado.'},
                status=404,
            )

        return Response(
            UserSerializer(
                usuario,
                context={'request': request},
            ).data
        )
