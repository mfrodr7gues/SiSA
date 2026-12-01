"""Testes de regressão dos endpoints adicionados após revisão das telas."""

import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import User


@pytest.mark.django_db
def test_change_password_requires_current_password():
    user = User.objects.create_user(
        email="student@example.com",
        password="OldPassword!123",
        full_name="Participante Teste",
    )
    client = APIClient()
    client.force_authenticate(user=user)

    response = client.post(
        "/api/v1/usuarios/alterar-senha/",
        {"current_password": "incorrect", "new_password": "NewPassword!123"},
        format="json",
    )
    assert response.status_code == 400

    response = client.post(
        "/api/v1/usuarios/alterar-senha/",
        {"current_password": "OldPassword!123", "new_password": "NewPassword!123"},
        format="json",
    )
    assert response.status_code == 200
    user.refresh_from_db()
    assert user.check_password("NewPassword!123")


@pytest.mark.django_db
def test_change_email_requires_confirmation_at_new_address(monkeypatch):
    import re

    user = User.objects.create_user(
        email="before@example.com",
        password="ExamplePassword!123",
        full_name="Participante Teste",
    )
    mensagens = []
    monkeypatch.setattr('apps.accounts.views.send_mail', lambda subject, message, from_email, recipient_list, fail_silently: mensagens.append(message))
    client = APIClient()
    client.force_authenticate(user=user)

    response = client.post(
        "/api/v1/usuarios/alterar-email/",
        {"current_password": "ExamplePassword!123", "new_email": "after@example.com"},
        format="json",
    )
    assert response.status_code == 202
    user.refresh_from_db()
    assert user.email == "before@example.com"

    codigo = re.search(r'\b(\d{4})\b', mensagens[0]).group(1)
    response = client.post('/api/v1/usuarios/confirmar-email/', {'code': codigo}, format='json')
    assert response.status_code == 200, response.data
    user.refresh_from_db()
    assert user.email == "after@example.com"
    assert user.username == "after@example.com"


@pytest.mark.django_db
def test_recovery_verification_rejects_unknown_code():
    client = APIClient()
    response = client.post(
        "/api/v1/contas/verificar-codigo/",
        {"email": "unknown@example.com", "code": "123456"},
        format="json",
    )
    assert response.status_code == 400


@pytest.mark.django_db
def test_participant_cannot_download_attendance_sheet():
    from datetime import timedelta
    from django.utils import timezone
    from apps.events.models import Event

    organizer = User.objects.create_user(
        email="organizer-sheet@example.com",
        password="ExamplePassword!123",
        full_name="Organizador Teste",
        role="organizer",
        siape="SIAPE-SHEET",
    )
    user = User.objects.create_user(
        email="student@example.com",
        password="ExamplePassword!123",
        full_name="Participante Teste",
    )
    now = timezone.now()
    event = Event.objects.create(
        title='Evento da lista', description='Teste', event_type='Oficina', location='Campus Cedro',
        starts_at=now + timedelta(days=2), ends_at=now + timedelta(days=3),
        registration_opens_at=now - timedelta(days=1), registration_closes_at=now + timedelta(days=1),
        capacity=10, cover='events/test.png', organizer=organizer, created_by=organizer,
    )
    client = APIClient()
    client.force_authenticate(user=user)
    response = client.get(f"/api/v1/listas-frequencia/{event.pk}/")
    assert response.status_code == 403

@pytest.mark.django_db
def test_admin_can_record_attendance_for_event():
    from datetime import timedelta
    from django.utils import timezone
    from rest_framework.test import APIClient
    from apps.accounts.models import User
    from apps.events.models import Event
    from apps.registrations.models import Registration
    from apps.attendance.models import EventAttendance

    now = timezone.now()
    admin = User.objects.create_superuser(email='admin-attendance@example.com', password='Strong12345!', full_name='Admin')
    participant = User.objects.create_user(email='participant-attendance@example.com', password='Strong12345!', full_name='Participante')
    event = Event.objects.create(
        title='Evento para frequência', description='Teste', event_type='Oficina', location='Campus Cedro',
        starts_at=now + timedelta(hours=1), ends_at=now + timedelta(days=1),
        registration_opens_at=now - timedelta(days=1), registration_closes_at=now + timedelta(minutes=30),
        capacity=10, cover='events/test.png', organizer=admin, created_by=admin,
    )
    registration = Registration.objects.create(event=event, user=participant)
    client = APIClient()
    client.force_authenticate(user=admin)
    resposta_sem_confirmacao = client.post('/api/v1/frequencias-eventos/', {'registration': str(registration.pk), 'present': True}, format='json')
    assert resposta_sem_confirmacao.status_code == 400
    response = client.post('/api/v1/frequencias-eventos/', {'registration': str(registration.pk), 'present': True, 'confirmar': True}, format='json')
    assert response.status_code in (200, 201), response.data
    assert EventAttendance.objects.filter(registration=registration, present=True, recorded_by=admin).exists()

@pytest.mark.django_db
def test_attendance_record_cannot_be_edited_or_deleted():
    from datetime import timedelta
    from django.utils import timezone
    from apps.events.models import Event
    from apps.registrations.models import Registration
    from apps.attendance.models import EventAttendance

    now = timezone.now()
    organizer = User.objects.create_user(email='organizer-lock@example.com', password='Strong12345!', full_name='Organizador', role='organizer', siape='SIAPE-LOCK')
    participant = User.objects.create_user(email='participant-lock@example.com', password='Strong12345!', full_name='Participante')
    event = Event.objects.create(
        title='Evento com frequência definitiva', description='Teste', event_type='Oficina', location='Campus Cedro',
        starts_at=now + timedelta(hours=1), ends_at=now + timedelta(days=1),
        registration_opens_at=now - timedelta(days=1), registration_closes_at=now + timedelta(minutes=30),
        capacity=10, cover='events/test.png', organizer=organizer, created_by=organizer,
    )
    registration = Registration.objects.create(event=event, user=participant)
    attendance = EventAttendance.objects.create(registration=registration, present=True, recorded_by=organizer)
    client = APIClient()
    client.force_authenticate(user=organizer)

    response = client.patch(f'/api/v1/frequencias-eventos/{attendance.pk}/', {'present': False}, format='json')
    assert response.status_code == 405
    response = client.delete(f'/api/v1/frequencias-eventos/{attendance.pk}/')
    assert response.status_code == 405

@pytest.mark.django_db
def test_admin_reports_return_pdf():
    admin = User.objects.create_superuser(
        email='admin-reports@example.com',
        password='Strong12345!',
        full_name='Administradora',
    )
    client = APIClient()
    client.force_authenticate(user=admin)

    response = client.get('/api/v1/administracao/relatorios/participantes/')
    assert response.status_code == 200
    assert response['Content-Type'] == 'application/pdf'

    response = client.get('/api/v1/administracao/relatorios/eventos/')
    assert response.status_code == 200
    assert response['Content-Type'] == 'application/pdf'

@pytest.mark.django_db
def test_admin_cannot_record_attendance_for_event_of_another_responsible():
    from datetime import timedelta
    from django.utils import timezone
    from apps.events.models import Event
    from apps.registrations.models import Registration

    now = timezone.now()
    admin = User.objects.create_superuser(email='admin-other-event@example.com', password='Strong12345!', full_name='Admin')
    organizer = User.objects.create_user(email='organizer-other-event@example.com', password='Strong12345!', full_name='Organizador', role='organizer', siape='SIAPE-OTHER')
    participant = User.objects.create_user(email='participant-other-event@example.com', password='Strong12345!', full_name='Participante')
    event = Event.objects.create(
        title='Evento de outro responsável', description='Teste', event_type='Oficina', location='Campus Cedro',
        starts_at=now + timedelta(hours=1), ends_at=now + timedelta(days=1),
        registration_opens_at=now - timedelta(days=1), registration_closes_at=now + timedelta(minutes=30),
        capacity=10, cover='events/test.png', organizer=organizer, created_by=organizer,
    )
    registration = Registration.objects.create(event=event, user=participant)
    client = APIClient()
    client.force_authenticate(user=admin)

    response = client.post('/api/v1/frequencias-eventos/', {'registration': str(registration.pk), 'present': True, 'confirmar': True}, format='json')
    assert response.status_code == 403

@pytest.mark.django_db
def test_password_recovery_uses_four_digit_code_and_resend_cooldown(monkeypatch):
    from django.contrib.auth.hashers import check_password
    from apps.accounts.models import RecoveryCode

    user = User.objects.create_user(
        email='recovery@example.com',
        password='ExamplePassword!123',
        full_name='Participante Recuperação',
    )
    mensagens = []
    monkeypatch.setattr('apps.accounts.views.secrets.randbelow', lambda limite: 7)
    monkeypatch.setattr('apps.accounts.views.send_mail', lambda subject, message, from_email, recipient_list, fail_silently: mensagens.append(message))
    client = APIClient()

    resposta = client.post('/api/v1/contas/recuperacao-senha/', {'email': user.email}, format='json')
    assert resposta.status_code == 200
    codigo = RecoveryCode.objects.get(user=user, used_at__isnull=True)
    assert check_password('0007', codigo.code_hash)
    assert (codigo.expires_at - codigo.created_at).total_seconds() >= 14 * 60

    resposta_reenvio = client.post('/api/v1/contas/recuperacao-senha/', {'email': user.email}, format='json')
    assert resposta_reenvio.status_code == 200
    assert RecoveryCode.objects.filter(user=user, used_at__isnull=True).count() == 1
    assert len(mensagens) == 1

@pytest.mark.django_db
def test_responsible_organizer_can_export_activity_attendance_pdf():
    from datetime import timedelta
    from django.utils import timezone
    from apps.events.models import Event, Subevent
    from apps.registrations.models import Registration, SubeventRegistration

    now = timezone.now()
    organizer = User.objects.create_user(email='organizer-pdf@example.com', password='Strong12345!', full_name='Organizador', role='organizer', siape='SIAPE-PDF')
    participant = User.objects.create_user(email='participant-pdf@example.com', password='Strong12345!', full_name='Participante')
    event = Event.objects.create(
        title='Evento com atividade', description='Teste', event_type='Oficina', location='Campus Cedro',
        starts_at=now + timedelta(days=2), ends_at=now + timedelta(days=3),
        registration_opens_at=now - timedelta(days=1), registration_closes_at=now + timedelta(days=1),
        capacity=10, cover='events/test.png', organizer=organizer, created_by=organizer,
    )
    atividade = Subevent.objects.create(
        event=event, title='Atividade de teste', description='Teste', location='Laboratório',
        starts_at=now + timedelta(days=2, hours=1), ends_at=now + timedelta(days=2, hours=2), capacity=5,
    )
    inscricao = Registration.objects.create(event=event, user=participant)
    SubeventRegistration.objects.create(registration=inscricao, subevent=atividade)
    client = APIClient()
    client.force_authenticate(user=organizer)

    response = client.get(f'/api/v1/listas-frequencia/atividades/{atividade.pk}/')
    assert response.status_code == 200
    assert response['Content-Type'] == 'application/pdf'
