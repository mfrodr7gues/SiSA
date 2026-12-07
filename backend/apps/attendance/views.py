
"""Registro e exportação de frequência por organizadores responsáveis.

Uma frequência ausente significa não marcada, e não ausência.
"""

from io import BytesIO
from xml.sax.saxutils import escape

from django.db import transaction
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.renderers import BaseRenderer
from rest_framework.views import APIView

from drf_spectacular.utils import (
    extend_schema,
    extend_schema_view,
    OpenApiTypes,
    OpenApiResponse,
    OpenApiParameter,
)

from apps.events.models import Event, Subevent
from apps.registrations.models import Registration, SubeventRegistration

from .models import EventAttendance, SubeventAttendance
from .serializers import (
    EventAttendanceSerializer,
    SubeventAttendanceSerializer,
)


def can_manage_event(user, event):
    """Verifica se o usuário é o responsável pelo evento."""
    return (
        user.is_active
        and user.role in ('organizer', 'admin')
        and event.organizer_id == user.pk
    )


def can_export_attendance(user, event):
    """Verifica quem pode exportar listas de frequência em PDF."""
    return (
        user.is_active
        and (
            user.role == 'admin'
            or (
                user.role == 'organizer'
                and event.organizer_id == user.pk
            )
        )
    )


def lock_registration(registration, registration_field):
    """Obtém a inscrição com bloqueios na ordem usada pelo módulo."""

    if registration_field == 'registration':
        # Frequência do evento.
        initial = Registration.objects.only('event_id').get(
            pk=registration.pk
        )

        Event.objects.select_for_update().get(pk=initial.event_id)

        return Registration.objects.select_for_update().select_related(
            'event__organizer',
            'user',
        ).get(pk=registration.pk)

    # Frequência de atividade.
    initial = SubeventRegistration.objects.select_related(
        'registration'
    ).get(pk=registration.pk)

    event_id = initial.registration.event_id

    # Ordem dos bloqueios: evento -> inscrição principal -> atividade -> inscrição na atividade.
    Event.objects.select_for_update().get(pk=event_id)

    parent_registration = Registration.objects.select_for_update().get(
        pk=initial.registration_id
    )

    Subevent.objects.select_for_update().get(
        pk=initial.subevent_id
    )

    child_registration = SubeventRegistration.objects.select_for_update().select_related(
        'subevent',
        'registration__event__organizer',
        'registration__user',
    ).get(pk=registration.pk)

    # A inscrição principal foi bloqueada para evitar alterações
    # simultâneas durante o registro da frequência.
    if child_registration.registration_id != parent_registration.pk:
        raise ValidationError('Inscrição na atividade inconsistente.')

    return child_registration


class AttendanceViewSet(viewsets.ModelViewSet):
    http_method_names = ['get', 'post', 'head', 'options']
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = self.queryset.all()
        user = self.request.user

        # Administradores podem consultar todas as frequências.
        if user.role == 'admin':
            pass

        # Organizadores consultam frequências dos eventos
        # sob sua responsabilidade e dos eventos que participaram.
        elif user.role == 'organizer':
            qs = (
                qs.filter(**{self.owner_path: user})
                | qs.filter(**{self.participant_path: user})
            ).distinct()

        # Participantes consultam apenas suas próprias frequências.
        else:
            qs = qs.filter(
                **{self.participant_path: user}
            )

        # Quando informado, limita a consulta ao evento solicitado.
        event_id = self.request.query_params.get('event')

        if event_id:
            qs = qs.filter(**{self.event_path: event_id})

        # Quando a consulta for de frequência de atividade,
        # limita os resultados à atividade selecionada.
        subevent_path = getattr(self, 'subevent_path', None)

        if subevent_path:
            for parameter in ('subevent', 'activity'):
                subevent_id = self.request.query_params.get(parameter)

                if subevent_id:
                    qs = qs.filter(**{subevent_path: subevent_id})

        return qs.order_by('-recorded_at', '-id')

    def check_record(self, registration):
        """Valida permissões e condições para registrar a frequência."""

        if isinstance(registration, Registration):
            event = registration.event
            activity = event
            parent_registration = registration
        else:
            event = registration.registration.event
            activity = registration.subevent
            parent_registration = registration.registration

        if not can_manage_event(self.request.user, event):
            raise PermissionDenied(
                'Somente o organizador responsável ou um administrador '
                'responsável pelo evento pode registrar frequência.'
            )

        if (
            event.cancelled_at
            or event.deleted_at
            or activity.cancelled_at
            or timezone.now() >= activity.ends_at
        ):
            raise ValidationError(
                'Frequência não pode ser registrada após o encerramento '
                'ou cancelamento.'
            )

        if parent_registration.status != 'active':
            raise ValidationError(
                'Inscrição principal no evento não está ativa.'
            )

        if (
            isinstance(registration, SubeventRegistration)
            and registration.status != 'active'
        ):
            raise ValidationError(
                'Inscrição na atividade não está ativa.'
            )

    def perform_create(self, serializer):
        if serializer.validated_data.get('confirmar') is not True:
            raise ValidationError({
                'confirmar': (
                    'Confirme o lançamento da frequência antes de salvar.'
                )
            })

        registration = serializer.validated_data[self.registration_field]

        with transaction.atomic():
            # O bloqueio da inscrição impede que duas requisições
            # simultâneas registrem a mesma frequência.
            locked_registration = lock_registration(
                registration,
                self.registration_field,
            )

            self.check_record(locked_registration)

            if self.queryset.filter(
                **{self.registration_field: locked_registration}
            ).exists():
                raise ValidationError(
                    'Frequência já registrada e não pode ser alterada.'
                )

            serializer.save(
                **{
                    self.registration_field: locked_registration,
                    'recorded_by': self.request.user,
                }
            )


@extend_schema_view(
    list=extend_schema(
        summary='Listar frequências dos eventos',
        description=(
            'Lista os registros de frequência dos eventos acessíveis '
            'ao usuário autenticado. Organizadores consultam frequências '
            'dos eventos sob sua responsabilidade e suas próprias '
            'frequências como participantes. Administradores podem '
            'consultar todas as frequências.'
        ),
        tags=['Frequência'],
    ),
    retrieve=extend_schema(
        summary='Consultar frequência de evento',
        description='Consulta um registro individual de frequência de evento.',
        tags=['Frequência'],
    ),
    create=extend_schema(
        summary='Registrar frequência em evento',
        description=(
            'Registra a presença ou ausência de um participante em um evento. '
            'A operação exige confirmação explícita e só pode ser realizada '
            'pelo organizador responsável. Cada inscrição pode ter apenas '
            'um registro de frequência.'
        ),
        tags=['Frequência'],
        request=EventAttendanceSerializer,
        responses={
            201: EventAttendanceSerializer,
            400: OpenApiResponse(
                description='Dados inválidos, inscrição inativa ou frequência já registrada.'
            ),
            403: OpenApiResponse(
                description='Usuário sem permissão para registrar frequência.'
            ),
        },
    ),
)
class EventAttendanceViewSet(AttendanceViewSet):
    queryset = EventAttendance.objects.select_related(
        'registration__event__organizer',
        'registration__user',
    )
    serializer_class = EventAttendanceSerializer
    registration_field = 'registration'
    owner_path = 'registration__event__organizer'
    participant_path = 'registration__user'
    event_path = 'registration__event_id'


@extend_schema_view(
    list=extend_schema(
        summary='Listar frequências das atividades',
        description=(
            'Lista os registros de frequência das atividades acessíveis '
            'ao usuário autenticado, conforme seu vínculo com os eventos.'
        ),
        tags=['Frequência'],
    ),
    retrieve=extend_schema(
        summary='Consultar frequência de atividade',
        description='Consulta um registro individual de frequência de atividade.',
        tags=['Frequência'],
    ),
    create=extend_schema(
        summary='Registrar frequência em atividade',
        description=(
            'Registra a presença ou ausência de um participante em uma '
            'atividade vinculada a um evento. Exige confirmação explícita, '
            'inscrições ativas e autorização do organizador responsável. '
            'Cada inscrição na atividade pode ter apenas um registro.'
        ),
        tags=['Frequência'],
        request=SubeventAttendanceSerializer,
        responses={
            201: SubeventAttendanceSerializer,
            400: OpenApiResponse(
                description='Dados inválidos, inscrição inativa ou frequência já registrada.'
            ),
            403: OpenApiResponse(
                description='Usuário sem permissão para registrar frequência.'
            ),
        },
    ),
)
class SubeventAttendanceViewSet(AttendanceViewSet):
    queryset = SubeventAttendance.objects.select_related(
        'subevent_registration__subevent',
        'subevent_registration__registration__event__organizer',
        'subevent_registration__registration__user',
    )
    serializer_class = SubeventAttendanceSerializer
    registration_field = 'subevent_registration'
    owner_path = 'subevent_registration__registration__event__organizer'
    participant_path = 'subevent_registration__registration__user'
    event_path = 'subevent_registration__registration__event_id'
    subevent_path = 'subevent_registration__subevent_id'


class PDFRenderer(BaseRenderer):
    """Permite que as Views de exportação aceitem requisições de PDF."""

    media_type = 'application/pdf'
    format = 'pdf'
    charset = None

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return data


class AttendanceSheetViewSet(viewsets.ViewSet):
    """Exporta uma lista de participantes e presenças para impressão."""

    permission_classes = [IsAuthenticated]
    renderer_classes = [PDFRenderer]

    @extend_schema(
        summary='Exportar frequência do evento em PDF',
        description=(
            'Gera uma lista em PDF com os participantes inscritos '
            'ativamente no evento e a situação da frequência de cada um. '
            'A situação pode ser Presente, Ausente ou Não marcada. '
            'Não permite exportar quando não existem participantes inscritos. '
            'Organizadores responsáveis e administradores podem realizar a exportação.'
        ),
        parameters=[
            OpenApiParameter(
                name='id',
                type=OpenApiTypes.UUID,
                location=OpenApiParameter.PATH,
                description='Identificador do evento.',
            ),
        ],
        responses={
            (200, 'application/pdf'): OpenApiTypes.BINARY,
            400: OpenApiResponse(
                description='Evento sem participantes. Não há lista de frequência para exportar.'
            ),
            403: OpenApiResponse(
                description='Usuário sem permissão para exportar a lista.'
            ),
        },
        tags=['Frequência'],
    )
    def retrieve(self, request, pk=None):
        event = get_object_or_404(
            Event.objects.select_related('organizer'),
            pk=pk,
        )

        if not can_export_attendance(request.user, event):
            raise PermissionDenied(
                'Somente organizadores responsáveis e administradores '
                'podem baixar a lista.'
            )

        registrations = Registration.objects.filter(
            event=event,
            status='active',
        ).select_related(
            'user',
            'attendance',
        ).order_by('user__full_name')

        # Não gera PDF quando o evento não possui participantes ativos.
        if not registrations.exists():
            raise ValidationError(
                'Evento sem participantes. Não há lista de frequência para exportar.'
            )

        rows = [['Participante', 'E-mail', 'Frequência']]

        for registration in registrations:
            attendance = getattr(registration, 'attendance', None)

            if attendance is None:
                label = 'Não marcada'
            elif attendance.present:
                label = 'Presente'
            else:
                label = 'Ausente'

            rows.append([
                registration.user.full_name,
                registration.user.email,
                label,
            ])

        buffer = BytesIO()
        document = SimpleDocTemplate(buffer, pagesize=A4)
        styles = getSampleStyleSheet()

        title = Paragraph(
            f'Lista de frequência — {escape(event.title)}',
            styles['Heading1'],
        )

        table_rows = [
            [
                Paragraph(escape(str(value)), styles['BodyText'])
                for value in row
            ]
            for row in rows
        ]

        table = Table(
            table_rows,
            colWidths=[150, 175, 100],
            repeatRows=1,
        )

        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.lightgrey),
            ('VALIGN', (0, 0), (-1, -1), 'TOP'),
            ('GRID', (0, 0), (-1, -1), 0.4, colors.grey),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
        ]))

        document.build([title, Spacer(1, 14), table])
        buffer.seek(0)

        return FileResponse(
            buffer,
            as_attachment=True,
            filename=f'sisa-frequencia-{event.pk}.pdf',
            content_type='application/pdf',
        )


class SubeventAttendanceSheetView(APIView):
    """Exporta a frequência de uma atividade específica em PDF."""

    permission_classes = [IsAuthenticated]
    renderer_classes = [PDFRenderer]

    @extend_schema(
        summary='Exportar frequência da atividade em PDF',
        description=(
            'Gera uma lista em PDF com os participantes inscritos '
            'ativamente na atividade e a situação da frequência de cada um. '
            'A situação pode ser Presente, Ausente ou Não marcada. '
            'Não permite exportar quando não existem participantes inscritos. '
            'Organizadores responsáveis e administradores podem exportar.'
        ),
        responses={
            (200, 'application/pdf'): OpenApiTypes.BINARY,
            400: OpenApiResponse(
                description='Atividade sem participantes. Não há lista de frequência para exportar.'
            ),
            403: OpenApiResponse(
                description='Usuário sem permissão para exportar a lista.'
            ),
        },
        tags=['Frequência'],
    )
    def get(self, request, pk):
        atividade = get_object_or_404(
            Subevent.objects.select_related(
                'event',
                'event__organizer',
            ),
            pk=pk,
        )

        if not can_export_attendance(request.user, atividade.event):
            raise PermissionDenied(
                'Somente organizadores responsáveis e administradores '
                'podem baixar esta lista.'
            )

        inscricoes = SubeventRegistration.objects.filter(
            subevent=atividade,
            status='active',
            registration__status='active',
        ).select_related(
            'registration__user',
            'attendance',
        ).order_by('registration__user__full_name')

        # Não gera PDF quando a atividade não possui participantes ativos.
        if not inscricoes.exists():
            raise ValidationError(
                'Atividade sem participantes. Não há lista de frequência para exportar.'
            )

        linhas = [['Participante', 'E-mail', 'Frequência']]

        for inscricao in inscricoes:
            frequencia = getattr(inscricao, 'attendance', None)

            if frequencia is None:
                situacao = 'Não marcada'
            elif frequencia.present:
                situacao = 'Presente'
            else:
                situacao = 'Ausente'

            linhas.append([
                inscricao.registration.user.full_name,
                inscricao.registration.user.email,
                situacao,
            ])

        buffer = BytesIO()
        documento = SimpleDocTemplate(buffer, pagesize=A4)
        estilos = getSampleStyleSheet()

        titulo = Paragraph(
            f'Lista de frequência — {escape(atividade.title)}',
            estilos['Heading1'],
        )

        tabela_dados = [
            [
                Paragraph(escape(str(valor)), estilos['BodyText'])
                for valor in linha
            ]
            for linha in linhas
        ]

        tabela = Table(
            tabela_dados,
            colWidths=[150, 175, 100],
            repeatRows=1,
        )

        tabela.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.lightgrey),
            ('VALIGN', (0, 0), (-1, -1), 'TOP'),
            ('GRID', (0, 0), (-1, -1), 0.4, colors.grey),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
        ]))

        documento.build([titulo, Spacer(1, 14), tabela])
        buffer.seek(0)

        return FileResponse(
            buffer,
            as_attachment=True,
            filename=f'sisa-frequencia-atividade-{atividade.pk}.pdf',
            content_type='application/pdf',
        )
