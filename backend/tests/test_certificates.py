
from datetime import timedelta
from unittest.mock import patch

import pytest

from django.core.files.base import ContentFile
from django.utils import timezone

from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.events.models import (
    Event,
    EventSession,
    Subevent,
    SubeventSession,
)
from apps.registrations.models import (
    Registration,
    SubeventRegistration,
)
from apps.attendance.models import (
    EventAttendance,
    SubeventAttendance,
)
from apps.certificates.models import (
    Certificate,
    private_certificate_storage,
)
from apps.certificates.services import issue_pending, workload


@pytest.fixture
def certificate_setup(tmp_path):
    private_certificate_storage.location = str(tmp_path)

    now = timezone.now()

    organizer = User.objects.create_user(
        email='organizador_cert@example.com',
        password='Strong12345!',
        full_name='Organizador',
        role='organizer',
        siape='80001',
    )

    participant = User.objects.create_user(
        email='participante_cert@example.com',
        password='Strong12345!',
        full_name='Participante',
    )

    other_participant = User.objects.create_user(
        email='outro_cert@example.com',
        password='Strong12345!',
        full_name='Outro Participante',
    )

    event = Event.objects.create(
        title='Evento de Teste',
        description='Evento para testes de certificados',
        event_type='Seminário',
        location='Campus',
        starts_at=now - timedelta(hours=4),
        ends_at=now - timedelta(hours=1),
        registration_opens_at=now - timedelta(days=5),
        registration_closes_at=now - timedelta(days=1),
        capacity=10,
        cover='events/example.png',
        organizer=organizer,
        created_by=organizer,
    )

    EventSession.objects.create(
        event=event,
        starts_at=now - timedelta(hours=3),
        ends_at=now - timedelta(hours=2),
    )

    registration = Registration.objects.create(
        user=participant,
        event=event,
    )

    other_registration = Registration.objects.create(
        user=other_participant,
        event=event,
    )

    attendance = EventAttendance.objects.create(
        registration=registration,
        present=True,
        recorded_by=organizer,
    )

    other_attendance = EventAttendance.objects.create(
        registration=other_registration,
        present=False,
        recorded_by=organizer,
    )

    return {
        'now': now,
        'organizer': organizer,
        'participant': participant,
        'other_participant': other_participant,
        'event': event,
        'registration': registration,
        'other_registration': other_registration,
        'attendance': attendance,
        'other_attendance': other_attendance,
    }


def create_finished_subevent(event, title='Atividade de Teste'):
    now = timezone.now()

    subevent = Subevent.objects.create(
        event=event,
        title=title,
        description='Atividade para testes',
        location='Campus',
        starts_at=now - timedelta(hours=3),
        ends_at=now - timedelta(hours=1),
        capacity=10,
    )

    SubeventSession.objects.create(
        subevent=subevent,
        starts_at=now - timedelta(hours=2),
        ends_at=now - timedelta(hours=1, minutes=30),
    )

    return subevent


@pytest.mark.django_db
def test_certificate_issued_once_for_present_attendee(certificate_setup):
    attendance = certificate_setup['attendance']

    assert issue_pending()[0] == 1
    assert issue_pending()[0] == 0

    certificate = Certificate.objects.get(
        event_attendance=attendance
    )

    assert certificate.workload_minutes == 60
    assert certificate.pdf.name.endswith('.pdf')


@pytest.mark.django_db
def test_certificate_validation_is_public():
    client = APIClient()

    response = client.get(
        '/api/v1/certificados/validar/codigo-inexistente/'
    )

    assert response.status_code == 404
    assert response.data['valid'] is False
    assert response.data['detail'] == 'Certificado não encontrado.'


@pytest.mark.django_db
def test_workload_counts_only_time_inside_activity_without_double_counting():
    organizer = User.objects.create_user(
        email='carga@example.com',
        password='Strong12345!',
        full_name='Organizador',
        role='organizer',
        siape='80002',
    )

    now = timezone.now()

    event = Event.objects.create(
        title='Evento',
        description='Teste',
        event_type='Oficina',
        location='Campus',
        starts_at=now,
        ends_at=now + timedelta(hours=2),
        registration_opens_at=now - timedelta(days=2),
        registration_closes_at=now - timedelta(days=1),
        capacity=10,
        cover='events/example.png',
        organizer=organizer,
        created_by=organizer,
    )

    EventSession.objects.create(
        event=event,
        starts_at=now - timedelta(minutes=30),
        ends_at=now + timedelta(minutes=60),
    )

    EventSession.objects.create(
        event=event,
        starts_at=now + timedelta(minutes=30),
        ends_at=now + timedelta(minutes=120),
    )

    assert workload(event) == 120


@pytest.mark.django_db
def test_absent_attendee_does_not_receive_certificate(certificate_setup):
    attendance = certificate_setup['attendance']
    attendance.present = False
    attendance.save(update_fields=['present'])

    issued, skipped = issue_pending()

    assert issued == 0
    assert not Certificate.objects.filter(
        event_attendance=attendance
    ).exists()


@pytest.mark.django_db
def test_cancelled_event_does_not_generate_certificate(certificate_setup):
    event = certificate_setup['event']
    event.cancelled_at = timezone.now()
    event.save(update_fields=['cancelled_at'])

    issued, skipped = issue_pending()

    assert issued == 0
    assert not Certificate.objects.filter(
        event_attendance=certificate_setup['attendance']
    ).exists()


@pytest.mark.django_db
def test_cancelled_subevent_does_not_generate_certificate(certificate_setup):
    subevent = create_finished_subevent(
        certificate_setup['event']
    )

    main_attendance = certificate_setup['attendance']
    main_attendance.present = False
    main_attendance.save(update_fields=['present'])

    subevent.cancelled_at = timezone.now()
    subevent.save(update_fields=['cancelled_at'])

    subevent_registration = SubeventRegistration.objects.create(
        registration=certificate_setup['registration'],
        subevent=subevent,
    )

    attendance = SubeventAttendance.objects.create(
        subevent_registration=subevent_registration,
        present=True,
        recorded_by=certificate_setup['organizer'],
    )

    issued, skipped = issue_pending()

    assert issued == 0
    assert not Certificate.objects.filter(
        subevent_attendance=attendance
    ).exists()


@pytest.mark.django_db
def test_subevent_certificate_is_issued_once(certificate_setup):
    subevent = create_finished_subevent(
        certificate_setup['event']
    )

    subevent_registration = SubeventRegistration.objects.create(
        registration=certificate_setup['registration'],
        subevent=subevent,
    )

    attendance = SubeventAttendance.objects.create(
        subevent_registration=subevent_registration,
        present=True,
        recorded_by=certificate_setup['organizer'],
    )

    issued, skipped = issue_pending()

    assert issued == 2

    certificate = Certificate.objects.get(
        subevent_attendance=attendance
    )

    assert certificate.activity_name == subevent.title
    assert certificate.workload_minutes == 30
    assert certificate.pdf.name.endswith('.pdf')

    issued_again, skipped_again = issue_pending()

    assert issued_again == 0
    assert Certificate.objects.filter(
        subevent_attendance=attendance
    ).count() == 1


@pytest.mark.django_db
def test_pdf_generation_failure_rolls_back_certificate(certificate_setup):
    attendance = certificate_setup['attendance']

    with patch(
        'apps.certificates.services.create_pdf',
        side_effect=RuntimeError('Falha simulada na geração do PDF'),
    ):
        with pytest.raises(RuntimeError):
            issue_pending()

    assert not Certificate.objects.filter(
        event_attendance=attendance
    ).exists()


@pytest.mark.django_db
def test_participant_lists_only_own_certificates(certificate_setup):
    first = Certificate.objects.create(
        event_attendance=certificate_setup['attendance'],
        participant_name='Participante',
        activity_name='Evento',
        workload_minutes=60,
        activity_starts_at=certificate_setup['event'].starts_at,
        activity_ends_at=certificate_setup['event'].ends_at,
    )

    Certificate.objects.create(
        event_attendance=certificate_setup['other_attendance'],
        participant_name='Outro Participante',
        activity_name='Evento',
        workload_minutes=60,
        activity_starts_at=certificate_setup['event'].starts_at,
        activity_ends_at=certificate_setup['event'].ends_at,
    )

    client = APIClient()
    client.force_authenticate(
        user=certificate_setup['participant']
    )

    response = client.get('/api/v1/certificados/')

    assert response.status_code == 200

    results = response.data.get('results', response.data)

    assert len(results) == 1
    assert str(results[0]['id']) == str(first.id)


@pytest.mark.django_db
def test_participant_can_download_own_certificate(certificate_setup):
    attendance = certificate_setup['attendance']

    certificate = Certificate.objects.create(
        event_attendance=attendance,
        participant_name='Participante',
        activity_name='Evento',
        workload_minutes=60,
        activity_starts_at=certificate_setup['event'].starts_at,
        activity_ends_at=certificate_setup['event'].ends_at,
    )

    certificate.pdf.save(
        'teste.pdf',
        ContentFile(b'%PDF-1.4 teste'),
        save=True,
    )

    client = APIClient()
    client.force_authenticate(
        user=certificate_setup['participant']
    )

    response = client.get(
        f'/api/v1/certificados/{certificate.id}/baixar/'
    )

    assert response.status_code == 200
    assert response['Content-Type'] == 'application/pdf'
    assert response['Content-Disposition'].startswith('attachment;')


@pytest.mark.django_db
def test_participant_cannot_download_another_users_certificate(certificate_setup):
    certificate = Certificate.objects.create(
        event_attendance=certificate_setup['other_attendance'],
        participant_name='Outro Participante',
        activity_name='Evento',
        workload_minutes=60,
        activity_starts_at=certificate_setup['event'].starts_at,
        activity_ends_at=certificate_setup['event'].ends_at,
    )

    client = APIClient()
    client.force_authenticate(
        user=certificate_setup['participant']
    )

    response = client.get(
        f'/api/v1/certificados/{certificate.id}/baixar/'
    )

    assert response.status_code == 404


@pytest.mark.django_db
def test_certificate_validation_returns_valid_for_existing_code(certificate_setup):
    certificate = Certificate.objects.create(
        event_attendance=certificate_setup['attendance'],
        participant_name='Participante',
        activity_name='Evento',
        workload_minutes=60,
        activity_starts_at=certificate_setup['event'].starts_at,
        activity_ends_at=certificate_setup['event'].ends_at,
    )

    client = APIClient()
    client.force_authenticate(
        user=certificate_setup['participant']
    )

    response = client.get(
        f'/api/v1/certificados/validar/{certificate.code}/'
    )

    assert response.status_code == 200
    assert response.data['valid'] is True
    assert response.data['code'] == certificate.code


@pytest.mark.django_db
def test_certificate_validation_returns_404_for_unknown_code(certificate_setup):
    client = APIClient()
    client.force_authenticate(
        user=certificate_setup['participant']
    )

    response = client.get(
        '/api/v1/certificados/validar/codigo-inexistente/'
    )

    assert response.status_code == 404
    assert response.data['valid'] is False


@pytest.mark.django_db
def test_certificate_remains_after_event_logical_deletion(certificate_setup):
    attendance = certificate_setup['attendance']

    certificate = Certificate.objects.create(
        event_attendance=attendance,
        participant_name='Participante',
        activity_name='Evento',
        workload_minutes=60,
        activity_starts_at=certificate_setup['event'].starts_at,
        activity_ends_at=certificate_setup['event'].ends_at,
    )

    event = certificate_setup['event']
    event.deleted_at = timezone.now()
    event.save(update_fields=['deleted_at'])

    assert Certificate.objects.filter(pk=certificate.pk).exists()


@pytest.mark.django_db
def test_certificate_remains_after_organizer_deactivation(certificate_setup):
    certificate = Certificate.objects.create(
        event_attendance=certificate_setup['attendance'],
        participant_name='Participante',
        activity_name='Evento',
        workload_minutes=60,
        activity_starts_at=certificate_setup['event'].starts_at,
        activity_ends_at=certificate_setup['event'].ends_at,
    )

    organizer = certificate_setup['organizer']
    organizer.is_active = False
    organizer.save(update_fields=['is_active'])

    assert Certificate.objects.filter(pk=certificate.pk).exists()


@pytest.mark.django_db
def test_certificate_is_issued_after_event_logical_deletion(certificate_setup):
    event = certificate_setup['event']
    attendance = certificate_setup['attendance']

    event.deleted_at = timezone.now()
    event.save(update_fields=['deleted_at'])

    issued, skipped = issue_pending()

    assert issued == 1
    assert skipped == 0
    assert Certificate.objects.filter(
        event_attendance=attendance
    ).exists()