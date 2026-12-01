
from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.events.models import Event, Subevent, EventSession
from apps.registrations.models import (
    Registration,
    SubeventRegistration,
    RegistrationHistory,
)


def criar_usuario(role='participant', identificador='1'):
    return User.objects.create_user(
        email=f'{role}-{identificador}@example.com',
        password='Senha-Forte-2026!',
        full_name=f'Usuário {role}',
        role=role,
        siape=(
            f'SIAPE-{identificador}'
            if role == 'organizer'
            else None
        ),
    )


def criar_evento(organizador, **alteracoes):
    agora = timezone.now()

    dados = {
        'title': 'Evento de teste',
        'description': 'Descrição do evento',
        'event_type': 'Seminário',
        'location': 'Campus Cedro',
        'starts_at': agora + timedelta(days=3),
        'ends_at': agora + timedelta(days=4),
        'registration_opens_at': agora - timedelta(days=1),
        'registration_closes_at': agora + timedelta(days=2),
        'capacity': 20,
        'cover': 'events/teste.png',
        'organizer': organizador,
        'created_by': organizador,
    }
    dados.update(alteracoes)

    return Event.objects.create(**dados)


def criar_atividade(evento, **alteracoes):
    dados = {
        'event': evento,
        'title': 'Atividade de teste',
        'description': 'Descrição da atividade',
        'location': evento.location,
        'starts_at': evento.starts_at + timedelta(hours=1),
        'ends_at': evento.starts_at + timedelta(hours=2),
        'capacity': 10,
    }
    dados.update(alteracoes)

    return Subevent.objects.create(**dados)


@pytest.mark.django_db
def test_filter_by_status_keeps_logical_deletion_filter():
    agora = timezone.now()
    organizador = criar_usuario('organizer', 'filtro')

    evento = criar_evento(
        organizador,
        title='Evento excluído',
        deleted_at=agora,
    )

    cliente = APIClient()

    resposta_publica = cliente.get(
        '/api/v1/eventos/?status=excluido'
    )
    assert resposta_publica.status_code == 200
    assert resposta_publica.data['count'] == 0

    administrador = User.objects.create_superuser(
        email='admin-filtro@example.com',
        password='Senha-Forte-2026!',
        full_name='Administrador',
    )

    cliente.force_authenticate(user=administrador)

    resposta_admin = cliente.get(
        '/api/v1/eventos/?status=excluido&incluir_excluidos=true'
    )

    assert resposta_admin.status_code == 200
    assert resposta_admin.data['count'] == 1
    assert resposta_admin.data['results'][0]['id'] == str(evento.pk)


@pytest.mark.django_db
def test_organizer_can_update_own_event():
    organizador = criar_usuario('organizer', 'editar')
    evento = criar_evento(organizador)

    cliente = APIClient()
    cliente.force_authenticate(user=organizador)

    resposta = cliente.patch(
        f'/api/v1/eventos/{evento.pk}/',
        {'title': 'Título atualizado'},
        format='json',
    )

    assert resposta.status_code == 200

    evento.refresh_from_db()
    assert evento.title == 'Título atualizado'


@pytest.mark.django_db
def test_organizer_cannot_transfer_event_through_normal_update():
    organizador = criar_usuario('organizer', 'responsavel')
    outro = criar_usuario('organizer', 'novo')
    evento = criar_evento(organizador)

    cliente = APIClient()
    cliente.force_authenticate(user=organizador)

    resposta = cliente.patch(
        f'/api/v1/eventos/{evento.pk}/',
        {'organizer': str(outro.pk)},
        format='json',
    )

    assert resposta.status_code == 403

    evento.refresh_from_db()
    assert evento.organizer_id == organizador.pk


@pytest.mark.django_db
def test_organizer_cannot_update_another_organizers_event():
    organizador = criar_usuario('organizer', 'dono')
    outro = criar_usuario('organizer', 'terceiro')
    evento = criar_evento(organizador)

    cliente = APIClient()
    cliente.force_authenticate(user=outro)

    resposta = cliente.patch(
        f'/api/v1/eventos/{evento.pk}/',
        {'title': 'Alteração indevida'},
        format='json',
    )

    assert resposta.status_code == 403

    evento.refresh_from_db()
    assert evento.title == 'Evento de teste'


@pytest.mark.django_db
def test_event_capacity_cannot_be_zero():
    organizador = criar_usuario('organizer', 'capacidade')
    evento = criar_evento(organizador)

    cliente = APIClient()
    cliente.force_authenticate(user=organizador)

    resposta = cliente.patch(
        f'/api/v1/eventos/{evento.pk}/',
        {'capacity': 0},
        format='json',
    )

    assert resposta.status_code == 400

    evento.refresh_from_db()
    assert evento.capacity == 20


@pytest.mark.django_db
def test_organizer_cannot_reduce_capacity_below_active_registrations():
    organizador = criar_usuario('organizer', 'vagas')
    participante = criar_usuario('participant', 'vagas')
    evento = criar_evento(organizador)

    for indice in range(2):
        usuario = (
            participante
            if indice == 0
            else criar_usuario('participant', 'segunda-vaga')
        )
        Registration.objects.create(
            user=usuario,
            event=evento,
            status='active',
        )

    cliente = APIClient()
    cliente.force_authenticate(user=organizador)

    resposta = cliente.patch(
        f'/api/v1/eventos/{evento.pk}/',
        {'capacity': 1},
        format='json',
    )

    assert resposta.status_code == 400

    evento.refresh_from_db()
    assert evento.capacity == 20


@pytest.mark.django_db
def test_subevent_cannot_exceed_event_capacity():
    organizador = criar_usuario('organizer', 'atividade-capacidade')
    evento = criar_evento(organizador, capacity=10)

    cliente = APIClient()
    cliente.force_authenticate(user=organizador)

    resposta = cliente.post(
        '/api/v1/atividades/',
        {
            'event': str(evento.pk),
            'title': 'Atividade acima da capacidade',
            'description': 'Teste',
            'location': evento.location,
            'starts_at': (
                evento.starts_at + timedelta(hours=1)
            ).isoformat(),
            'ends_at': (
                evento.starts_at + timedelta(hours=2)
            ).isoformat(),
            'capacity': 11,
        },
        format='json',
    )

    assert resposta.status_code == 400
    assert not Subevent.objects.filter(
        title='Atividade acima da capacidade'
    ).exists()


@pytest.mark.django_db
def test_subevent_cannot_be_created_outside_event_period():
    organizador = criar_usuario('organizer', 'atividade-periodo')
    evento = criar_evento(organizador)

    cliente = APIClient()
    cliente.force_authenticate(user=organizador)

    resposta = cliente.post(
        '/api/v1/atividades/',
        {
            'event': str(evento.pk),
            'title': 'Atividade fora do período',
            'description': 'Teste',
            'location': evento.location,
            'starts_at': (
                evento.ends_at + timedelta(hours=1)
            ).isoformat(),
            'ends_at': (
                evento.ends_at + timedelta(hours=2)
            ).isoformat(),
            'capacity': 5,
        },
        format='json',
    )

    assert resposta.status_code == 400


@pytest.mark.django_db
def test_event_cancellation_cancels_registrations_and_preserves_history():
    organizador = criar_usuario('organizer', 'cancelamento')
    participante = criar_usuario('participant', 'cancelamento')
    evento = criar_evento(organizador)
    atividade = criar_atividade(evento)

    inscricao = Registration.objects.create(
        user=participante,
        event=evento,
        status='active',
    )

    inscricao_atividade = SubeventRegistration.objects.create(
        registration=inscricao,
        subevent=atividade,
        status='active',
    )

    cliente = APIClient()
    cliente.force_authenticate(user=organizador)

    resposta = cliente.post(
        f'/api/v1/eventos/{evento.pk}/cancelar/'
    )

    assert resposta.status_code == 200

    evento.refresh_from_db()
    atividade.refresh_from_db()
    inscricao.refresh_from_db()
    inscricao_atividade.refresh_from_db()

    assert evento.cancelled_at is not None
    assert atividade.cancelled_at is not None
    assert inscricao.status == 'cancelled'
    assert inscricao_atividade.status == 'cancelled'

    historicos = RegistrationHistory.objects.filter(
        registration=inscricao,
        action='cancelled',
        reason='event_cancelled',
    )

    assert historicos.count() == 2


@pytest.mark.django_db
def test_event_cannot_be_cancelled_twice():
    organizador = criar_usuario('organizer', 'cancelamento-duplo')
    evento = criar_evento(organizador)

    cliente = APIClient()
    cliente.force_authenticate(user=organizador)

    primeira = cliente.post(
        f'/api/v1/eventos/{evento.pk}/cancelar/'
    )
    segunda = cliente.post(
        f'/api/v1/eventos/{evento.pk}/cancelar/'
    )

    assert primeira.status_code == 200
    assert segunda.status_code == 400


@pytest.mark.django_db
def test_organizer_cannot_cancel_another_organizers_event():
    organizador = criar_usuario('organizer', 'cancelar-dono')
    outro = criar_usuario('organizer', 'cancelar-outro')
    evento = criar_evento(organizador)

    cliente = APIClient()
    cliente.force_authenticate(user=outro)

    resposta = cliente.post(
        f'/api/v1/eventos/{evento.pk}/cancelar/'
    )

    assert resposta.status_code == 403

    evento.refresh_from_db()
    assert evento.cancelled_at is None


@pytest.mark.django_db
def test_subevent_cancellation_cancels_its_registrations():
    organizador = criar_usuario('organizer', 'cancelar-atividade')
    participante = criar_usuario('participant', 'cancelar-atividade')
    evento = criar_evento(organizador)
    atividade = criar_atividade(evento)

    inscricao = Registration.objects.create(
        user=participante,
        event=evento,
        status='active',
    )

    participacao = SubeventRegistration.objects.create(
        registration=inscricao,
        subevent=atividade,
        status='active',
    )

    cliente = APIClient()
    cliente.force_authenticate(user=organizador)

    resposta = cliente.post(
        f'/api/v1/atividades/{atividade.pk}/cancelar/'
    )

    assert resposta.status_code == 200

    atividade.refresh_from_db()
    participacao.refresh_from_db()

    assert atividade.cancelled_at is not None
    assert participacao.status == 'cancelled'

    assert RegistrationHistory.objects.filter(
        registration=inscricao,
        subevent_registration=participacao,
        reason='subevent_cancelled',
    ).exists()


@pytest.mark.django_db
def test_session_cannot_be_created_outside_event_period():
    organizador = criar_usuario('organizer', 'sessao-periodo')
    evento = criar_evento(organizador)

    cliente = APIClient()
    cliente.force_authenticate(user=organizador)

    resposta = cliente.post(
        '/api/v1/sessoes-eventos/',
        {
            'event': str(evento.pk),
            'title': 'Sessão fora do período',
            'starts_at': (
                evento.ends_at + timedelta(hours=1)
            ).isoformat(),
            'ends_at': (
                evento.ends_at + timedelta(hours=2)
            ).isoformat(),
        },
        format='json',
    )

    assert resposta.status_code == 400


@pytest.mark.django_db
def test_event_sessions_cannot_overlap():
    organizador = criar_usuario('organizer', 'sessao-conflito')
    evento = criar_evento(organizador)

    inicio = evento.starts_at + timedelta(hours=1)

    EventSession.objects.create(
        event=evento,
        title='Primeira sessão',
        starts_at=inicio,
        ends_at=inicio + timedelta(hours=1),
    )

    cliente = APIClient()
    cliente.force_authenticate(user=organizador)

    resposta = cliente.post(
        '/api/v1/sessoes-eventos/',
        {
            'event': str(evento.pk),
            'title': 'Sessão sobreposta',
            'starts_at': (
                inicio + timedelta(minutes=30)
            ).isoformat(),
            'ends_at': (
                inicio + timedelta(hours=2)
            ).isoformat(),
        },
        format='json',
    )

    assert resposta.status_code == 400
    assert not EventSession.objects.filter(
        title='Sessão sobreposta'
    ).exists()


@pytest.mark.django_db
def test_organizer_cannot_create_session_for_another_organizers_event():
    organizador = criar_usuario('organizer', 'sessao-dono')
    outro = criar_usuario('organizer', 'sessao-outro')
    evento = criar_evento(organizador)

    cliente = APIClient()
    cliente.force_authenticate(user=outro)

    inicio = evento.starts_at + timedelta(hours=1)

    resposta = cliente.post(
        '/api/v1/sessoes-eventos/',
        {
            'event': str(evento.pk),
            'title': 'Sessão não autorizada',
            'starts_at': inicio.isoformat(),
            'ends_at': (
                inicio + timedelta(hours=1)
            ).isoformat(),
        },
        format='json',
    )

    assert resposta.status_code == 403
