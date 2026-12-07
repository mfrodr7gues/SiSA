
"""Regras de negócio de eventos, subeventos e sessões.

As validações ficam centralizadas neste módulo para serem reutilizadas
pelos serializers e demais operações da API.
"""

from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.events.models import Event
from apps.registrations.models import SubeventRegistration


def calculate_workload_minutes(parent):
    """
    Calcula os minutos das sessões de um evento ou atividade.

    Considera somente os intervalos dentro do período do responsável
    e evita contar sessões sobrepostas mais de uma vez.
    """
    inicio_periodo = parent.starts_at
    fim_periodo = parent.ends_at
    intervalos = []

    for sessao in parent.sessions.all():
        inicio = max(sessao.starts_at, inicio_periodo)
        fim = min(sessao.ends_at, fim_periodo)

        if inicio < fim:
            intervalos.append((inicio, fim))

    if not intervalos:
        return 0

    intervalos.sort(key=lambda intervalo: intervalo[0])

    inicio_atual, fim_atual = intervalos[0]
    segundos_totais = 0

    for inicio, fim in intervalos[1:]:
        if inicio <= fim_atual:
            fim_atual = max(fim_atual, fim)
        else:
            segundos_totais += (
                fim_atual - inicio_atual
            ).total_seconds()

            inicio_atual = inicio
            fim_atual = fim

    segundos_totais += (
        fim_atual - inicio_atual
    ).total_seconds()

    return int(segundos_totais // 60)


def calculate_subevent_workload_minutes(subevent):
    """Calcula a carga horária de uma atividade em minutos."""
    return calculate_workload_minutes(subevent)


def calculate_event_workload_minutes(event):
    """
    Calcula a carga horária total do evento em minutos.

    Se o evento possuir atividades, soma a carga horária de todas elas.
    Caso contrário, considera as sessões diretamente vinculadas ao evento.
    """
    subevents = event.subevents.all()

    if subevents.exists():
        return sum(
            calculate_subevent_workload_minutes(subevent)
            for subevent in subevents
        )

    return calculate_workload_minutes(event)


def may_manage(user, event):
    """Verifica se o usuário pode gerenciar o evento."""
    return bool(
        user.is_authenticated
        and user.is_active
        and user.role in ('organizer', 'admin')
        and event.organizer_id == user.pk
        and not event.deleted_at
    )


def validate_event_organizer(organizer):
    """Valida se o responsável pode assumir um evento."""
    if (
        not organizer
        or organizer.role not in ('organizer', 'admin')
        or not organizer.is_active
    ):
        raise ValidationError(
            'O responsável deve ser organizador ou administrador ativo.'
        )


def validate_event(data, instance=None):
    """Valida os dados de criação ou atualização de um evento."""

    def value(field):
        return data.get(field, getattr(instance, field, None))

    starts_at = value('starts_at')
    ends_at = value('ends_at')
    registration_opens_at = value('registration_opens_at')
    registration_closes_at = value('registration_closes_at')
    capacity = value('capacity')
    organizer = value('organizer')

    if starts_at >= ends_at:
        raise ValidationError('Período do evento inválido.')

    if (
        registration_opens_at >= registration_closes_at
        or registration_closes_at > starts_at
    ):
        raise ValidationError(
            'Período de inscrições deve terminar até o início do evento.'
        )

    if capacity < 1:
        raise ValidationError('Capacidade deve ser positiva.')

    validate_event_organizer(organizer)

    if not instance:
        return

    if instance.deleted_at:
        raise ValidationError('Evento excluído não pode ser alterado.')

    if instance.cancelled_at:
        raise ValidationError('Evento cancelado não pode ser alterado.')

    if instance.ends_at <= timezone.now():
        raise ValidationError('Evento finalizado não pode ser alterado.')

    if instance.registrations.filter(status='active').count() > capacity:
        raise ValidationError(
            'Capacidade menor que inscrições ativas.'
        )

    if instance.subevents.filter(capacity__gt=capacity).exists():
        raise ValidationError(
            'Capacidade inferior à de subevento existente.'
        )

    if instance.subevents.exclude(
        starts_at__gte=starts_at,
        ends_at__lte=ends_at,
    ).exists():
        raise ValidationError(
            'Subeventos fora do novo período.'
        )

    if instance.sessions.exclude(
        starts_at__gte=starts_at,
        ends_at__lte=ends_at,
    ).exists():
        raise ValidationError(
            'Sessões fora do novo período.'
        )

    periodo_alterado = (
        starts_at != instance.starts_at
        or ends_at != instance.ends_at
    )

    if (
        periodo_alterado
        and instance.registrations.filter(status='active').exists()
    ):
        raise ValidationError(
            'Não é permitido alterar período de evento com inscrições ativas.'
        )


def validate_subevent(data, instance=None):
    """Valida os dados de criação ou atualização de uma atividade."""

    def value(field):
        return data.get(field, getattr(instance, field, None))

    event = value('event')
    starts_at = value('starts_at')
    ends_at = value('ends_at')
    capacity = value('capacity')

    if (
        not event
        or event.deleted_at
        or event.cancelled_at
        or event.ends_at <= timezone.now()
    ):
        raise ValidationError('Evento indisponível.')

    if (
        starts_at >= ends_at
        or starts_at < event.starts_at
        or ends_at > event.ends_at
    ):
        raise ValidationError(
            'Período do subevento fora do evento.'
        )

    if capacity < 1 or capacity > event.capacity:
        raise ValidationError(
            'Capacidade inválida para o subevento.'
        )

    if not instance:
        return

    if instance.event_id != event.pk:
        raise ValidationError(
            'Não é permitido transferir subevento de evento.'
        )

    if instance.cancelled_at or instance.ends_at <= timezone.now():
        raise ValidationError(
            'Subevento encerrado ou cancelado.'
        )

    if instance.registrations.filter(status='active').count() > capacity:
        raise ValidationError(
            'Capacidade inferior às inscrições ativas.'
        )

    if instance.sessions.exclude(
        starts_at__gte=starts_at,
        ends_at__lte=ends_at,
    ).exists():
        raise ValidationError(
            'Sessões fora do período.'
        )


def _validate_session_conflicts(parent, starts_at, ends_at, instance=None):
    """Impede sobreposição de sessões da mesma atividade."""

    sessions = parent.sessions.all()

    if instance:
        sessions = sessions.exclude(pk=instance.pk)

    if sessions.filter(
        starts_at__lt=ends_at,
        ends_at__gt=starts_at,
    ).exists():
        raise ValidationError(
            'Sessões da mesma atividade não podem se sobrepor.'
        )


def _validate_subevent_participant_conflicts(
    subevent,
    starts_at,
    ends_at,
):
    """Verifica conflitos com outras atividades dos mesmos participantes."""

    registrations = SubeventRegistration.objects.filter(
        subevent=subevent,
        status='active',
        registration__status='active',
    ).values('registration_id')

    if not registrations.exists():
        return

    conflito = (
        SubeventRegistration.objects.filter(
            registration_id__in=registrations,
            status='active',
            registration__status='active',
        )
        .exclude(subevent=subevent)
        .filter(
            subevent__sessions__starts_at__lt=ends_at,
            subevent__sessions__ends_at__gt=starts_at,
        )
        .exists()
    )

    if conflito:
        raise ValidationError(
            'A sessão criaria conflito com outra atividade '
            'na qual há participantes inscritos.'
        )


def session_validation(data, instance=None):
    """Valida a criação ou atualização de uma sessão."""

    def value(field):
        return data.get(field, getattr(instance, field, None))

    if instance and hasattr(instance, 'event_id'):
        parent = value('event')
    elif instance:
        parent = value('subevent')
    else:
        parent = data.get('event') or data.get('subevent')

    if not parent:
        raise ValidationError('Atividade obrigatória.')

    starts_at = value('starts_at')
    ends_at = value('ends_at')

    if instance:
        parent_id = (
            instance.event_id
            if hasattr(instance, 'event_id')
            else instance.subevent_id
        )

        if parent.pk != parent_id:
            raise ValidationError(
                'Não é permitido transferir sessão entre atividades.'
            )

    if isinstance(parent, Event):
        event = parent
        subevent = None
    else:
        subevent = parent
        event = parent.event

        if subevent.cancelled_at:
            raise ValidationError(
                'Atividade cancelada não pode ter sessões alteradas.'
            )

    if event.deleted_at or event.cancelled_at:
        raise ValidationError(
            'Evento excluído ou cancelado não pode ter sessões alteradas.'
        )

    if event.ends_at <= timezone.now():
        raise ValidationError('Evento finalizado.')

    if subevent and subevent.ends_at <= timezone.now():
        raise ValidationError('Atividade finalizada.')

    if (
        starts_at >= ends_at
        or starts_at < parent.starts_at
        or ends_at > parent.ends_at
    ):
        raise ValidationError(
            'Sessão fora do período da atividade.'
        )

    _validate_session_conflicts(
        parent,
        starts_at,
        ends_at,
        instance,
    )

    if subevent:
        horarios_alterados = (
            not instance
            or starts_at != instance.starts_at
            or ends_at != instance.ends_at
        )

        if horarios_alterados:
            _validate_subevent_participant_conflicts(
                subevent,
                starts_at,
                ends_at,
            )
