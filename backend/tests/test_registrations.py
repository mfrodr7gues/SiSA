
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


@pytest.fixture
def setup_event(db):
    now = timezone.now()

    organizer = User.objects.create_user(
        email='organizer@example.com',
        password='Strong12345!',
        full_name='Organizador',
        role='organizer',
        siape='123456',
    )

    participant = User.objects.create_user(
        email='participant@example.com',
        password='Strong12345!',
        full_name='Participante',
    )

    event = Event.objects.create(
        title='Semana Acadêmica',
        description='Evento de testes',
        event_type='Seminário',
        location='Campus Cedro',
        starts_at=now + timedelta(days=5),
        ends_at=now + timedelta(days=6),
        registration_opens_at=now - timedelta(days=1),
        registration_closes_at=now + timedelta(days=4),
        capacity=2,
        cover='events/test.png',
        organizer=organizer,
        created_by=organizer,
    )

    return organizer, participant, event


def criar_atividade(event, identificador='A', inicio=None, fim=None, capacidade=2):
    inicio = inicio or event.starts_at + timedelta(hours=1)
    fim = fim or event.starts_at + timedelta(hours=2)

    return Subevent.objects.create(
        event=event,
        title=f'Oficina {identificador}',
        description='Atividade de teste',
        location='Laboratório',
        starts_at=inicio,
        ends_at=fim,
        capacity=capacidade,
    )


def inscrever(client, event):
    return client.post(
        '/api/v1/inscricoes/realizar-inscricao/',
        {'event': str(event.pk)},
        format='json',
    )


def inscrever_atividade(client, registration, subevent):
    return client.post(
        f'/api/v1/inscricoes/{registration.pk}/atividades/',
        {'subevent': str(subevent.pk)},
        format='json',
    )


@pytest.mark.django_db
def test_enroll_cancel_reactivate_preserves_history(setup_event):
    organizer, user, event = setup_event

    client = APIClient()
    client.force_authenticate(user=user)

    response = inscrever(client, event)
    assert response.status_code == 201, response.data

    reg = Registration.objects.get(user=user, event=event)

    assert client.post(
        f'/api/v1/inscricoes/{reg.pk}/cancelar/'
    ).status_code == 200

    assert client.post(
        f'/api/v1/inscricoes/{reg.pk}/reativar/'
    ).status_code == 200

    reg.refresh_from_db()

    assert reg.status == 'active'
    assert RegistrationHistory.objects.filter(
        registration=reg
    ).count() == 3


@pytest.mark.django_db
def test_organizer_cannot_enroll_in_own_event(setup_event):
    organizer, user, event = setup_event

    client = APIClient()
    client.force_authenticate(user=organizer)

    response = inscrever(client, event)

    assert response.status_code == 403


@pytest.mark.django_db
def test_conflicting_subevents_are_blocked(setup_event):
    organizer, user, event = setup_event

    sub1 = criar_atividade(
        event,
        'A',
        event.starts_at + timedelta(hours=1),
        event.starts_at + timedelta(hours=3),
    )

    sub2 = criar_atividade(
        event,
        'B',
        event.starts_at + timedelta(hours=2),
        event.starts_at + timedelta(hours=4),
    )

    client = APIClient()
    client.force_authenticate(user=user)

    assert inscrever(client, event).status_code == 201

    reg = Registration.objects.get(user=user, event=event)

    assert inscrever_atividade(
        client, reg, sub1
    ).status_code == 201

    response = inscrever_atividade(client, reg, sub2)

    assert response.status_code == 400


@pytest.mark.django_db
def test_cancel_event_cascades(setup_event):
    organizer, user, event = setup_event

    client = APIClient()
    client.force_authenticate(user=user)

    assert inscrever(client, event).status_code == 201

    client.force_authenticate(user=organizer)

    response = client.post(
        f'/api/v1/eventos/{event.pk}/cancelar/'
    )

    assert response.status_code == 200

    assert Registration.objects.get(
        user=user,
        event=event,
    ).status == 'cancelled'

    assert RegistrationHistory.objects.filter(
        registration__event=event,
        reason='event_cancelled',
    ).exists()


@pytest.mark.django_db
def test_admin_can_enroll_even_when_responsible_for_event(setup_event):
    organizer, participant, event = setup_event

    admin = User.objects.create_superuser(
        email='admin-enroll@example.com',
        password='Strong12345!',
        full_name='Admin',
    )

    event.organizer = admin
    event.save(update_fields=['organizer'])

    client = APIClient()
    client.force_authenticate(user=admin)

    response = inscrever(client, event)

    assert response.status_code == 201, response.data

    assert Registration.objects.filter(
        event=event,
        user=admin,
        status='active',
    ).exists()


@pytest.mark.django_db
def test_admin_registration_list_shows_all_events(setup_event):
    organizer, participant, event = setup_event

    admin = User.objects.create_superuser(
        email='admin-scope@example.com',
        password='Strong12345!',
        full_name='Administrador',
    )

    other_event = Event.objects.create(
        title='Evento de outro organizador',
        description='Teste',
        event_type='Palestra',
        location='Campus Cedro',
        starts_at=event.starts_at,
        ends_at=event.ends_at,
        registration_opens_at=event.registration_opens_at,
        registration_closes_at=event.registration_closes_at,
        capacity=5,
        cover='events/test.png',
        organizer=organizer,
        created_by=organizer,
    )

    propria_inscricao = Registration.objects.create(
        event=event,
        user=admin,
    )

    inscricao_alheia = Registration.objects.create(
        event=other_event,
        user=participant,
    )

    client = APIClient()
    client.force_authenticate(user=admin)

    response = client.get('/api/v1/inscricoes/')

    assert response.status_code == 200

    ids = {
        item['id']
        for item in response.data['results']
    }

    assert str(propria_inscricao.pk) in ids
    assert str(inscricao_alheia.pk) in ids


@pytest.mark.django_db
def test_event_capacity_is_respected(setup_event):
    organizer, user, event = setup_event

    event.capacity = 1
    event.save(update_fields=['capacity'])

    second_user = User.objects.create_user(
        email='second@example.com',
        password='Strong12345!',
        full_name='Segundo Participante',
    )

    client = APIClient()
    client.force_authenticate(user=user)

    assert inscrever(client, event).status_code == 201

    client.force_authenticate(user=second_user)

    response = inscrever(client, event)

    assert response.status_code == 400
    assert Registration.objects.filter(
        event=event,
        status='active',
    ).count() == 1


@pytest.mark.django_db
def test_enrollment_is_blocked_after_registration_period(setup_event):
    organizer, user, event = setup_event

    event.registration_closes_at = timezone.now() - timedelta(minutes=1)
    event.save(update_fields=['registration_closes_at'])

    client = APIClient()
    client.force_authenticate(user=user)

    response = inscrever(client, event)

    assert response.status_code == 400


@pytest.mark.django_db
def test_enrollment_is_blocked_for_cancelled_event(setup_event):
    organizer, user, event = setup_event

    event.cancelled_at = timezone.now()
    event.save(update_fields=['cancelled_at'])

    client = APIClient()
    client.force_authenticate(user=user)

    response = inscrever(client, event)

    assert response.status_code == 400


@pytest.mark.django_db
def test_enrollment_is_blocked_for_inactive_organizer(setup_event):
    organizer, user, event = setup_event

    organizer.is_active = False
    organizer.save(update_fields=['is_active'])

    client = APIClient()
    client.force_authenticate(user=user)

    response = inscrever(client, event)

    assert response.status_code == 400


@pytest.mark.django_db
def test_subevent_enrollment_requires_active_main_registration(setup_event):
    organizer, user, event = setup_event

    subevent = criar_atividade(event)

    client = APIClient()
    client.force_authenticate(user=user)

    response = client.post(
        f'/api/v1/inscricoes/00000000-0000-0000-0000-000000000000/atividades/',
        {'subevent': str(subevent.pk)},
        format='json',
    )

    assert response.status_code == 404


@pytest.mark.django_db
def test_subevent_capacity_is_respected(setup_event):
    organizer, user, event = setup_event

    subevent = criar_atividade(event, capacidade=1)

    second_user = User.objects.create_user(
        email='second-activity@example.com',
        password='Strong12345!',
        full_name='Segundo Participante',
    )

    client = APIClient()
    client.force_authenticate(user=user)

    assert inscrever(client, event).status_code == 201

    registration = Registration.objects.get(
        user=user,
        event=event,
    )

    assert inscrever_atividade(
        client, registration, subevent
    ).status_code == 201

    client.force_authenticate(user=second_user)

    assert inscrever(client, event).status_code == 201

    second_registration = Registration.objects.get(
        user=second_user,
        event=event,
    )

    response = inscrever_atividade(
        client, second_registration, subevent
    )

    assert response.status_code == 400


@pytest.mark.django_db
def test_cancelled_subevent_rejects_enrollment(setup_event):
    organizer, user, event = setup_event

    subevent = criar_atividade(event)
    subevent.cancelled_at = timezone.now()
    subevent.save(update_fields=['cancelled_at'])

    client = APIClient()
    client.force_authenticate(user=user)

    assert inscrever(client, event).status_code == 201

    registration = Registration.objects.get(
        user=user,
        event=event,
    )

    response = inscrever_atividade(
        client, registration, subevent
    )

    assert response.status_code == 400


@pytest.mark.django_db
def test_subevent_from_another_event_is_rejected(setup_event):
    organizer, user, event = setup_event

    other_event = Event.objects.create(
        title='Outro evento',
        description='Teste',
        event_type='Palestra',
        location='Campus Cedro',
        starts_at=event.starts_at,
        ends_at=event.ends_at,
        registration_opens_at=event.registration_opens_at,
        registration_closes_at=event.registration_closes_at,
        capacity=5,
        cover='events/test.png',
        organizer=organizer,
        created_by=organizer,
    )

    subevent = criar_atividade(other_event)

    client = APIClient()
    client.force_authenticate(user=user)

    assert inscrever(client, event).status_code == 201

    registration = Registration.objects.get(
        user=user,
        event=event,
    )

    response = inscrever_atividade(
        client, registration, subevent
    )

    assert response.status_code == 400


@pytest.mark.django_db
def test_reactivation_is_blocked_when_event_is_full(setup_event):
    organizer, user, event = setup_event

    event.capacity = 1
    event.save(update_fields=['capacity'])

    second_user = User.objects.create_user(
        email='second-reactivation@example.com',
        password='Strong12345!',
        full_name='Segundo Participante',
    )

    client = APIClient()
    client.force_authenticate(user=user)

    assert inscrever(client, event).status_code == 201

    registration = Registration.objects.get(
        user=user,
        event=event,
    )

    assert client.post(
        f'/api/v1/inscricoes/{registration.pk}/cancelar/'
    ).status_code == 200

    client.force_authenticate(user=second_user)

    assert inscrever(client, event).status_code == 201

    client.force_authenticate(user=user)

    response = client.post(
        f'/api/v1/inscricoes/{registration.pk}/reativar/'
    )

    assert response.status_code == 400


@pytest.mark.django_db
def test_subevent_reactivation_is_blocked_when_full(setup_event):
    organizer, user, event = setup_event

    subevent = criar_atividade(event, capacidade=1)

    second_user = User.objects.create_user(
        email='second-subevent@example.com',
        password='Strong12345!',
        full_name='Segundo Participante',
    )

    client = APIClient()
    client.force_authenticate(user=user)

    assert inscrever(client, event).status_code == 201

    registration = Registration.objects.get(
        user=user,
        event=event,
    )

    assert inscrever_atividade(
        client, registration, subevent
    ).status_code == 201

    child = SubeventRegistration.objects.get(
        registration=registration,
        subevent=subevent,
    )

    assert client.post(
        f'/api/v1/inscricoes-atividades/{child.pk}/cancelar/'
    ).status_code == 200

    client.force_authenticate(user=second_user)

    assert inscrever(client, event).status_code == 201

    second_registration = Registration.objects.get(
        user=second_user,
        event=event,
    )

    assert inscrever_atividade(
        client, second_registration, subevent
    ).status_code == 201

    client.force_authenticate(user=user)

    response = inscrever_atividade(
        client, registration, subevent
    )

    assert response.status_code == 400


@pytest.mark.django_db
def test_voluntary_subevent_cancellation_preserves_history(setup_event):
    organizer, user, event = setup_event

    subevent = criar_atividade(event)

    client = APIClient()
    client.force_authenticate(user=user)

    assert inscrever(client, event).status_code == 201

    registration = Registration.objects.get(
        user=user,
        event=event,
    )

    assert inscrever_atividade(
        client, registration, subevent
    ).status_code == 201

    child = SubeventRegistration.objects.get(
        registration=registration,
        subevent=subevent,
    )

    response = client.post(
        f'/api/v1/inscricoes-atividades/{child.pk}/cancelar/'
    )

    assert response.status_code == 200

    child.refresh_from_db()

    assert child.status == 'cancelled'

    history = RegistrationHistory.objects.filter(
        registration=registration,
        subevent_registration=child,
    )

    assert history.count() == 2
    assert history.order_by('-created_at').first().reason == 'voluntary'


@pytest.mark.django_db
def test_subevent_cancellation_is_blocked_after_activity_starts(setup_event):
    organizer, user, event = setup_event

    subevent = criar_atividade(
        event,
        inicio=timezone.now() - timedelta(minutes=5),
        fim=timezone.now() + timedelta(hours=1),
    )

    client = APIClient()
    client.force_authenticate(user=user)

    assert inscrever(client, event).status_code == 201

    registration = Registration.objects.get(
        user=user,
        event=event,
    )

    child = SubeventRegistration.objects.create(
        registration=registration,
        subevent=subevent,
    )

    response = client.post(
        f'/api/v1/inscricoes-atividades/{child.pk}/cancelar/'
    )

    assert response.status_code == 400


@pytest.mark.django_db
def test_participant_cannot_access_another_registration_history(setup_event):
    organizer, user, event = setup_event

    other_user = User.objects.create_user(
        email='other-history@example.com',
        password='Strong12345!',
        full_name='Outro Participante',
    )

    registration = Registration.objects.create(
        event=event,
        user=other_user,
    )

    client = APIClient()
    client.force_authenticate(user=user)

    response = client.get(
        f'/api/v1/inscricoes/{registration.pk}/historico/'
    )

    assert response.status_code == 404


@pytest.mark.django_db
def test_event_owner_can_access_registration_history(setup_event):
    organizer, user, event = setup_event

    registration = Registration.objects.create(
        event=event,
        user=user,
    )

    client = APIClient()
    client.force_authenticate(user=organizer)

    response = client.get(
        f'/api/v1/inscricoes/{registration.pk}/historico/'
    )

    assert response.status_code == 200


@pytest.mark.django_db
def test_participant_cannot_list_another_users_registrations(setup_event):
    organizer, user, event = setup_event

    other_user = User.objects.create_user(
        email='other-list@example.com',
        password='Strong12345!',
        full_name='Outro Participante',
    )

    Registration.objects.create(
        event=event,
        user=other_user,
    )

    client = APIClient()
    client.force_authenticate(user=user)

    response = client.get('/api/v1/inscricoes/')

    assert response.status_code == 200
    assert response.data['count'] == 0


@pytest.mark.django_db
def test_mine_endpoint_only_returns_authenticated_users_registrations(setup_event):
    organizer, user, event = setup_event

    other_user = User.objects.create_user(
        email='other-mine@example.com',
        password='Strong12345!',
        full_name='Outro Participante',
    )

    own_registration = Registration.objects.create(
        event=event,
        user=user,
    )

    Registration.objects.create(
        event=event,
        user=other_user,
    )

    client = APIClient()
    client.force_authenticate(user=user)

    response = client.get('/api/v1/inscricoes/minhas/')

    assert response.status_code == 200

    ids = {
        item['id']
        for item in response.data['results']
    }

    assert str(own_registration.pk) in ids
    assert len(ids) == 1




@pytest.mark.django_db
def test_registration_list_filters_by_event(setup_event):
    organizer, participant, event = setup_event

    other_event = Event.objects.create(
        title='Segundo Evento',
        description='Outro evento de teste',
        event_type='Palestra',
        location='Campus Cedro',
        starts_at=event.starts_at,
        ends_at=event.ends_at,
        registration_opens_at=event.registration_opens_at,
        registration_closes_at=event.registration_closes_at,
        capacity=5,
        cover='events/second.png',
        organizer=organizer,
        created_by=organizer,
    )

    own_registration = Registration.objects.create(
        event=event,
        user=participant,
    )

    other_registration = Registration.objects.create(
        event=other_event,
        user=participant,
    )

    client = APIClient()
    client.force_authenticate(user=organizer)

    response = client.get(
        f'/api/v1/inscricoes/?event={event.pk}'
    )

    assert response.status_code == 200, response.data

    results = response.data.get('results', response.data)
    returned_ids = {item['id'] for item in results}

    assert str(own_registration.pk) in returned_ids
    assert str(other_registration.pk) not in returned_ids


@pytest.mark.django_db
def test_subevent_registration_list_filters_by_event(setup_event):
    organizer, participant, event = setup_event

    other_event = Event.objects.create(
        title='Segundo Evento de Atividades',
        description='Outro evento de teste',
        event_type='Oficina',
        location='Campus Cedro',
        starts_at=event.starts_at,
        ends_at=event.ends_at,
        registration_opens_at=event.registration_opens_at,
        registration_closes_at=event.registration_closes_at,
        capacity=5,
        cover='events/second-activity.png',
        organizer=organizer,
        created_by=organizer,
    )

    own_subevent = criar_atividade(event, 'A')
    other_subevent = criar_atividade(other_event, 'B')

    own_registration = Registration.objects.create(
        event=event,
        user=participant,
    )

    other_registration = Registration.objects.create(
        event=other_event,
        user=participant,
    )

    own_subevent_registration = SubeventRegistration.objects.create(
        registration=own_registration,
        subevent=own_subevent,
    )

    other_subevent_registration = SubeventRegistration.objects.create(
        registration=other_registration,
        subevent=other_subevent,
    )

    client = APIClient()
    client.force_authenticate(user=organizer)

    response = client.get(
        f'/api/v1/inscricoes-atividades/?event={event.pk}'
    )

    assert response.status_code == 200, response.data

    results = response.data.get('results', response.data)
    returned_ids = {item['id'] for item in results}

    assert str(own_subevent_registration.pk) in returned_ids
    assert str(other_subevent_registration.pk) not in returned_ids
