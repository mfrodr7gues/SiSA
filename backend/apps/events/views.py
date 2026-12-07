
# Operações de eventos e atividades, com verificação de responsáveis.
# Cancelamentos e exclusões preservam o histórico e utilizam transações para proteger operações relacionadas.


from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from drf_spectacular.utils import (
    extend_schema,
    extend_schema_view,
    OpenApiParameter,
    OpenApiResponse,
    OpenApiTypes,
    inline_serializer,
)

from rest_framework import serializers

from apps.common import ensure
from apps.administration.audit import audit
from apps.registrations.models import RegistrationHistory

from .models import Event, Subevent, EventSession, SubeventSession
from .serializers import (
    EventSerializer,
    SubeventSerializer,
    EventSessionSerializer,
    SubeventSessionSerializer,
)
from .services import may_manage


@extend_schema_view(
    list=extend_schema(
        summary='Listar eventos',
        description=(
            'Lista os eventos cadastrados, excluindo por padrão aqueles '
            'que foram excluídos logicamente. Permite pesquisar por título, '
            'descrição ou tipo, filtrar pelo tipo e pela situação do evento. '
            'Administradores também podem solicitar a inclusão de eventos '
            'excluídos logicamente.'
        ),
        tags=['Eventos'],
        parameters=[
            OpenApiParameter(
                name='search',
                type=OpenApiTypes.STR,
                location=OpenApiParameter.QUERY,
                description='Pesquisa por título, descrição ou tipo do evento.',
            ),
            OpenApiParameter(
                name='type',
                type=OpenApiTypes.STR,
                location=OpenApiParameter.QUERY,
                description='Filtra pelo tipo do evento.',
            ),
            OpenApiParameter(
                name='status',
                type=OpenApiTypes.STR,
                location=OpenApiParameter.QUERY,
                description='Filtra pela situação calculada do evento.',
            ),
            OpenApiParameter(
                name='incluir_excluidos',
                type=OpenApiTypes.BOOL,
                location=OpenApiParameter.QUERY,
                description=(
                    'Quando informado como true, permite que administradores '
                    'incluam eventos excluídos logicamente na consulta.'
                ),
            ),
        ],
    ),
    retrieve=extend_schema(
        summary='Consultar evento',
        description='Retorna os dados de um evento específico.',
        tags=['Eventos'],
    ),
    create=extend_schema(
        summary='Criar evento',
        description=(
            'Cadastra um evento. Organizadores podem criar somente eventos '
            'sob sua própria responsabilidade. Administradores também podem '
            'criar eventos e definir o organizador responsável.'
        ),
        tags=['Eventos'],
    ),
    update=extend_schema(
        summary='Atualizar evento',
        description=(
            'Atualiza os dados de um evento. A operação exige permissão '
            'para gerenciar o evento. A transferência de responsabilidade '
            'não pode ser feita por esta operação e deve utilizar a rota '
            'administrativa específica.'
        ),
        tags=['Eventos'],
    ),
    partial_update=extend_schema(
        summary='Atualizar parcialmente evento',
        description=(
            'Atualiza parcialmente os dados de um evento. A operação exige '
            'permissão para gerenciar o evento. A transferência de '
            'responsabilidade deve utilizar a rota administrativa específica.'
        ),
        tags=['Eventos'],
    ),
    destroy=extend_schema(
        summary='Excluir evento',
        description=(
            'Realiza a exclusão lógica do evento, preservando seu histórico. '
            'Organizadores não podem excluir eventos que possuam inscrições, '
            'atividades ou sessões. Nesses casos, a exclusão é permitida '
            'somente a administradores.'
        ),
        tags=['Eventos'],
        responses={
            204: OpenApiResponse(description='Evento excluído logicamente.'),
        },
    ),
)
class EventViewSet(viewsets.ModelViewSet):
    serializer_class = EventSerializer
    queryset = (
        Event.objects
        .select_related('organizer', 'created_by')
        .annotate(
            registrations_count=Count(
                'registrations',
                filter=Q(registrations__status='active'),
                distinct=True,
            )
        )
        .order_by('-created_at')
    )

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user

        pode_ver_excluidos = (
            user.is_authenticated
            and user.is_active
            and user.role == 'admin'
            and self.request.query_params.get('incluir_excluidos') == 'true'
        )

        if not pode_ver_excluidos:
            qs = qs.filter(deleted_at__isnull=True)

        params = self.request.query_params

        if params.get('search'):
            qs = qs.filter(
                Q(title__icontains=params['search'])
                | Q(description__icontains=params['search'])
                | Q(event_type__icontains=params['search'])
            )

        if params.get('type'):
            qs = qs.filter(event_type__iexact=params['type'])

        if params.get('status'):
            ids_com_situacao = [
                evento.pk
                for evento in qs
                if evento.status == params['status']
            ]
            qs = qs.filter(pk__in=ids_com_situacao)

        return qs

    def perform_create(self, serializer):
        user = self.request.user

        ensure(
            user.is_authenticated
            and user.is_active
            and user.role in ('organizer', 'admin'),
            'Somente organizadores e administradores podem criar eventos.',
        )

        organizer = serializer.validated_data['organizer']

        if user.role == 'organizer' and organizer != user:
            raise PermissionDenied(
                'Organizador só pode criar eventos próprios.'
            )

        with transaction.atomic():
            obj = serializer.save(created_by=user)
            audit(user, 'event_created', obj)

    def perform_update(self, serializer):
        user = self.request.user
        obj = self.get_object()

        with transaction.atomic():
            obj = Event.objects.select_for_update().get(pk=obj.pk)

            ensure(
                may_manage(user, obj),
                'Sem permissão para alterar este evento.',
            )

            novo_responsavel = serializer.validated_data.get(
                'organizer',
                obj.organizer,
            )

            if novo_responsavel != obj.organizer:
                raise PermissionDenied(
                    'A transferência de responsável deve ser feita '
                    'pela rota administrativa específica.'
                )

            serializer.instance = obj
            obj = serializer.save()

            audit(user, 'event_updated', obj)

    def perform_destroy(self, obj):
        user = self.request.user

        with transaction.atomic():
            obj = Event.objects.select_for_update().get(pk=obj.pk)

            eh_administrador = (
                user.is_authenticated
                and user.is_active
                and user.role == 'admin'
            )

            if not eh_administrador and not may_manage(user, obj):
                raise PermissionDenied(
                    'Sem permissão para excluir este evento.'
                )

            if obj.deleted_at:
                raise ValidationError('Evento já foi excluído.')

            if not eh_administrador and (
                obj.registrations.exists()
                or obj.subevents.exists()
                or obj.sessions.exists()
            ):
                raise ValidationError(
                    'Evento com inscrições, atividades ou histórico '
                    'só pode ser excluído por administrador.'
                )

            now = timezone.now()
            obj.deleted_at = now
            obj.save(update_fields=['deleted_at'])

            audit(
                user,
                'event_deleted',
                obj,
                after={
                    'title': obj.title,
                    'deleted_at': now.isoformat(),
                },
            )

    @extend_schema(
        summary='Cancelar evento',
        description=(
            'Cancela um evento que ainda não foi finalizado. O cancelamento '
            'encerra as inscrições ativas do evento e das atividades '
            'vinculadas, registra o histórico das alterações e marca '
            'as atividades como canceladas. A operação não pode ser '
            'realizada em eventos excluídos, finalizados ou já cancelados.'
        ),
        tags=['Eventos'],
        request=None,
        responses={
            200: inline_serializer(
                name='EventCancelResponse',
                fields={
                    'detail': serializers.CharField(),
                },
            ),
        },
    )
    @action(detail=True, methods=['post'], url_path='cancelar')
    def cancel(self, request, pk=None):
        with transaction.atomic():
            obj = Event.objects.select_for_update().get(
                pk=self.get_object().pk
            )

            ensure(
                may_manage(request.user, obj),
                'Sem permissão para cancelar este evento.',
            )

            if obj.deleted_at:
                raise ValidationError(
                    'Evento excluído não pode ser cancelado.'
                )

            if obj.ends_at <= timezone.now():
                raise ValidationError(
                    'Evento finalizado não pode ser cancelado.'
                )

            if obj.cancelled_at:
                raise ValidationError('Evento já cancelado.')

            now = timezone.now()
            obj.cancelled_at = now
            obj.save(update_fields=['cancelled_at'])

            for reg in obj.registrations.filter(status='active'):
                reg.status = 'cancelled'
                reg.cancelled_at = now
                reg.save(update_fields=['status', 'cancelled_at'])

                RegistrationHistory.objects.create(
                    registration=reg,
                    action='cancelled',
                    previous_status='active',
                    new_status='cancelled',
                    actor=request.user,
                    reason='event_cancelled',
                )

                for child in reg.subevent_registrations.filter(
                    status='active'
                ):
                    child.status = 'cancelled'
                    child.cancelled_at = now
                    child.save(
                        update_fields=['status', 'cancelled_at']
                    )

                    RegistrationHistory.objects.create(
                        registration=reg,
                        subevent_registration=child,
                        action='cancelled',
                        previous_status='active',
                        new_status='cancelled',
                        actor=request.user,
                        reason='event_cancelled',
                    )

            obj.subevents.filter(
                cancelled_at__isnull=True
            ).update(cancelled_at=now)

            audit(request.user, 'event_cancelled', obj)

        return Response({
            'detail': 'Evento cancelado e inscrições encerradas.'
        })


@extend_schema_view(
    list=extend_schema(
        summary='Listar atividades',
        description=(
            'Lista as atividades vinculadas aos eventos que não foram '
            'excluídos logicamente. Pode filtrar as atividades pelo '
            'identificador do evento.'
        ),
        tags=['Atividades'],
        parameters=[
            OpenApiParameter(
                name='event',
                type=OpenApiTypes.STR,
                location=OpenApiParameter.QUERY,
                description='Identificador do evento ao qual a atividade pertence.',
            ),
        ],
    ),
    retrieve=extend_schema(
        summary='Consultar atividade',
        description='Retorna os dados de uma atividade específica.',
        tags=['Atividades'],
    ),
    create=extend_schema(
        summary='Criar atividade',
        description=(
            'Cria uma atividade vinculada a um evento. É necessário ter '
            'permissão para gerenciar o evento informado.'
        ),
        tags=['Atividades'],
    ),
    update=extend_schema(
        summary='Atualizar atividade',
        description=(
            'Atualiza os dados de uma atividade. É necessário ter '
            'permissão para gerenciar o evento ao qual ela pertence.'
        ),
        tags=['Atividades'],
    ),
    partial_update=extend_schema(
        summary='Atualizar parcialmente atividade',
        description=(
            'Atualiza parcialmente os dados de uma atividade. É necessário '
            'ter permissão para gerenciar o evento ao qual ela pertence.'
        ),
        tags=['Atividades'],
    ),
    destroy=extend_schema(
        summary='Excluir atividade',
        description=(
            'Exclui uma atividade sem inscrições ou sessões associadas. '
            'Atividades encerradas ou canceladas, assim como atividades '
            'vinculadas a eventos encerrados ou cancelados, não podem '
            'ser excluídas.'
        ),
        tags=['Atividades'],
        responses={
            204: OpenApiResponse(description='Atividade excluída.'),
        },
    ),
)
class SubeventViewSet(viewsets.ModelViewSet):
    queryset = (
        Subevent.objects
        .select_related('event')
        .annotate(
            registrations_count=Count(
                'registrations__registration__user',
                filter=Q(
                    registrations__status='active',
                    registrations__registration__status='active',
                ),
                distinct=True,
            )
        )
    )
    serializer_class = SubeventSerializer

    def get_queryset(self):
        qs = super().get_queryset().filter(
            event__deleted_at__isnull=True
        )

        event_id = self.request.query_params.get('event')

        if event_id:
            qs = qs.filter(event_id=event_id)

        return qs

    def perform_create(self, serializer):
        event = serializer.validated_data['event']

        ensure(
            may_manage(self.request.user, event),
            'Sem permissão para criar atividade neste evento.',
        )

        with transaction.atomic():
            obj = serializer.save()
            audit(self.request.user, 'subevent_created', obj)

    def perform_update(self, serializer):
        obj = self.get_object()

        with transaction.atomic():
            event = Event.objects.select_for_update().get(
                pk=obj.event_id
            )

            ensure(
                may_manage(self.request.user, event),
                'Sem permissão para alterar esta atividade.',
            )

            obj = Subevent.objects.select_for_update().get(pk=obj.pk)
            serializer.instance = obj
            obj = serializer.save()

            audit(self.request.user, 'subevent_updated', obj)

    def perform_destroy(self, obj):
        with transaction.atomic():
            event = Event.objects.select_for_update().get(
                pk=obj.event_id
            )

            obj = Subevent.objects.select_for_update().get(pk=obj.pk)

            ensure(
                may_manage(self.request.user, event),
                'Sem permissão para excluir esta atividade.',
            )

            if (
                event.cancelled_at
                or event.ends_at <= timezone.now()
                or obj.cancelled_at
                or obj.ends_at <= timezone.now()
            ):
                raise ValidationError(
                    'Atividade encerrada ou cancelada não pode ser excluída.'
                )

            if obj.registrations.exists() or obj.sessions.exists():
                raise ValidationError(
                    'Subevento com histórico ou sessões não pode ser excluído.'
                )

            audit(self.request.user, 'subevent_deleted', obj)
            obj.delete()

    @extend_schema(
        summary='Cancelar atividade',
        description=(
            'Cancela uma atividade que ainda não foi finalizada e encerra '
            'suas inscrições ativas, registrando o histórico da operação. '
            'Não é permitido cancelar atividades excluídas, encerradas '
            'ou vinculadas a eventos cancelados ou finalizados.'
        ),
        tags=['Atividades'],
        request=None,
        responses={
            200: inline_serializer(
                name='SubeventCancelResponse',
                fields={
                    'detail': serializers.CharField(),
                },
            ),
        },
    )
    @action(detail=True, methods=['post'], url_path='cancelar')
    def cancel(self, request, pk=None):
        with transaction.atomic():
            subevent_id = self.get_object().pk

            subevent_inicial = Subevent.objects.select_related(
                'event'
            ).get(pk=subevent_id)

            event = Event.objects.select_for_update().get(
                pk=subevent_inicial.event_id
            )

            obj = Subevent.objects.select_for_update().get(
                pk=subevent_id
            )

            ensure(
                may_manage(request.user, event),
                'Sem permissão para cancelar esta atividade.',
            )

            if (
                event.deleted_at
                or event.cancelled_at
                or event.ends_at <= timezone.now()
                or obj.ends_at <= timezone.now()
            ):
                raise ValidationError(
                    'Atividade encerrada ou evento cancelado.'
                )

            if obj.cancelled_at:
                raise ValidationError('Subevento já cancelado.')

            now = timezone.now()
            obj.cancelled_at = now
            obj.save(update_fields=['cancelled_at'])

            for reg in obj.registrations.filter(status='active'):
                reg.status = 'cancelled'
                reg.cancelled_at = now
                reg.save(update_fields=['status', 'cancelled_at'])

                RegistrationHistory.objects.create(
                    registration=reg.registration,
                    subevent_registration=reg,
                    action='cancelled',
                    previous_status='active',
                    new_status='cancelled',
                    actor=request.user,
                    reason='subevent_cancelled',
                )

            audit(request.user, 'subevent_cancelled', obj)

        return Response({'detail': 'Subevento cancelado.'})


@extend_schema_view(
    list=extend_schema(
        summary='Listar sessões',
        description=(
            'Lista as sessões de eventos ou atividades, considerando '
            'somente registros vinculados a eventos que não foram '
            'excluídos logicamente.'
        ),
        tags=['Sessões'],
    ),
    retrieve=extend_schema(
        summary='Consultar sessão',
        description='Retorna os dados de uma sessão específica.',
        tags=['Sessões'],
    ),
    create=extend_schema(
        summary='Criar sessão',
        description=(
            'Cria uma sessão vinculada a um evento ou a uma atividade. '
            'A operação exige permissão para gerenciar o evento e não '
            'permite cadastrar sessões em eventos ou atividades encerrados '
            'ou cancelados.'
        ),
        tags=['Sessões'],
    ),
    update=extend_schema(
        summary='Atualizar sessão',
        description=(
            'Atualiza os dados de uma sessão. A operação exige permissão '
            'para gerenciar o evento ou atividade correspondente e não '
            'permite alterações em eventos ou atividades encerrados '
            'ou cancelados.'
        ),
        tags=['Sessões'],
    ),
    partial_update=extend_schema(
        summary='Atualizar parcialmente sessão',
        description=(
            'Atualiza parcialmente os dados de uma sessão. A operação '
            'exige permissão para gerenciar o evento ou atividade '
            'correspondente e não permite alterações em eventos ou '
            'atividades encerrados ou cancelados.'
        ),
        tags=['Sessões'],
    ),
    destroy=extend_schema(
        summary='Excluir sessão',
        description=(
            'Exclui uma sessão. A operação exige permissão para gerenciar '
            'o evento ou atividade correspondente e não permite exclusões '
            'em eventos ou atividades encerrados ou cancelados.'
        ),
        tags=['Sessões'],
        responses={
            204: OpenApiResponse(description='Sessão excluída.'),
        },
    ),
)
class SessionViewSet(viewsets.ModelViewSet):

    def get_queryset(self):
        qs = self.queryset.all()
        params = self.request.query_params

        if self.queryset.model is EventSession:
            qs = qs.filter(event__deleted_at__isnull=True)

            # Aceita os parâmetros event e event_id.
            event_id = (
                params.get('event')
                or params.get('event_id')
            )

            if event_id:
                qs = qs.filter(event_id=event_id)

            return qs

        qs = qs.filter(
            subevent__event__deleted_at__isnull=True
        )

        # Aceita os parâmetros subevent e subevent_id.
        subevent_id = (
            params.get('subevent')
            or params.get('subevent_id')
        )

        if subevent_id:
            qs = qs.filter(subevent_id=subevent_id)

        return qs

    def get_parent(self, obj):
        if isinstance(obj, EventSession):
            return obj.event

        return obj.subevent

    def get_event(self, parent):
        if isinstance(parent, Event):
            return parent

        return parent.event

    def check_parent(self, parent):
        event = self.get_event(parent)

        ensure(
            may_manage(self.request.user, event),
            'Sem permissão para gerenciar sessões desta atividade.',
        )

        if event.cancelled_at or event.ends_at <= timezone.now():
            raise ValidationError(
                'Evento encerrado ou cancelado.'
            )

        if isinstance(parent, Subevent):
            if (
                parent.cancelled_at
                or parent.ends_at <= timezone.now()
            ):
                raise ValidationError(
                    'Atividade encerrada ou cancelada.'
                )

    def perform_create(self, serializer):
        parent = (
            serializer.validated_data.get('event')
            or serializer.validated_data.get('subevent')
        )

        self.check_parent(parent)

        with transaction.atomic():
            event = self.get_event(parent)
            Event.objects.select_for_update().get(pk=event.pk)

            self.check_parent(parent)

            obj = serializer.save()
            audit(self.request.user, 'session_created', obj)

    def perform_update(self, serializer):
        obj = self.get_object()
        parent = self.get_parent(obj)
        event = self.get_event(parent)

        with transaction.atomic():
            Event.objects.select_for_update().get(pk=event.pk)

            self.check_parent(parent)

            obj = self.get_queryset().select_for_update().get(
                pk=obj.pk
            )
            serializer.instance = obj
            obj = serializer.save()

            audit(self.request.user, 'session_updated', obj)

    def perform_destroy(self, obj):
        parent = self.get_parent(obj)
        event = self.get_event(parent)

        with transaction.atomic():
            Event.objects.select_for_update().get(pk=event.pk)

            self.check_parent(parent)

            obj = self.get_queryset().select_for_update().get(
                pk=obj.pk
            )

            audit(self.request.user, 'session_deleted', obj)
            obj.delete()


class EventSessionViewSet(SessionViewSet):
    queryset = EventSession.objects.all()
    serializer_class = EventSessionSerializer


class SubeventSessionViewSet(SessionViewSet):
    queryset = SubeventSession.objects.all()
    serializer_class = SubeventSessionSerializer
