
"""Inscrições e cancelamentos com controle transacional de vagas.

Os bloqueios dos registros relacionados são feitos dentro de transações
para proteger a capacidade e evitar alterações simultâneas inconsistentes.
"""

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError, PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from drf_spectacular.utils import (
    extend_schema,
    extend_schema_view,
    OpenApiResponse,
    inline_serializer,
)

from apps.events.models import Event, Subevent

from .models import (
    Registration,
    SubeventRegistration,
    RegistrationHistory,
)
from .serializers import (
    RegistrationSerializer,
    SubeventRegistrationSerializer,
    RegistrationHistorySerializer,
)


def check_registration_window(event):
    """Verifica se o período de inscrições do evento está disponível."""
    now = timezone.now()

    if (
        event.deleted_at
        or event.cancelled_at
        or not event.organizer.is_active
        or not event.registration_opens_at <= now < event.registration_closes_at
        or now >= event.starts_at
    ):
        raise ValidationError(
            'Inscrições indisponíveis neste momento.'
        )


def record(
    reg,
    action,
    old,
    new,
    actor,
    reason='',
    child=None,
):
    """Registra uma alteração no histórico da inscrição."""
    RegistrationHistory.objects.create(
        registration=reg,
        subevent_registration=child,
        action=action,
        previous_status=old,
        new_status=new,
        actor=actor,
        reason=reason,
    )


@extend_schema_view(
    list=extend_schema(
        summary='Listar inscrições',
        description=(
            'Lista as inscrições que o usuário autenticado pode consultar. '
            'Participantes visualizam suas próprias inscrições. '
            'Organizadores e administradores também podem consultar '
            'as inscrições dos eventos que organizam.'
        ),
        tags=['Inscrições'],
    ),
    retrieve=extend_schema(
        summary='Consultar inscrição',
        description='Consulta os detalhes de uma inscrição acessível ao usuário.',
        tags=['Inscrições'],
    ),
)
class RegistrationViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Registration.objects.none()
    serializer_class = RegistrationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = (
            Registration.objects
            .select_related('event', 'user')
            .prefetch_related('subevent_registrations__subevent')
        )

        user = self.request.user

        # Administradores podem consultar todas as inscrições.
        if user.role == 'admin':
            pass

        # Organizadores consultam as próprias inscrições
        # e as inscrições dos eventos sob sua responsabilidade.
        elif user.role == 'organizer':
            qs = (
                qs.filter(user=user)
                | qs.filter(event__organizer=user)
            ).distinct()

        # Participantes consultam somente as próprias inscrições.
        else:
            qs = qs.filter(user=user)

        # Aplica o filtro pelo evento, quando informado.
        event_id = self.request.query_params.get('event')

        if event_id:
            qs = qs.filter(event_id=event_id)

        return qs.order_by('-registered_at', '-id')

    @extend_schema(
        summary='Listar minhas inscrições',
        description='Retorna as inscrições do participante autenticado.',
        tags=['Inscrições'],
        responses={200: RegistrationSerializer(many=True)},
    )
    @action(detail=False, methods=['get'], url_path='minhas')
    def mine(self, request):
        qs = (
            Registration.objects
            .filter(user=request.user)
            .select_related('event')
            .prefetch_related('subevent_registrations__subevent')
            .order_by('-registered_at', '-id')
        )

        page = self.paginate_queryset(qs)

        if page is not None:
            return self.get_paginated_response(
                RegistrationSerializer(
                    page,
                    many=True,
                    context={'request': request},
                ).data
            )

        return Response(
            RegistrationSerializer(
                qs,
                many=True,
                context={'request': request},
            ).data
        )

    @extend_schema(
        summary='Realizar inscrição em evento',
        description=(
            'Inscreve o participante em um evento. Verifica o período '
            'de inscrições, a disponibilidade de vagas e as regras '
            'de participação. Uma inscrição anteriormente cancelada '
            'pode ser reativada quando as condições forem atendidas.'
        ),
        tags=['Inscrições'],
        request=inline_serializer(
            name='RealizarInscricaoRequest',
            fields={
                'event': serializers.UUIDField(),
            },
        ),
        responses={
            201: RegistrationSerializer,
            400: OpenApiResponse(description='Inscrição indisponível ou sem vagas.'),
        },
    )
    @action(detail=False, methods=['post'], url_path='realizar-inscricao')
    def enroll(self, request):
        user = request.user

        if not user.is_active:
            raise PermissionDenied('Usuário inativo não pode se inscrever.')

        with transaction.atomic():
            event = get_object_or_404(
                Event.objects.select_for_update().select_related(
                    'organizer'
                ),
                pk=request.data.get('event'),
            )

            check_registration_window(event)

            if (
                event.organizer_id == user.pk
                and user.role != 'admin'
            ):
                raise PermissionDenied(
                    'Organizador não pode participar do próprio evento.'
                )

            reg = (
                Registration.objects
                .select_for_update()
                .filter(event=event, user=user)
                .first()
            )

            if reg and reg.status == 'active':
                raise ValidationError('Você já está inscrito.')

            if (
                event.registrations.filter(status='active').count()
                >= event.capacity
            ):
                raise ValidationError('Evento sem vagas.')

            if reg:
                reg.status = 'active'
                reg.reactivated_at = timezone.now()
                reg.cancelled_at = None
                reg.save(
                    update_fields=[
                        'status',
                        'reactivated_at',
                        'cancelled_at',
                    ]
                )

                record(
                    reg,
                    'reactivated',
                    'cancelled',
                    'active',
                    user,
                )
            else:
                reg = Registration.objects.create(
                    event=event,
                    user=user,
                )

                record(
                    reg,
                    'created',
                    '',
                    'active',
                    user,
                )

        return Response(
            RegistrationSerializer(
                reg,
                context={'request': request},
            ).data,
            status=201,
        )

    @extend_schema(
        summary='Cancelar inscrição em evento',
        description=(
            'Permite que o participante cancele sua própria inscrição '
            'antes do início do evento. As inscrições ativas nas atividades '
            'vinculadas também são canceladas e registradas no histórico.'
        ),
        tags=['Inscrições'],
        request=None,
        responses={
            200: inline_serializer(
                name='CancelarInscricaoResponse',
                fields={'detail': serializers.CharField()},
            ),
            400: OpenApiResponse(description='Cancelamento indisponível.'),
        },
    )
    @action(detail=True, methods=['post'], url_path='cancelar')
    def cancel(self, request, pk=None):
        initial = self.get_object()

        with transaction.atomic():
            event = get_object_or_404(
                Event.objects.select_for_update(),
                pk=initial.event_id,
            )

            reg = get_object_or_404(
                Registration.objects.select_for_update(),
                pk=initial.pk,
            )

            if reg.user_id != request.user.pk:
                raise PermissionDenied('Inscrição de outro usuário.')

            if (
                reg.status != 'active'
                or event.starts_at <= timezone.now()
            ):
                raise ValidationError('Cancelamento indisponível.')

            now = timezone.now()

            reg.status = 'cancelled'
            reg.cancelled_at = now
            reg.save(
                update_fields=['status', 'cancelled_at']
            )

            record(
                reg,
                'cancelled',
                'active',
                'cancelled',
                request.user,
                'voluntary',
            )

            children = (
                SubeventRegistration.objects
                .select_for_update()
                .filter(
                    registration=reg,
                    status='active',
                )
            )

            for child in children:
                child.status = 'cancelled'
                child.cancelled_at = now
                child.save(
                    update_fields=['status', 'cancelled_at']
                )

                record(
                    reg,
                    'cancelled',
                    'active',
                    'cancelled',
                    request.user,
                    'parent_cancelled',
                    child,
                )

        return Response({'detail': 'Inscrição cancelada.'})

    @extend_schema(
        summary='Reativar inscrição em evento',
        description=(
            'Reativa uma inscrição cancelada, desde que o período '
            'de inscrições esteja aberto e ainda existam vagas.'
        ),
        tags=['Inscrições'],
        request=None,
        responses={
            200: RegistrationSerializer,
            400: OpenApiResponse(description='Reativação indisponível.'),
        },
    )
    @action(detail=True, methods=['post'], url_path='reativar')
    def reactivate(self, request, pk=None):
        initial = self.get_object()

        with transaction.atomic():
            event = get_object_or_404(
                Event.objects.select_for_update().select_related(
                    'organizer'
                ),
                pk=initial.event_id,
            )

            reg = get_object_or_404(
                Registration.objects.select_for_update(),
                pk=initial.pk,
            )

            if reg.user_id != request.user.pk:
                raise PermissionDenied('Inscrição de outro usuário.')

            check_registration_window(event)

            if reg.status != 'cancelled':
                raise ValidationError(
                    'Inscrição não está cancelada.'
                )

            if (
                event.organizer_id == request.user.pk
                and request.user.role != 'admin'
            ):
                raise PermissionDenied(
                    'Organizador não pode participar do próprio evento.'
                )

            if (
                event.registrations.filter(status='active').count()
                >= event.capacity
            ):
                raise ValidationError('Evento sem vagas.')

            reg.status = 'active'
            reg.cancelled_at = None
            reg.reactivated_at = timezone.now()
            reg.save(
                update_fields=[
                    'status',
                    'cancelled_at',
                    'reactivated_at',
                ]
            )

            record(
                reg,
                'reactivated',
                'cancelled',
                'active',
                request.user,
            )

        return Response(
            RegistrationSerializer(
                reg,
                context={'request': request},
            ).data
        )

    @extend_schema(
        summary='Inscrever-se em atividades',
        description=(
            'Inscreve o participante em uma atividade vinculada ao evento. '
            'Verifica a inscrição principal, a disponibilidade de vagas '
            'e possíveis conflitos de horários com outras atividades '
            'em que o participante já esteja inscrito.'
        ),
        tags=['Inscrições'],
        request=inline_serializer(
            name='InscreverAtividadeRequest',
            fields={
                'subevent': serializers.UUIDField(),
            },
        ),
        responses={
            201: SubeventRegistrationSerializer,
            400: OpenApiResponse(description='Inscrição na atividade indisponível.'),
        },
    )
    @action(detail=True, methods=['post'], url_path='atividades')
    def subevents(self, request, pk=None):
        initial = self.get_object()

        with transaction.atomic():
            event = get_object_or_404(
                Event.objects.select_for_update().select_related(
                    'organizer'
                ),
                pk=initial.event_id,
            )

            reg = get_object_or_404(
                Registration.objects.select_for_update(),
                pk=initial.pk,
            )

            if reg.user_id != request.user.pk:
                raise PermissionDenied('Inscrição de outro usuário.')

            check_registration_window(event)

            if reg.status != 'active':
                raise ValidationError(
                    'Inscrição principal não está ativa.'
                )

            sub = get_object_or_404(
                Subevent.objects.select_for_update(),
                pk=request.data.get('subevent'),
            )

            if (
                sub.event_id != reg.event_id
                or sub.cancelled_at
                or sub.starts_at <= timezone.now()
                or sub.ends_at <= timezone.now()
            ):
                raise ValidationError('Subevento indisponível.')

            child = (
                SubeventRegistration.objects
                .select_for_update()
                .filter(registration=reg, subevent=sub)
                .first()
            )

            if child and child.status == 'active':
                raise ValidationError(
                    'Já inscrito neste subevento.'
                )

            if (
                sub.registrations.filter(status='active').count()
                >= sub.capacity
            ):
                raise ValidationError('Subevento sem vagas.')

            others = (
                SubeventRegistration.objects
                .filter(
                    registration=reg,
                    status='active',
                )
                .exclude(subevent=sub)
                .select_related('subevent')
            )

            left = (
                list(
                    sub.sessions.values_list(
                        'starts_at',
                        'ends_at',
                    )
                )
                or [(sub.starts_at, sub.ends_at)]
            )

            for other in others:
                right = (
                    list(
                        other.subevent.sessions.values_list(
                            'starts_at',
                            'ends_at',
                        )
                    )
                    or [
                        (
                            other.subevent.starts_at,
                            other.subevent.ends_at,
                        )
                    ]
                )

                conflito = any(
                    inicio_a < fim_b and inicio_b < fim_a
                    for inicio_a, fim_a in left
                    for inicio_b, fim_b in right
                )

                if conflito:
                    raise ValidationError(
                        'Conflito de horários com outro '
                        'subevento inscrito.'
                    )

            if child:
                child.status = 'active'
                child.reactivated_at = timezone.now()
                child.cancelled_at = None
                child.save(
                    update_fields=[
                        'status',
                        'reactivated_at',
                        'cancelled_at',
                    ]
                )

                record(
                    reg,
                    'reactivated',
                    'cancelled',
                    'active',
                    request.user,
                    child=child,
                )
            else:
                child = SubeventRegistration.objects.create(
                    registration=reg,
                    subevent=sub,
                )

                record(
                    reg,
                    'created',
                    '',
                    'active',
                    request.user,
                    child=child,
                )

        return Response(
            SubeventRegistrationSerializer(child).data,
            status=201,
        )

    @extend_schema(
        summary='Consultar histórico da inscrição',
        description=(
            'Retorna o histórico de alterações da inscrição. '
            'O participante e o organizador responsável pelo evento '
            'podem consultar esses registros.'
        ),
        tags=['Inscrições'],
        request=None,
        responses={200: RegistrationHistorySerializer(many=True)},
    )
    @action(detail=True, methods=['get'], url_path='historico')
    def history(self, request, pk=None):
        reg = self.get_object()

        if (
            reg.user_id != request.user.pk
            and reg.event.organizer_id != request.user.pk
        ):
            raise PermissionDenied('Sem permissão.')

        history = reg.history.order_by('created_at', 'id')

        return Response(
            RegistrationHistorySerializer(
                history,
                many=True,
            ).data
        )


@extend_schema_view(
    list=extend_schema(
        summary='Listar inscrições em atividades',
        description=(
            'Lista as inscrições em atividades acessíveis ao usuário '
            'autenticado, conforme seu perfil e vínculo com os eventos.'
        ),
        tags=['Inscrições em atividades'],
    ),
    retrieve=extend_schema(
        summary='Consultar inscrição em atividade',
        description='Consulta os detalhes de uma inscrição em atividade.',
        tags=['Inscrições em atividades'],
    ),
)
class SubeventRegistrationViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = SubeventRegistration.objects.none()
    serializer_class = SubeventRegistrationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = (
            SubeventRegistration.objects
            .select_related(
                'registration__event',
                'registration__user',
                'subevent',
            )
        )

        user = self.request.user

        # Administradores podem consultar todas as inscrições.
        if user.role == 'admin':
            pass

        # Organizadores consultam as próprias inscrições
        # e as inscrições dos eventos sob sua responsabilidade.
        elif user.role == 'organizer':
            qs = (
                qs.filter(registration__user=user)
                | qs.filter(registration__event__organizer=user)
            ).distinct()

        # Participantes consultam somente as próprias inscrições.
        else:
            qs = qs.filter(registration__user=user)

        # Aplica o filtro pelo evento, quando informado.
        event_id = self.request.query_params.get('event')

        if event_id:
            qs = qs.filter(registration__event_id=event_id)

        # Aplica o filtro pela atividade selecionada.
        # O frontend pode enviar o identificador como "subevent" ou "activity".
        for parameter in ('subevent', 'activity'):
            subevent_id = self.request.query_params.get(parameter)

            if subevent_id:
                qs = qs.filter(subevent_id=subevent_id)

        return qs.order_by('-registered_at', '-id')

    @extend_schema(
        summary='Cancelar inscrição em atividade',
        description=(
            'Permite que o participante cancele sua própria inscrição '
            'em uma atividade, desde que a inscrição principal esteja '
            'ativa e os prazos permitam o cancelamento.'
        ),
        tags=['Inscrições em atividades'],
        request=None,
        responses={
            200: inline_serializer(
                name='CancelarInscricaoAtividadeResponse',
                fields={'detail': serializers.CharField()},
            ),
            400: OpenApiResponse(description='Cancelamento indisponível.'),
        },
    )
    @action(detail=True, methods=['post'], url_path='cancelar')
    def cancel(self, request, pk=None):
        initial = self.get_object()

        with transaction.atomic():
            event = get_object_or_404(
                Event.objects.select_for_update(),
                pk=initial.registration.event_id,
            )

            reg = get_object_or_404(
                Registration.objects.select_for_update(),
                pk=initial.registration_id,
            )

            child = get_object_or_404(
                SubeventRegistration.objects.select_for_update(),
                pk=initial.pk,
            )

            if reg.user_id != request.user.pk:
                raise PermissionDenied('Sem permissão.')

            if reg.status != 'active':
                raise ValidationError(
                    'Inscrição principal não está ativa.'
                )

            if (
                event.deleted_at
                or event.cancelled_at
                or child.subevent.cancelled_at
                or event.ends_at <= timezone.now()
                or child.subevent.starts_at <= timezone.now()
                or child.status != 'active'
            ):
                raise ValidationError('Cancelamento indisponível.')

            now = timezone.now()

            child.status = 'cancelled'
            child.cancelled_at = now
            child.save(
                update_fields=['status', 'cancelled_at']
            )

            record(
                reg,
                'cancelled',
                'active',
                'cancelled',
                request.user,
                'voluntary',
                child,
            )

        return Response({'detail': 'Participação cancelada.'})
