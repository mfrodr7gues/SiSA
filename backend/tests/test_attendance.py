
from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.events.models import Event, Subevent
from apps.registrations.models import Registration, SubeventRegistration
from apps.attendance.models import EventAttendance, SubeventAttendance


@pytest.fixture
def attendance_setup():
    now = timezone.now()

    organizer = User.objects.create_user(
        email="organizer-attendance@example.com",
        password="Strong12345!",
        full_name="Organizador Teste",
        role="organizer",
        siape="SIAPE-ATTENDANCE",
    )

    participant = User.objects.create_user(
        email="participant-attendance@example.com",
        password="Strong12345!",
        full_name="Participante Teste",
    )

    other_participant = User.objects.create_user(
        email="other-attendance@example.com",
        password="Strong12345!",
        full_name="Outro Participante",
    )

    event = Event.objects.create(
        title="Evento de Teste",
        description="Descrição do evento",
        event_type="Oficina",
        location="Campus Cedro",
        starts_at=now + timedelta(hours=1),
        ends_at=now + timedelta(days=1),
        registration_opens_at=now - timedelta(days=1),
        registration_closes_at=now + timedelta(minutes=30),
        capacity=10,
        cover="events/test.png",
        organizer=organizer,
        created_by=organizer,
    )

    subevent = Subevent.objects.create(
        event=event,
        title="Atividade de Teste",
        description="Descrição da atividade",
        location="Sala 1",
        starts_at=now + timedelta(hours=2),
        ends_at=now + timedelta(hours=3),
        capacity=10,
    )

    registration = Registration.objects.create(
        event=event,
        user=participant,
    )

    other_registration = Registration.objects.create(
        event=event,
        user=other_participant,
    )

    subevent_registration = SubeventRegistration.objects.create(
        registration=registration,
        subevent=subevent,
    )

    other_subevent_registration = SubeventRegistration.objects.create(
        registration=other_registration,
        subevent=subevent,
    )

    return {
        "organizer": organizer,
        "participant": participant,
        "other_participant": other_participant,
        "event": event,
        "subevent": subevent,
        "registration": registration,
        "other_registration": other_registration,
        "subevent_registration": subevent_registration,
        "other_subevent_registration": other_subevent_registration,
    }


@pytest.mark.django_db
def test_responsible_organizer_can_record_subevent_attendance(attendance_setup):
    data = attendance_setup
    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.post(
        "/api/v1/frequencias-atividades/",
        {
            "subevent_registration": str(data["subevent_registration"].pk),
            "present": True,
            "confirmar": True,
        },
        format="json",
    )

    assert response.status_code in (200, 201), response.data
    assert SubeventAttendance.objects.filter(
        subevent_registration=data["subevent_registration"],
        present=True,
        recorded_by=data["organizer"],
    ).exists()


@pytest.mark.django_db
def test_subevent_attendance_requires_confirmation(attendance_setup):
    data = attendance_setup
    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.post(
        "/api/v1/frequencias-atividades/",
        {
            "subevent_registration": str(data["subevent_registration"].pk),
            "present": True,
        },
        format="json",
    )

    assert response.status_code == 400
    assert not SubeventAttendance.objects.filter(
        subevent_registration=data["subevent_registration"]
    ).exists()


@pytest.mark.django_db
def test_participant_can_only_list_own_attendance(attendance_setup):
    data = attendance_setup

    EventAttendance.objects.create(
        registration=data["registration"],
        present=True,
        recorded_by=data["organizer"],
    )
    EventAttendance.objects.create(
        registration=data["other_registration"],
        present=False,
        recorded_by=data["organizer"],
    )

    client = APIClient()
    client.force_authenticate(user=data["participant"])

    response = client.get("/api/v1/frequencias-eventos/")

    assert response.status_code == 200, response.data

    results = response.data.get("results", response.data)
    returned_ids = {item["id"] for item in results}

    assert str(EventAttendance.objects.get(
        registration=data["registration"]
    ).pk) in returned_ids

    assert str(EventAttendance.objects.get(
        registration=data["other_registration"]
    ).pk) not in returned_ids


@pytest.mark.django_db
def test_organizer_can_only_list_attendance_from_own_events(attendance_setup):
    data = attendance_setup

    EventAttendance.objects.create(
        registration=data["registration"],
        present=True,
        recorded_by=data["organizer"],
    )

    other_organizer = User.objects.create_user(
        email="other-organizer-attendance@example.com",
        password="Strong12345!",
        full_name="Outro Organizador",
        role="organizer",
        siape="SIAPE-OTHER-ATTENDANCE",
    )

    now = timezone.now()
    other_event = Event.objects.create(
        title="Outro Evento",
        description="Descrição",
        event_type="Palestra",
        location="Campus Cedro",
        starts_at=now + timedelta(hours=1),
        ends_at=now + timedelta(days=1),
        registration_opens_at=now - timedelta(days=1),
        registration_closes_at=now + timedelta(minutes=30),
        capacity=10,
        cover="events/other.png",
        organizer=other_organizer,
        created_by=other_organizer,
    )

    other_registration = Registration.objects.create(
        event=other_event,
        user=data["other_participant"],
    )

    EventAttendance.objects.create(
        registration=other_registration,
        present=True,
        recorded_by=other_organizer,
    )

    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.get("/api/v1/frequencias-eventos/")

    assert response.status_code == 200, response.data

    results = response.data.get("results", response.data)
    returned_ids = {item["id"] for item in results}

    own_id = str(EventAttendance.objects.get(
        registration=data["registration"]
    ).pk)
    other_id = str(EventAttendance.objects.get(
        registration=other_registration
    ).pk)

    assert own_id in returned_ids
    assert other_id not in returned_ids


@pytest.mark.django_db
def test_cannot_record_event_attendance_for_cancelled_registration(attendance_setup):
    data = attendance_setup
    data["registration"].status = "cancelled"
    data["registration"].cancelled_at = timezone.now()
    data["registration"].save()

    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.post(
        "/api/v1/frequencias-eventos/",
        {
            "registration": str(data["registration"].pk),
            "present": True,
            "confirmar": True,
        },
        format="json",
    )

    assert response.status_code == 400
    assert not EventAttendance.objects.filter(
        registration=data["registration"]
    ).exists()


@pytest.mark.django_db
def test_cannot_record_subevent_attendance_for_cancelled_registration(attendance_setup):
    data = attendance_setup
    data["registration"].status = "cancelled"
    data["registration"].cancelled_at = timezone.now()
    data["registration"].save()

    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.post(
        "/api/v1/frequencias-atividades/",
        {
            "subevent_registration": str(data["subevent_registration"].pk),
            "present": True,
            "confirmar": True,
        },
        format="json",
    )

    assert response.status_code == 400
    assert not SubeventAttendance.objects.filter(
        subevent_registration=data["subevent_registration"]
    ).exists()


@pytest.mark.django_db
def test_cannot_record_subevent_attendance_for_cancelled_activity_registration(attendance_setup):
    data = attendance_setup
    data["subevent_registration"].status = "cancelled"
    data["subevent_registration"].cancelled_at = timezone.now()
    data["subevent_registration"].save()

    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.post(
        "/api/v1/frequencias-atividades/",
        {
            "subevent_registration": str(data["subevent_registration"].pk),
            "present": True,
            "confirmar": True,
        },
        format="json",
    )

    assert response.status_code == 400
    assert not SubeventAttendance.objects.filter(
        subevent_registration=data["subevent_registration"]
    ).exists()


@pytest.mark.django_db
def test_cannot_record_attendance_for_cancelled_event(attendance_setup):
    data = attendance_setup
    data["event"].cancelled_at = timezone.now()
    data["event"].save()

    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.post(
        "/api/v1/frequencias-eventos/",
        {
            "registration": str(data["registration"].pk),
            "present": True,
            "confirmar": True,
        },
        format="json",
    )

    assert response.status_code == 400
    assert not EventAttendance.objects.filter(
        registration=data["registration"]
    ).exists()


@pytest.mark.django_db
def test_cannot_record_attendance_for_deleted_event(attendance_setup):
    data = attendance_setup
    data["event"].deleted_at = timezone.now()
    data["event"].save()

    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.post(
        "/api/v1/frequencias-eventos/",
        {
            "registration": str(data["registration"].pk),
            "present": True,
            "confirmar": True,
        },
        format="json",
    )

    assert response.status_code == 400
    assert not EventAttendance.objects.filter(
        registration=data["registration"]
    ).exists()


@pytest.mark.django_db
def test_cannot_record_attendance_for_ended_event(attendance_setup):
    data = attendance_setup
    now = timezone.now()

    data["event"].starts_at = now - timedelta(hours=2)
    data["event"].ends_at = now - timedelta(minutes=1)
    data["event"].registration_closes_at = now - timedelta(hours=3)
    data["event"].save()

    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.post(
        "/api/v1/frequencias-eventos/",
        {
            "registration": str(data["registration"].pk),
            "present": True,
            "confirmar": True,
        },
        format="json",
    )

    assert response.status_code == 400
    assert not EventAttendance.objects.filter(
        registration=data["registration"]
    ).exists()


@pytest.mark.django_db
def test_cannot_record_attendance_for_cancelled_subevent(attendance_setup):
    data = attendance_setup
    data["subevent"].cancelled_at = timezone.now()
    data["subevent"].save()

    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.post(
        "/api/v1/frequencias-atividades/",
        {
            "subevent_registration": str(data["subevent_registration"].pk),
            "present": True,
            "confirmar": True,
        },
        format="json",
    )

    assert response.status_code == 400
    assert not SubeventAttendance.objects.filter(
        subevent_registration=data["subevent_registration"]
    ).exists()


@pytest.mark.django_db
def test_cannot_record_attendance_for_ended_subevent(attendance_setup):
    data = attendance_setup
    now = timezone.now()

    data["subevent"].starts_at = now - timedelta(hours=2)
    data["subevent"].ends_at = now - timedelta(minutes=1)
    data["subevent"].save()

    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.post(
        "/api/v1/frequencias-atividades/",
        {
            "subevent_registration": str(data["subevent_registration"].pk),
            "present": True,
            "confirmar": True,
        },
        format="json",
    )

    assert response.status_code == 400
    assert not SubeventAttendance.objects.filter(
        subevent_registration=data["subevent_registration"]
    ).exists()


@pytest.mark.django_db
def test_other_organizer_cannot_record_attendance(attendance_setup):
    data = attendance_setup

    other_organizer = User.objects.create_user(
        email="unauthorized-organizer@example.com",
        password="Strong12345!",
        full_name="Outro Organizador",
        role="organizer",
        siape="SIAPE-UNAUTHORIZED",
    )

    client = APIClient()
    client.force_authenticate(user=other_organizer)

    response = client.post(
        "/api/v1/frequencias-eventos/",
        {
            "registration": str(data["registration"].pk),
            "present": True,
            "confirmar": True,
        },
        format="json",
    )

    assert response.status_code == 403
    assert not EventAttendance.objects.filter(
        registration=data["registration"]
    ).exists()


@pytest.mark.django_db
def test_event_attendance_sheet_returns_pdf_for_responsible_organizer(attendance_setup):
    data = attendance_setup
    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.get(
        f"/api/v1/listas-frequencia/{data['event'].pk}/"
    )

    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"


@pytest.mark.django_db
def test_subevent_attendance_sheet_returns_pdf_for_responsible_organizer(attendance_setup):
    data = attendance_setup
    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.get(
        f"/api/v1/listas-frequencia/atividades/{data['subevent'].pk}/"
    )

    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"


@pytest.mark.django_db
def test_other_organizer_cannot_download_attendance_sheet(attendance_setup):
    data = attendance_setup

    other_organizer = User.objects.create_user(
        email="sheet-other-organizer@example.com",
        password="Strong12345!",
        full_name="Outro Organizador",
        role="organizer",
        siape="SIAPE-SHEET-OTHER",
    )

    client = APIClient()
    client.force_authenticate(user=other_organizer)

    response = client.get(
        f"/api/v1/listas-frequencia/{data['event'].pk}/"
    )

    assert response.status_code == 403



@pytest.mark.django_db
def test_event_attendance_list_filters_by_event(attendance_setup):
    data = attendance_setup
    now = timezone.now()

    # Cria outro evento do mesmo organizador.
    other_event = Event.objects.create(
        title="Segundo Evento de Teste",
        description="Outro evento",
        event_type="Palestra",
        location="Campus Cedro",
        starts_at=now + timedelta(hours=2),
        ends_at=now + timedelta(days=2),
        registration_opens_at=now - timedelta(days=1),
        registration_closes_at=now + timedelta(minutes=30),
        capacity=10,
        cover="events/second.png",
        organizer=data["organizer"],
        created_by=data["organizer"],
    )

    other_registration = Registration.objects.create(
        event=other_event,
        user=data["other_participant"],
    )

    # Registra frequências nos dois eventos.
    own_attendance = EventAttendance.objects.create(
        registration=data["registration"],
        present=True,
        recorded_by=data["organizer"],
    )

    other_attendance = EventAttendance.objects.create(
        registration=other_registration,
        present=True,
        recorded_by=data["organizer"],
    )

    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.get(
        f"/api/v1/frequencias-eventos/?event={data['event'].pk}"
    )

    assert response.status_code == 200, response.data

    results = response.data.get("results", response.data)
    returned_ids = {item["id"] for item in results}

    assert str(own_attendance.pk) in returned_ids
    assert str(other_attendance.pk) not in returned_ids


@pytest.mark.django_db
def test_subevent_attendance_list_filters_by_event(attendance_setup):
    data = attendance_setup
    now = timezone.now()

    # Cria outro evento do mesmo organizador.
    other_event = Event.objects.create(
        title="Segundo Evento de Atividades",
        description="Outro evento",
        event_type="Oficina",
        location="Campus Cedro",
        starts_at=now + timedelta(hours=2),
        ends_at=now + timedelta(days=2),
        registration_opens_at=now - timedelta(days=1),
        registration_closes_at=now + timedelta(minutes=30),
        capacity=10,
        cover="events/second-activity.png",
        organizer=data["organizer"],
        created_by=data["organizer"],
    )

    other_subevent = Subevent.objects.create(
        event=other_event,
        title="Segunda Atividade",
        description="Outra atividade",
        location="Sala 2",
        starts_at=now + timedelta(hours=3),
        ends_at=now + timedelta(hours=4),
        capacity=10,
    )

    other_registration = Registration.objects.create(
        event=other_event,
        user=data["other_participant"],
    )

    other_subevent_registration = SubeventRegistration.objects.create(
        registration=other_registration,
        subevent=other_subevent,
    )

    # Registra frequências nas atividades dos dois eventos.
    own_attendance = SubeventAttendance.objects.create(
        subevent_registration=data["subevent_registration"],
        present=True,
        recorded_by=data["organizer"],
    )

    other_attendance = SubeventAttendance.objects.create(
        subevent_registration=other_subevent_registration,
        present=True,
        recorded_by=data["organizer"],
    )

    client = APIClient()
    client.force_authenticate(user=data["organizer"])

    response = client.get(
        f"/api/v1/frequencias-atividades/?event={data['event'].pk}"
    )

    assert response.status_code == 200, response.data

    results = response.data.get("results", response.data)
    returned_ids = {item["id"] for item in results}

    assert str(own_attendance.pk) in returned_ids
    assert str(other_attendance.pk) not in returned_ids


@pytest.mark.django_db
def test_admin_can_list_attendance_from_all_events(attendance_setup):
    data = attendance_setup

    admin = User.objects.create_user(
        email="admin-attendance@example.com",
        password="Strong12345!",
        full_name="Administrador Teste",
        role="admin",
    )

    # Cria um segundo evento, sob responsabilidade de outro organizador.
    other_organizer = User.objects.create_user(
        email="other-admin-event@example.com",
        password="Strong12345!",
        full_name="Outro Organizador",
        role="organizer",
        siape="SIAPE-ADMIN-EVENT",
    )

    now = timezone.now()
    other_event = Event.objects.create(
        title="Evento de Outro Organizador",
        description="Descrição",
        event_type="Palestra",
        location="Campus Cedro",
        starts_at=now + timedelta(hours=1),
        ends_at=now + timedelta(days=1),
        registration_opens_at=now - timedelta(days=1),
        registration_closes_at=now + timedelta(minutes=30),
        capacity=10,
        cover="events/admin-test.png",
        organizer=other_organizer,
        created_by=other_organizer,
    )

    other_registration = Registration.objects.create(
        event=other_event,
        user=data["other_participant"],
    )

    # Registra frequências nos dois eventos.
    own_attendance = EventAttendance.objects.create(
        registration=data["registration"],
        present=True,
        recorded_by=data["organizer"],
    )

    other_attendance = EventAttendance.objects.create(
        registration=other_registration,
        present=True,
        recorded_by=other_organizer,
    )

    client = APIClient()
    client.force_authenticate(user=admin)

    response = client.get("/api/v1/frequencias-eventos/")

    assert response.status_code == 200, response.data

    results = response.data.get("results", response.data)
    returned_ids = {item["id"] for item in results}

    assert str(own_attendance.pk) in returned_ids
    assert str(other_attendance.pk) in returned_ids


@pytest.mark.django_db
def test_admin_can_list_subevent_attendance_from_all_events(attendance_setup):
    data = attendance_setup

    admin = User.objects.create_user(
        email="admin-subevent-attendance@example.com",
        password="Strong12345!",
        full_name="Administrador Teste",
        role="admin",
    )

    # Cria outro evento sob responsabilidade de outro organizador.
    other_organizer = User.objects.create_user(
        email="other-subevent-organizer@example.com",
        password="Strong12345!",
        full_name="Outro Organizador",
        role="organizer",
        siape="SIAPE-SUBEVENT-ADMIN",
    )

    now = timezone.now()
    other_event = Event.objects.create(
        title="Outro Evento de Atividades",
        description="Descrição",
        event_type="Oficina",
        location="Campus Cedro",
        starts_at=now + timedelta(hours=1),
        ends_at=now + timedelta(days=1),
        registration_opens_at=now - timedelta(days=1),
        registration_closes_at=now + timedelta(minutes=30),
        capacity=10,
        cover="events/admin-subevent-test.png",
        organizer=other_organizer,
        created_by=other_organizer,
    )

    other_subevent = Subevent.objects.create(
        event=other_event,
        title="Atividade de Outro Evento",
        description="Descrição",
        location="Sala 2",
        starts_at=now + timedelta(hours=2),
        ends_at=now + timedelta(hours=3),
        capacity=10,
    )

    other_registration = Registration.objects.create(
        event=other_event,
        user=data["other_participant"],
    )

    other_subevent_registration = SubeventRegistration.objects.create(
        registration=other_registration,
        subevent=other_subevent,
    )

    # Registra frequências nas atividades dos dois eventos.
    own_attendance = SubeventAttendance.objects.create(
        subevent_registration=data["subevent_registration"],
        present=True,
        recorded_by=data["organizer"],
    )

    other_attendance = SubeventAttendance.objects.create(
        subevent_registration=other_subevent_registration,
        present=True,
        recorded_by=other_organizer,
    )

    client = APIClient()
    client.force_authenticate(user=admin)

    response = client.get("/api/v1/frequencias-atividades/")

    assert response.status_code == 200, response.data

    results = response.data.get("results", response.data)
    returned_ids = {item["id"] for item in results}

    assert str(own_attendance.pk) in returned_ids
    assert str(other_attendance.pk) in returned_ids


@pytest.mark.django_db
def test_admin_can_download_attendance_sheet_from_any_event(attendance_setup):
    data = attendance_setup

    admin = User.objects.create_user(
        email="admin-sheet-attendance@example.com",
        password="Strong12345!",
        full_name="Administrador Teste",
        role="admin",
    )

    client = APIClient()
    client.force_authenticate(user=admin)

    response = client.get(
        f"/api/v1/listas-frequencia/{data['event'].pk}/"
    )

    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"


@pytest.mark.django_db
def test_admin_can_download_subevent_attendance_sheet_from_any_event(attendance_setup):
    data = attendance_setup

    admin = User.objects.create_user(
        email="admin-subevent-sheet@example.com",
        password="Strong12345!",
        full_name="Administrador Teste",
        role="admin",
    )

    client = APIClient()
    client.force_authenticate(user=admin)

    response = client.get(
        f"/api/v1/listas-frequencia/atividades/{data['subevent'].pk}/"
    )

    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"