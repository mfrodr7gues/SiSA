
"""Operações restritas a administradores, incluindo aprovação e auditoria."""

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from django.shortcuts import get_object_or_404

from rest_framework import serializers, viewsets
from rest_framework.views import APIView
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError
from rest_framework.renderers import BaseRenderer

from drf_spectacular.utils import (
    extend_schema,
    extend_schema_view,
    OpenApiParameter,
    OpenApiResponse,
    OpenApiTypes,
    inline_serializer,
)

from apps.common import IsAdmin
from apps.accounts.models import User, OrganizerRequest
from apps.accounts.serializers import (
    UserSerializer,
    OrganizerRequestSerializer,
    normalize_email,
    normalize_siape,
)
from apps.events.models import Event
from apps.events.services import validate_event_organizer
from apps.registrations.models import Registration
from apps.certificates.models import Certificate

from .models import AuditLog
from .serializers import (
    AuditLogSerializer,
    OrganizerReassignmentSerializer,
    DashboardSerializer,
)
from .audit import audit
from .reports import (
    relatorio_participantes,
    relatorio_eventos,
    relatorio_evento_detalhado,
)


@extend_schema_view(
    list=extend_schema(
        summary='Listar usuários',
        description=(
            'Lista os usuários cadastrados no sistema, ordenados pela data '
            'de cadastro. Permite filtrar por nome ou e-mail, perfil e '
            'situação da conta.'
        ),
        parameters=[
            OpenApiParameter(
                name='search',
                type=OpenApiTypes.STR,
                location=OpenApiParameter.QUERY,
                description='Busca por nome completo ou e-mail.',
            ),
            OpenApiParameter(
                name='role',
                type=OpenApiTypes.STR,
                location=OpenApiParameter.QUERY,
                enum=['organizer', 'participant', 'admin'],
                description='Filtra pelo perfil do usuário.',
            ),
            OpenApiParameter(
                name='is_active',
                type=OpenApiTypes.BOOL,
                location=OpenApiParameter.QUERY,
                description='Filtra contas ativas ou inativas.',
            ),
        ],
        responses={
            200: OpenApiResponse(
                response=UserSerializer(many=True),
                description='Lista de usuários cadastrados.',
            ),
        },
        tags=['Administração - Usuários'],
    ),
    retrieve=extend_schema(
        summary='Consultar usuário',
        description='Retorna os dados de um usuário cadastrado.',
        responses={
            200: OpenApiResponse(
                response=UserSerializer,
                description='Dados do usuário consultado.',
            ),
            404: OpenApiResponse(
                description='Usuário não encontrado.',
            ),
        },
        tags=['Administração - Usuários'],
    ),
)
class AdminUserViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAdmin]
    serializer_class = UserSerializer
    queryset = User.objects.all().order_by('-date_joined')

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params

        # Filtra pelo perfil do usuário.
        role = params.get('role')

        if role:
            if role not in ('organizer', 'participant', 'admin'):
                raise ValidationError({
                    'role': 'Informe organizer, participant ou admin.'
                })

            qs = qs.filter(role=role)

        # Filtra pela situação da conta.
        is_active = params.get('is_active')

        if is_active is not None:
            valor = is_active.strip().lower()

            if valor not in ('true', 'false'):
                raise ValidationError({
                    'is_active': 'Informe true ou false.'
                })

            qs = qs.filter(is_active=(valor == 'true'))

        # Pesquisa por nome completo ou e-mail.
        search = params.get('search', '').strip()

        if search:
            qs = qs.filter(
                Q(full_name__icontains=search)
                | Q(email__icontains=search)
            )

        return qs

    @extend_schema(
        summary='Ativar usuário',
        description='Ativa a conta de um usuário e registra a operação na auditoria.',
        request=None,
        responses={
            200: OpenApiResponse(
                response=inline_serializer(
                    name='AdminUserActivateResponse',
                    fields={'detail': serializers.CharField()},
                ),
                description='Usuário ativado.',
            ),
            400: OpenApiResponse(description='Operação não permitida.'),
        },
        tags=['Administração - Usuários'],
    )
    @action(detail=True, methods=['post'], url_path='ativar')
    def activate(self, request, pk=None):
        with transaction.atomic():
            user = User.objects.select_for_update().get(
                pk=self.get_object().pk
            )

            old = user.is_active
            user.is_active = True
            user.save(update_fields=['is_active'])

            if not old:
                audit(
                    request.user,
                    'user_activated',
                    user,
                    before={'active': False},
                    after={'active': True},
                )

        return Response({'detail': 'Usuário ativado.'})

    @extend_schema(
        summary='Inativar usuário',
        description=(
            'Inativa a conta de um usuário. Não permite que o administrador '
            'inative a própria conta. A operação é registrada na auditoria.'
        ),
        request=None,
        responses={
            200: OpenApiResponse(
                response=inline_serializer(
                    name='AdminUserDeactivateResponse',
                    fields={'detail': serializers.CharField()},
                ),
                description='Usuário inativado.',
            ),
            400: OpenApiResponse(description='Operação não permitida.'),
        },
        tags=['Administração - Usuários'],
    )
    @action(detail=True, methods=['post'], url_path='inativar')
    def deactivate(self, request, pk=None):
        with transaction.atomic():
            user = User.objects.select_for_update().get(
                pk=self.get_object().pk
            )

            if user.pk == request.user.pk:
                raise ValidationError(
                    'Não é permitido inativar a própria conta.'
                )

            if user.is_active:
                user.is_active = False
                user.save(update_fields=['is_active'])

                audit(
                    request.user,
                    'user_deactivated',
                    user,
                    before={'active': True},
                    after={'active': False},
                )

        return Response({'detail': 'Usuário inativado.'})

    @extend_schema(
        summary='Alterar perfil de usuário',
        description=(
            'Permite ao administrador alterar diretamente o perfil de '
            'qualquer usuário para participante, organizador ou '
            'administrador. Para promover a organizador, exige SIAPE e '
            'e-mail institucional. Essa operação não cria solicitação '
            'de aprovação. Antes de retirar de um organizador ou '
            'administrador a possibilidade de ser responsável por eventos, '
            'é necessário transferir seus eventos futuros ou em andamento.'
        ),
        request=inline_serializer(
            name='AdminChangeUserRoleRequest',
            fields={
                'role': serializers.ChoiceField(
                    choices=['admin', 'participant', 'organizer']
                ),
                'siape': serializers.CharField(
                    required=False,
                    allow_blank=True,
                    max_length=30,
                ),
                'institutional_email': serializers.EmailField(
                    required=False,
                    allow_blank=True,
                ),
            },
        ),
        responses={
            200: OpenApiResponse(
                response=inline_serializer(
                    name='AdminChangeUserRoleResponse',
                    fields={
                        'detail': serializers.CharField(),
                        'user': UserSerializer(),
                    },
                ),
                description='Perfil atualizado.',
            ),
            400: OpenApiResponse(
                description='Dados inválidos ou operação não permitida.'
            ),
        },
        tags=['Administração - Usuários'],
    )
    @action(detail=True, methods=['post'], url_path='alterar-perfil')
    def change_role(self, request, pk=None):
        """Altera diretamente o perfil de qualquer usuário."""
        target_role = request.data.get('role')

        if target_role not in ('admin', 'participant', 'organizer'):
            raise ValidationError({
                'role': 'Informe organizer, admin ou participant.'
            })

        try:
            with transaction.atomic():
                user = User.objects.select_for_update().get(
                    pk=self.get_object().pk
                )

                if user.pk == request.user.pk:
                    raise ValidationError(
                        'Não é permitido alterar o próprio perfil.'
                    )

                old_role = user.role

                fields_to_update = ['role']

                # Promoção direta para organizador.
                if target_role == 'organizer':
                    siape = serializers.CharField(
                        max_length=30,
                        allow_blank=True,
                        trim_whitespace=True,
                    ).run_validation(
                        request.data.get('siape', '')
                    )

                    institutional_email = serializers.EmailField(
                        allow_blank=True,
                    ).run_validation(
                        request.data.get('institutional_email', '')
                    )

                    siape = normalize_siape(siape)
                    institutional_email = normalize_email(
                        institutional_email
                    )

                    if not siape or not institutional_email:
                        raise ValidationError({
                            'detail': (
                                'SIAPE e e-mail institucional são '
                                'obrigatórios para o perfil de organizador.'
                            )
                        })

                    # Verifica se o SIAPE pertence a outra conta.
                    if User.objects.filter(
                        siape=siape
                    ).exclude(pk=user.pk).exists():
                        raise ValidationError({
                            'siape': 'SIAPE já utilizado por outro usuário.'
                        })

                    # Verifica solicitações pendentes ou aprovadas
                    # pertencentes a outras contas.
                    if OrganizerRequest.objects.filter(
                        siape=siape,
                        status__in=['pending', 'approved'],
                    ).exclude(user=user).exists():
                        raise ValidationError({
                            'siape': (
                                'SIAPE já utilizado em outra solicitação.'
                            )
                        })

                    # Verifica se o e-mail institucional pertence
                    # a outra conta.
                    if User.objects.filter(
                        institutional_email__iexact=institutional_email
                    ).exclude(pk=user.pk).exclude(
                        institutional_email=''
                    ).exists():
                        raise ValidationError({
                            'institutional_email': (
                                'E-mail institucional já utilizado.'
                            )
                        })

                    # Não permite utilizar e-mail reservado por
                    # outra solicitação pendente.
                    if OrganizerRequest.objects.filter(
                        institutional_email__iexact=institutional_email,
                        status='pending',
                    ).exclude(user=user).exists():
                        raise ValidationError({
                            'institutional_email': (
                                'E-mail institucional reservado por '
                                'outra solicitação pendente.'
                            )
                        })

                    user.siape = siape
                    user.institutional_email = institutional_email

                    fields_to_update.extend([
                        'siape',
                        'institutional_email',
                    ])

                # Ao transformar em participante, remove os dados
                # institucionais do perfil de organizador.
                elif target_role == 'participant':
                    user.siape = None
                    user.institutional_email = ''

                    fields_to_update.extend([
                        'siape',
                        'institutional_email',
                    ])

                # Ao transformar em administrador, mantém os dados
                # institucionais existentes, se houver.

                user.role = target_role
                user.save(update_fields=fields_to_update)

                audit(
                    request.user,
                    'user_role_changed',
                    user,
                    before={'role': old_role},
                    after={'role': target_role},
                )

        except IntegrityError:
            raise ValidationError({
                'detail': (
                    'SIAPE ou e-mail institucional já utilizado. '
                    'Verifique os dados informados.'
                )
            })

        return Response({
            'detail': 'Perfil atualizado.',
            'user': UserSerializer(user).data,
        })

    @extend_schema(
        summary='Revogar perfil de organizador',
        description=(
            'Transforma um organizador em participante. A operação só é '
            'permitida quando não existem eventos futuros ou em andamento '
            'sob sua responsabilidade.'
        ),
        request=None,
        responses={
            200: OpenApiResponse(
                response=inline_serializer(
                    name='AdminRevokeOrganizerResponse',
                    fields={'detail': serializers.CharField()},
                ),
                description='Permissão revogada.',
            ),
            400: OpenApiResponse(
                description='Usuário não é organizador ou possui eventos a transferir.'
            ),
        },
        tags=['Administração - Usuários'],
    )
    @action(
        detail=True,
        methods=['post'],
        url_path='revogar-perfil-organizador',
    )
    def revoke_organizer(self, request, pk=None):
        with transaction.atomic():
            user = User.objects.select_for_update().get(
                pk=self.get_object().pk
            )

            if user.role != 'organizer':
                raise ValidationError('Usuário não é organizador.')

            if user.organized_events.filter(
                deleted_at__isnull=True,
                cancelled_at__isnull=True,
                ends_at__gt=timezone.now(),
            ).exists():
                raise ValidationError(
                    'Reatribua os eventos antes de revogar a permissão.'
                )

            user.role = 'participant'
            user.siape = None
            user.institutional_email = ''

            user.save(
                update_fields=[
                    'role',
                    'siape',
                    'institutional_email',
                ]
            )

            audit(
                request.user,
                'user_role_changed',
                user,
                before={'role': 'organizer'},
                after={'role': 'participant'},
            )

        return Response({'detail': 'Permissão revogada.'})


@extend_schema_view(
    list=extend_schema(
        summary='Listar solicitações de organizador',
        description=(
            'Lista as solicitações de cadastro como organizador, incluindo '
            'os dados do usuário solicitante e do administrador responsável '
            'pela análise, quando houver.'
        ),
        responses={
            200: OpenApiResponse(
                response=OrganizerRequestSerializer(many=True),
                description='Lista de solicitações de organizador.',
            ),
        },
        tags=['Administração - Organizadores'],
    ),
    retrieve=extend_schema(
        summary='Consultar solicitação de organizador',
        description='Retorna os dados de uma solicitação de organizador.',
        responses={
            200: OpenApiResponse(
                response=OrganizerRequestSerializer,
                description='Dados da solicitação consultada.',
            ),
            404: OpenApiResponse(
                description='Solicitação não encontrada.',
            ),
        },
        tags=['Administração - Organizadores'],
    ),
)
class OrganizerRequestViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAdmin]
    serializer_class = OrganizerRequestSerializer

    queryset = (
        OrganizerRequest.objects
        .select_related('user', 'reviewed_by')
        .all()
        .order_by('-requested_at')
    )

    def get_queryset(self):
        queryset = super().get_queryset()

        # Filtra as solicitações na listagem pelo status informado.
        if self.action == 'list':
            status = self.request.query_params.get('status')

            if status:
                queryset = queryset.filter(status=status)

        return queryset

    @extend_schema(
        summary='Aprovar solicitação de organizador',
        description=(
            'Aprova uma solicitação pendente e altera o perfil do usuário '
            'para organizador. Verifica se o usuário está ativo e se o SIAPE '
            'e o e-mail institucional ainda estão disponíveis.'
        ),
        request=None,
        responses={
            200: OpenApiResponse(
                response=inline_serializer(
                    name='OrganizerRequestApproveResponse',
                    fields={'detail': serializers.CharField()},
                ),
                description='Organizador aprovado.',
            ),
            400: OpenApiResponse(
                description='Solicitação já analisada, usuário inativo ou dados duplicados.'
            ),
        },
        tags=['Administração - Organizadores'],
    )
    @action(detail=True, methods=['post'], url_path='aprovar')
    def approve(self, request, pk=None):
        with transaction.atomic():
            req = (
                OrganizerRequest.objects
                .select_for_update()
                .select_related('user')
                .get(pk=self.get_object().pk)
            )

            if req.status != 'pending':
                raise ValidationError('Solicitação já analisada.')

            user = User.objects.select_for_update().get(
                pk=req.user_id
            )

            if not user.is_active:
                raise ValidationError(
                    'Usuário inativo não pode ser aprovado.'
                )

            institutional_email = (
                req.institutional_email.strip().lower()
            )
            siape = req.siape.strip()

            if User.objects.filter(
                siape=siape
            ).exclude(pk=user.pk).exists():
                raise ValidationError('SIAPE já utilizado.')

            if User.objects.filter(
                institutional_email__iexact=institutional_email
            ).exclude(pk=user.pk).exclude(
                institutional_email=''
            ).exists():
                raise ValidationError(
                    'E-mail institucional já utilizado.'
                )

            user.role = 'organizer'
            user.siape = siape
            user.institutional_email = institutional_email

            try:
                # Savepoint permite tratar a violação de unicidade
                # sem deixar a transação externa inutilizável.
                with transaction.atomic():
                    user.save(
                        update_fields=[
                            'role',
                            'siape',
                            'institutional_email',
                        ]
                    )
            except IntegrityError:
                raise ValidationError(
                    'SIAPE ou e-mail institucional já utilizado.'
                )

            req.status = 'approved'
            req.reviewed_by = request.user
            req.reviewed_at = timezone.now()

            req.save(
                update_fields=[
                    'status',
                    'reviewed_by',
                    'reviewed_at',
                ]
            )

            audit(request.user, 'organizer_approved', user)

        return Response({'detail': 'Organizador aprovado.'})

    @extend_schema(
        summary='Rejeitar solicitação de organizador',
        description=(
            'Rejeita uma solicitação pendente, registrando a justificativa, '
            'o administrador responsável e a data da análise.'
        ),
        request=inline_serializer(
            name='OrganizerRequestRejectRequest',
            fields={
                'justification': serializers.CharField(
                    required=False,
                    allow_blank=True,
                ),
            },
        ),
        responses={
            200: OpenApiResponse(
                response=inline_serializer(
                    name='OrganizerRequestRejectResponse',
                    fields={'detail': serializers.CharField()},
                ),
                description='Solicitação rejeitada.',
            ),
            400: OpenApiResponse(
                description='Solicitação já analisada.'
            ),
        },
        tags=['Administração - Organizadores'],
    )
    @action(detail=True, methods=['post'], url_path='rejeitar')
    def reject(self, request, pk=None):
        with transaction.atomic():
            req = OrganizerRequest.objects.select_for_update().get(
                pk=self.get_object().pk
            )

            if req.status != 'pending':
                raise ValidationError('Solicitação já analisada.')

            req.status = 'rejected'
            req.justification = request.data.get('justification', '')
            req.reviewed_by = request.user
            req.reviewed_at = timezone.now()

            req.save(
                update_fields=[
                    'status',
                    'justification',
                    'reviewed_by',
                    'reviewed_at',
                ]
            )

            audit(request.user, 'organizer_rejected', req)

        return Response({'detail': 'Solicitação rejeitada.'})


class OrganizerReassignmentView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        summary='Transferir responsabilidade de evento',
        description=(
            'Altera o organizador responsável por um evento futuro ou em '
            'andamento. O novo responsável deve ser um organizador ou '
            'administrador ativo e aprovado. A operação é registrada na auditoria.'
        ),
        request=OrganizerReassignmentSerializer,
        responses={
            200: OpenApiResponse(
                response=inline_serializer(
                    name='OrganizerReassignmentResponse',
                    fields={'detail': serializers.CharField()},
                ),
                description='Responsável do evento atualizado.',
            ),
            400: OpenApiResponse(
                description='Evento indisponível ou responsável inválido.'
            ),
            404: OpenApiResponse(description='Evento não encontrado.'),
        },
        tags=['Administração - Eventos'],
    )
    def patch(self, request, pk):
        with transaction.atomic():
            event = Event.objects.select_for_update().get(pk=pk)

            if event.deleted_at:
                raise ValidationError(
                    'Evento excluído não pode receber novo responsável.'
                )

            if event.cancelled_at:
                raise ValidationError(
                    'Evento cancelado não pode receber novo responsável.'
                )

            if event.ends_at <= timezone.now():
                raise ValidationError(
                    'Evento finalizado não pode receber novo responsável.'
                )

            organizer_id = request.data.get('organizer')

            organizer = User.objects.filter(
                pk=organizer_id,
                role__in=('organizer', 'admin'),
                is_active=True,
            ).first()

            if not organizer:
                raise ValidationError(
                    'Responsável aprovado (organizador ou administrador) '
                    'e ativo obrigatório.'
                )

            validate_event_organizer(organizer)

            old = str(event.organizer_id)
            event.organizer = organizer
            event.save(update_fields=['organizer'])

            audit(
                request.user,
                'organizer_reassigned',
                event,
                before={'organizer': old},
                after={'organizer': str(organizer.pk)},
            )

        return Response({'detail': 'Responsável do evento atualizado.'})


class DashboardView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        summary='Consultar painel administrativo',
        description=(
            'Retorna indicadores gerais do sistema: quantidade de usuários '
            'por perfil e situação, eventos por situação, inscrições, '
            'solicitações pendentes de organizador e certificados emitidos.'
        ),
        responses={
            200: OpenApiResponse(
                response=DashboardSerializer,
                description='Indicadores gerais do sistema.',
            ),
        },
        tags=['Administração - Painel'],
    )
    def get(self, request):
        usuarios = User.objects.all()
        eventos = Event.objects.select_related('organizer').all()

        situacoes_eventos = {
            'inscricoes_abertas': 0,
            'em_breve': 0,
            'em_andamento': 0,
            'encerrados': 0,
            'cancelados': 0,
            'excluidos': 0,
            'pendentes_responsavel': 0,
        }

        mapa_situacoes = {
            'inscricoes_abertas': 'inscricoes_abertas',
            'em_breve': 'em_breve',
            'em_andamento': 'em_andamento',
            'encerrado': 'encerrados',
            'cancelado': 'cancelados',
            'excluido': 'excluidos',
            'pendente_responsavel': 'pendentes_responsavel',
        }

        for evento in eventos:
            chave = mapa_situacoes.get(evento.status)

            if chave:
                situacoes_eventos[chave] += 1

        return Response({
            'usuarios': {
                'total': usuarios.count(),
                'participantes': usuarios.filter(
                    role='participant'
                ).count(),
                'organizadores': usuarios.filter(
                    role='organizer'
                ).count(),
                'organizadores_ativos': usuarios.filter(
                    role='organizer',
                    is_active=True
                ).count(),
                'administradores': usuarios.filter(
                    role='admin'
                ).count(),
                'ativos': usuarios.filter(is_active=True).count(),
                'inativos': usuarios.filter(is_active=False).count(),
            },
            'eventos': {
                'total': eventos.count(),
                'por_situacao': situacoes_eventos,
            },
            'inscricoes': {
                'total': Registration.objects.count(),
                'ativas': Registration.objects.filter(
                    status='active'
                ).count(),
                'canceladas': Registration.objects.filter(
                    status='cancelled'
                ).count(),
            },
            'solicitacoes_organizador_pendentes': (
                OrganizerRequest.objects.filter(status='pending').count()
            ),
            'certificados_emitidos': Certificate.objects.count(),
        })


@extend_schema_view(
    list=extend_schema(
        summary='Listar registros de auditoria',
        description=(
            'Lista os registros de auditoria das operações administrativas.'
        ),
        responses={
            200: OpenApiResponse(
                response=AuditLogSerializer(many=True),
                description='Lista de registros de auditoria.',
            ),
        },
        tags=['Administração - Auditoria'],
    ),
    retrieve=extend_schema(
        summary='Consultar registro de auditoria',
        description='Retorna os detalhes de um registro de auditoria.',
        responses={
            200: OpenApiResponse(
                response=AuditLogSerializer,
                description='Dados de um registro de auditoria.',
            ),
            404: OpenApiResponse(
                description='Registro de auditoria não encontrado.',
            ),
        },
        tags=['Administração - Auditoria'],
    ),
)
class AuditViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAdmin]
    serializer_class = AuditLogSerializer
    queryset = AuditLog.objects.all()


class PDFRenderer(BaseRenderer):
    """Permite que as Views de exportação aceitem requisições de PDF."""

    media_type = 'application/pdf'
    format = 'pdf'
    charset = None

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return data


class RelatorioParticipantesView(APIView):
    permission_classes = [IsAdmin]
    renderer_classes = [PDFRenderer]

    @extend_schema(
        summary='Exportar relatório de participantes',
        description=(
            'Gera um arquivo PDF com os participantes cadastrados e suas '
            'inscrições em eventos.'
        ),
        responses={
            (200, 'application/pdf'): OpenApiResponse(
                response=OpenApiTypes.BINARY,
                description='Arquivo PDF com o relatório de participantes.',
            ),
        },
        tags=['Administração - Relatórios'],
    )
    def get(self, request):
        usuarios = (
            User.objects
            .prefetch_related('registrations__event')
            .order_by('full_name')
        )

        return relatorio_participantes(usuarios)


class RelatorioEventosView(APIView):
    permission_classes = [IsAdmin]
    renderer_classes = [PDFRenderer]

    @extend_schema(
        operation_id='administracao_relatorio_eventos_resumo',
        summary='Exportar relatório geral de eventos',
        description=(
            'Gera um arquivo PDF com os eventos cadastrados e informações '
            'sobre suas inscrições.'
        ),
        responses={
            (200, 'application/pdf'): OpenApiResponse(
                response=OpenApiTypes.BINARY,
                description='Arquivo PDF com o relatório geral de eventos.',
            ),
        },
        tags=['Administração - Relatórios'],
    )
    def get(self, request):
        eventos = (
            Event.objects
            .select_related('organizer')
            .prefetch_related('registrations')
            .order_by('-starts_at')
        )

        return relatorio_eventos(eventos)


class RelatorioEventoDetalhadoView(APIView):
    permission_classes = [IsAdmin]
    renderer_classes = [PDFRenderer]

    @extend_schema(
        operation_id='administracao_relatorio_evento_detalhado',
        summary='Exportar relatório detalhado de evento',
        description=(
            'Gera um arquivo PDF com informações detalhadas de um evento, '
            'incluindo inscrições e atividades vinculadas.'
        ),
        responses={
            (200, 'application/pdf'): OpenApiResponse(
                response=OpenApiTypes.BINARY,
                description='Arquivo PDF com o relatório detalhado do evento.',
            ),
            404: OpenApiResponse(
                description='Evento não encontrado.',
            ),
        },
        tags=['Administração - Relatórios'],
    )
    def get(self, request, pk):
        evento = get_object_or_404(
            Event.objects.select_related('organizer').prefetch_related(
                'registrations__user',
                'subevents__registrations__registration__user',
            ),
            pk=pk,
        )

        return relatorio_evento_detalhado(evento)
