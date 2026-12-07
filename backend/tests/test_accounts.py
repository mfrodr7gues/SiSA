
import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User, OrganizerRequest


@pytest.mark.django_db
def test_registration_and_login():
    client = APIClient()

    response = client.post(
        '/api/v1/contas/cadastro/',
        {
            'full_name': 'Estudante Exemplo',
            'email': 'estudante@example.com',
            'password': 'Senha-Forte-2026!',
        },
        format='json',
    )

    assert response.status_code == 201, response.data

    user = User.objects.get(email='estudante@example.com')
    assert user.role == 'participant'
    assert user.check_password('Senha-Forte-2026!')

    response = client.post(
        '/api/v1/contas/login/',
        {
            'identifier': 'estudante@example.com',
            'password': 'Senha-Forte-2026!',
        },
        format='json',
    )

    assert response.status_code == 200
    assert 'access' in response.data


@pytest.mark.django_db
def test_organizer_request_needs_admin_approval():
    client = APIClient()

    response = client.post(
        '/api/v1/contas/cadastro/',
        {
            'full_name': 'Organizador Solicitante',
            'email': 'organizer@example.com',
            'password': 'Senha-Forte-2026!',
            'request_organizer': True,
            'siape': '123456',
            'institutional_email': 'organizer@ifce.edu.br',
        },
        format='json',
    )

    assert response.status_code == 201, response.data

    user = User.objects.get(email='organizer@example.com')
    assert user.role == 'participant'

    request = OrganizerRequest.objects.get(user=user)
    assert request.status == 'pending'


@pytest.mark.django_db
def test_registration_normalizes_email_and_institutional_data():
    client = APIClient()

    response = client.post(
        '/api/v1/contas/cadastro/',
        {
            'full_name': 'Organizador Exemplo',
            'email': '  ORGANIZADOR@EXAMPLE.COM  ',
            'password': 'Senha-Forte-2026!',
            'request_organizer': True,
            'siape': '  SIAPE-500  ',
            'institutional_email': '  ORGANIZADOR@IFCE.EDU.BR  ',
        },
        format='json',
    )

    assert response.status_code == 201, response.data

    user = User.objects.get(email='organizador@example.com')
    request = OrganizerRequest.objects.get(user=user)

    assert user.email == 'organizador@example.com'
    assert user.username == 'organizador@example.com'
    assert request.siape == 'SIAPE-500'
    assert request.institutional_email == 'organizador@ifce.edu.br'


@pytest.mark.django_db
def test_registration_rejects_duplicate_email_ignoring_case():
    User.objects.create_user(
        email='existente@example.com',
        password='Strong12345!',
        full_name='Usuário Existente',
    )

    client = APIClient()

    response = client.post(
        '/api/v1/contas/cadastro/',
        {
            'full_name': 'Outro Usuário',
            'email': 'EXISTENTE@EXAMPLE.COM',
            'password': 'Senha-Forte-2026!',
        },
        format='json',
    )

    assert response.status_code == 400
    assert 'email' in response.data


@pytest.mark.django_db
def test_organizer_request_rejects_duplicate_siape_from_user():
    User.objects.create_user(
        email='organizador-existente@example.com',
        password='Strong12345!',
        full_name='Organizador Existente',
        role='organizer',
        siape='SIAPE-600',
    )

    client = APIClient()

    response = client.post(
        '/api/v1/contas/cadastro/',
        {
            'full_name': 'Novo Solicitante',
            'email': 'novo-solicitante@example.com',
            'password': 'Senha-Forte-2026!',
            'request_organizer': True,
            'siape': 'SIAPE-600',
            'institutional_email': 'novo@ifce.edu.br',
        },
        format='json',
    )

    assert response.status_code == 400
    assert 'siape' in response.data


@pytest.mark.django_db
def test_organizer_request_rejects_duplicate_institutional_email_from_user():
    User.objects.create_user(
        email='organizador-email@example.com',
        password='Strong12345!',
        full_name='Organizador Existente',
        role='organizer',
        siape='SIAPE-700',
        institutional_email='existente@ifce.edu.br',
    )

    client = APIClient()

    response = client.post(
        '/api/v1/contas/cadastro/',
        {
            'full_name': 'Novo Solicitante',
            'email': 'novo-email@example.com',
            'password': 'Senha-Forte-2026!',
            'request_organizer': True,
            'siape': 'SIAPE-701',
            'institutional_email': 'EXISTENTE@IFCE.EDU.BR',
        },
        format='json',
    )

    assert response.status_code == 400
    assert 'institutional_email' in response.data


@pytest.mark.django_db
def test_organizer_request_rejects_siape_reserved_by_pending_request():
    user = User.objects.create_user(
        email='solicitante-anterior@example.com',
        password='Strong12345!',
        full_name='Solicitante Anterior',
    )

    OrganizerRequest.objects.create(
        user=user,
        siape='SIAPE-800',
        institutional_email='anterior@ifce.edu.br',
    )

    client = APIClient()

    response = client.post(
        '/api/v1/contas/cadastro/',
        {
            'full_name': 'Novo Solicitante',
            'email': 'novo-pendente@example.com',
            'password': 'Senha-Forte-2026!',
            'request_organizer': True,
            'siape': 'SIAPE-800',
            'institutional_email': 'novo@ifce.edu.br',
        },
        format='json',
    )

    assert response.status_code == 400
    assert 'siape' in response.data


@pytest.mark.django_db
def test_organizer_request_rejects_institutional_email_reserved_by_pending_request():
    user = User.objects.create_user(
        email='solicitante-email-anterior@example.com',
        password='Strong12345!',
        full_name='Solicitante Anterior',
    )

    OrganizerRequest.objects.create(
        user=user,
        siape='SIAPE-900',
        institutional_email='reservado@ifce.edu.br',
    )

    client = APIClient()

    response = client.post(
        '/api/v1/contas/cadastro/',
        {
            'full_name': 'Novo Solicitante',
            'email': 'novo-reservado@example.com',
            'password': 'Senha-Forte-2026!',
            'request_organizer': True,
            'siape': 'SIAPE-901',
            'institutional_email': 'RESERVADO@IFCE.EDU.BR',
        },
        format='json',
    )

    assert response.status_code == 400
    assert 'institutional_email' in response.data


@pytest.mark.django_db
def test_organizer_request_rejects_siape_reserved_by_approved_request():
    user = User.objects.create_user(
        email='solicitante-aprovado@example.com',
        password='Strong12345!',
        full_name='Solicitante Aprovado',
    )

    OrganizerRequest.objects.create(
        user=user,
        siape='SIAPE-950',
        institutional_email='aprovado@ifce.edu.br',
        status='approved',
    )

    client = APIClient()

    response = client.post(
        '/api/v1/contas/cadastro/',
        {
            'full_name': 'Novo Solicitante',
            'email': 'novo-aprovado@example.com',
            'password': 'Senha-Forte-2026!',
            'request_organizer': True,
            'siape': 'SIAPE-950',
            'institutional_email': 'outro@ifce.edu.br',
        },
        format='json',
    )

    assert response.status_code == 400
    assert 'siape' in response.data


@pytest.mark.django_db
def test_organizer_request_requires_siape_and_institutional_email():
    client = APIClient()

    response = client.post(
        '/api/v1/contas/cadastro/',
        {
            'full_name': 'Solicitante Incompleto',
            'email': 'incompleto@example.com',
            'password': 'Senha-Forte-2026!',
            'request_organizer': True,
        },
        format='json',
    )

    assert response.status_code == 400
    assert User.objects.filter(email='incompleto@example.com').exists() is False


@pytest.mark.django_db
def test_registration_rejects_invalid_email():
    client = APIClient()

    response = client.post(
        '/api/v1/contas/cadastro/',
        {
            'full_name': 'Usuário Inválido',
            'email': 'email-invalido',
            'password': 'Senha-Forte-2026!',
        },
        format='json',
    )

    assert response.status_code == 400
    assert 'email' in response.data


@pytest.mark.django_db
def test_admin_can_promote_and_demote_organizer_without_reassignment():
    from datetime import timedelta
    from django.utils import timezone
    from apps.events.models import Event

    admin = User.objects.create_superuser(
        email='admin@example.com',
        password='Strong12345!',
        full_name='Administradora',
    )

    organizer = User.objects.create_user(
        email='organizer-role@example.com',
        password='Strong12345!',
        full_name='Organizador',
        role='organizer',
        siape='SIAPE-100',
        institutional_email='org@ifce.edu.br',
    )

    client = APIClient()
    client.force_authenticate(user=admin)

    # Promove o organizador para administrador.
    response = client.post(
        f'/api/v1/administracao/usuarios/{organizer.pk}/alterar-perfil/',
        {'role': 'admin'},
        format='json',
    )

    assert response.status_code == 200, response.data

    organizer.refresh_from_db()
    assert organizer.role == 'admin'

    now = timezone.now()

    event = Event.objects.create(
        title='Evento sob responsabilidade',
        description='Teste',
        event_type='Seminário',
        location='Campus Cedro',
        starts_at=now + timedelta(days=3),
        ends_at=now + timedelta(days=4),
        registration_opens_at=now - timedelta(days=1),
        registration_closes_at=now + timedelta(days=2),
        capacity=10,
        cover='events/test.png',
        organizer=organizer,
        created_by=admin,
    )

    # Rebaixa para participante sem exigir transferência.
    response = client.post(
        f'/api/v1/administracao/usuarios/{organizer.pk}/alterar-perfil/',
        {'role': 'participant'},
        format='json',
    )

    assert response.status_code == 200, response.data

    organizer.refresh_from_db()
    event.refresh_from_db()

    assert organizer.role == 'participant'
    assert organizer.siape is None
    assert organizer.institutional_email == ''

    # O evento permanece associado ao responsável original.
    assert event.organizer_id == organizer.pk
    assert event.created_by_id == admin.pk
    assert Event.objects.filter(pk=event.pk).exists()

@pytest.mark.django_db
def test_deactivating_organizer_preserves_event_and_marks_pending_responsible():
    from datetime import timedelta
    from django.utils import timezone
    from apps.events.models import Event

    admin = User.objects.create_superuser(
        email='admin-deactivate@example.com',
        password='Strong12345!',
        full_name='Administradora',
    )

    organizer = User.objects.create_user(
        email='organizer-deactivate@example.com',
        password='Strong12345!',
        full_name='Organizador',
        role='organizer',
        siape='SIAPE-300',
    )

    now = timezone.now()

    event = Event.objects.create(
        title='Evento preservado',
        description='Teste',
        event_type='Oficina',
        location='Campus Cedro',
        starts_at=now + timedelta(days=2),
        ends_at=now + timedelta(days=3),
        registration_opens_at=now - timedelta(days=1),
        registration_closes_at=now + timedelta(days=1),
        capacity=20,
        cover='events/test.png',
        organizer=organizer,
        created_by=organizer,
    )

    client = APIClient()
    client.force_authenticate(user=admin)

    response = client.post(
        f'/api/v1/administracao/usuarios/{organizer.pk}/inativar/'
    )

    assert response.status_code == 200, response.data

    organizer.refresh_from_db()
    event.refresh_from_db()

    assert organizer.is_active is False
    assert Event.objects.filter(pk=event.pk).exists()
    assert event.status == 'pendente_responsavel'

    participant = User.objects.create_user(
        email='participant-pending@example.com',
        password='Strong12345!',
        full_name='Participante',
    )

    participant_client = APIClient()
    participant_client.force_authenticate(user=participant)

    registration_response = participant_client.post(
        '/api/v1/inscricoes/realizar-inscricao/',
        {'event': str(event.pk)},
        format='json',
    )

    assert registration_response.status_code == 400

    new_organizer = User.objects.create_user(
        email='new-owner@example.com',
        password='Strong12345!',
        full_name='Novo responsável',
        role='organizer',
        siape='SIAPE-400',
    )

    transfer_response = client.patch(
        f'/api/v1/administracao/eventos/{event.pk}/responsavel/',
        {'organizer': str(new_organizer.pk)},
        format='json',
    )

    assert transfer_response.status_code == 200, transfer_response.data

    event.refresh_from_db()

    assert event.organizer_id == new_organizer.pk
    assert event.status == 'inscricoes_abertas'


@pytest.mark.django_db
def test_admin_logically_deletes_other_organizer_event_and_preserves_history():
    from datetime import timedelta
    from django.utils import timezone
    from apps.events.models import Event
    from apps.registrations.models import Registration

    admin = User.objects.create_superuser(
        email='admin-delete@example.com',
        password='Strong12345!',
        full_name='Administradora',
    )

    organizer = User.objects.create_user(
        email='organizer-delete@example.com',
        password='Strong12345!',
        full_name='Organizador',
        role='organizer',
        siape='SIAPE-DELETE',
    )

    participant = User.objects.create_user(
        email='participant-delete@example.com',
        password='Strong12345!',
        full_name='Participante',
    )

    now = timezone.now()

    event = Event.objects.create(
        title='Evento histórico',
        description='Teste',
        event_type='Seminário',
        location='Campus Cedro',
        starts_at=now - timedelta(days=3),
        ends_at=now - timedelta(days=2),
        registration_opens_at=now - timedelta(days=10),
        registration_closes_at=now - timedelta(days=4),
        capacity=15,
        cover='events/test.png',
        organizer=organizer,
        created_by=organizer,
    )

    registration = Registration.objects.create(
        event=event,
        user=participant,
        status='cancelled',
    )

    client = APIClient()
    client.force_authenticate(user=admin)

    response = client.delete(f'/api/v1/eventos/{event.pk}/')

    assert response.status_code == 204, getattr(response, 'data', None)

    event.refresh_from_db()

    assert event.deleted_at is not None
    assert event.status == 'excluido'
    assert Registration.objects.filter(
        pk=registration.pk,
        event=event,
    ).exists()
    assert client.get('/api/v1/eventos/').data['count'] == 0


@pytest.mark.django_db
def test_organizer_can_change_role_without_transferring_events():
    from datetime import timedelta
    from django.utils import timezone
    from apps.events.models import Event

    admin = User.objects.create_superuser(
        email='admin-transfer-role@example.com',
        password='Strong12345!',
        full_name='Administradora',
    )

    organizer = User.objects.create_user(
        email='organizer-transfer-role@example.com',
        password='Strong12345!',
        full_name='Organizador',
        role='organizer',
        siape='SIAPE-ROLE-1',
    )

    now = timezone.now()

    event = Event.objects.create(
        title='Evento do organizador',
        description='Teste',
        event_type='Oficina',
        location='Campus Cedro',
        starts_at=now + timedelta(days=2),
        ends_at=now + timedelta(days=3),
        registration_opens_at=now - timedelta(days=1),
        registration_closes_at=now + timedelta(days=1),
        capacity=10,
        cover='events/test.png',
        organizer=organizer,
        created_by=organizer,
    )

    client = APIClient()
    client.force_authenticate(user=admin)

    # O administrador não ganha permissão para gerenciar o evento.
    edit_response = client.patch(
        f'/api/v1/eventos/{event.pk}/',
        {'title': 'Tentativa indevida'},
        format='json',
    )

    assert edit_response.status_code == 403

    cancel_response = client.post(
        f'/api/v1/eventos/{event.pk}/cancelar/'
    )

    assert cancel_response.status_code == 403

    # A mudança para participante não exige transferência.
    profile_response = client.post(
        f'/api/v1/administracao/usuarios/{organizer.pk}/alterar-perfil/',
        {'role': 'participant'},
        format='json',
    )

    assert profile_response.status_code == 200, profile_response.data

    organizer.refresh_from_db()
    event.refresh_from_db()

    assert organizer.role == 'participant'
    assert event.organizer_id == organizer.pk
    assert event.created_by_id == organizer.pk
    assert Event.objects.filter(pk=event.pk).exists()

    # A mudança posterior para administrador também é permitida.
    profile_response = client.post(
        f'/api/v1/administracao/usuarios/{organizer.pk}/alterar-perfil/',
        {'role': 'admin'},
        format='json',
    )

    assert profile_response.status_code == 200, profile_response.data

    organizer.refresh_from_db()
    event.refresh_from_db()

    assert organizer.role == 'admin'
    assert event.organizer_id == organizer.pk
    assert event.created_by_id == organizer.pk

@pytest.mark.django_db
def test_controlled_superuser_creation_sets_admin_role():
    admin = User.objects.create_superuser(
        email='admin-inicial@example.com',
        password='Strong12345!',
        full_name='Administrador Inicial',
    )

    assert admin.role == 'admin'
    assert admin.is_staff is True
    assert admin.is_superuser is True


@pytest.mark.django_db
def test_organizer_can_update_own_institutional_data():
    organizer = User.objects.create_user(
        email='organizer-profile@example.com',
        password='Strong12345!',
        full_name='Organizador',
        role='organizer',
        siape='SIAPE-1000',
        institutional_email='antigo@ifce.edu.br',
    )

    client = APIClient()
    client.force_authenticate(user=organizer)

    response = client.patch(
        '/api/v1/usuarios/meu-perfil/',
        {
            'siape': ' SIAPE-2000 ',
            'institutional_email': ' NOVO@IFCE.EDU.BR ',
        },
        format='json',
    )

    assert response.status_code == 200, response.data

    organizer.refresh_from_db()

    assert organizer.siape == 'SIAPE-2000'
    assert organizer.institutional_email == 'novo@ifce.edu.br'


@pytest.mark.django_db
def test_participant_cannot_update_institutional_data():
    participant = User.objects.create_user(
        email='participant-profile@example.com',
        password='Strong12345!',
        full_name='Participante',
    )

    client = APIClient()
    client.force_authenticate(user=participant)

    response = client.patch(
        '/api/v1/usuarios/meu-perfil/',
        {
            'siape': 'SIAPE-3000',
            'institutional_email': 'participante@ifce.edu.br',
        },
        format='json',
    )

    assert response.status_code == 400

    participant.refresh_from_db()

    assert participant.siape is None
    assert participant.institutional_email == ''


@pytest.mark.django_db
def test_admin_cannot_update_own_institutional_data():
    admin = User.objects.create_superuser(
        email='admin-profile@example.com',
        password='Strong12345!',
        full_name='Administrador',
    )

    client = APIClient()
    client.force_authenticate(user=admin)

    response = client.patch(
        '/api/v1/usuarios/meu-perfil/',
        {
            'siape': 'SIAPE-4000',
            'institutional_email': 'admin@ifce.edu.br',
        },
        format='json',
    )

    assert response.status_code == 400

    admin.refresh_from_db()

    assert admin.siape is None
    assert admin.institutional_email == ''


@pytest.mark.django_db
def test_organizer_cannot_use_another_users_siape():
    User.objects.create_user(
        email='other-organizer@example.com',
        password='Strong12345!',
        full_name='Outro Organizador',
        role='organizer',
        siape='SIAPE-5000',
    )

    organizer = User.objects.create_user(
        email='current-organizer@example.com',
        password='Strong12345!',
        full_name='Organizador Atual',
        role='organizer',
        siape='SIAPE-5001',
    )

    client = APIClient()
    client.force_authenticate(user=organizer)

    response = client.patch(
        '/api/v1/usuarios/meu-perfil/',
        {'siape': 'SIAPE-5000'},
        format='json',
    )

    assert response.status_code == 400
    assert 'siape' in response.data

    organizer.refresh_from_db()
    assert organizer.siape == 'SIAPE-5001'


@pytest.mark.django_db
def test_organizer_cannot_use_another_users_institutional_email():
    User.objects.create_user(
        email='other-email-organizer@example.com',
        password='Strong12345!',
        full_name='Outro Organizador',
        role='organizer',
        siape='SIAPE-6000',
        institutional_email='existente@ifce.edu.br',
    )

    organizer = User.objects.create_user(
        email='current-email-organizer@example.com',
        password='Strong12345!',
        full_name='Organizador Atual',
        role='organizer',
        siape='SIAPE-6001',
        institutional_email='atual@ifce.edu.br',
    )

    client = APIClient()
    client.force_authenticate(user=organizer)

    response = client.patch(
        '/api/v1/usuarios/meu-perfil/',
        {'institutional_email': 'EXISTENTE@IFCE.EDU.BR'},
        format='json',
    )

    assert response.status_code == 400
    assert 'institutional_email' in response.data

    organizer.refresh_from_db()
    assert organizer.institutional_email == 'atual@ifce.edu.br'


@pytest.mark.django_db
def test_user_cannot_change_own_role_or_login_email_through_profile():
    organizer = User.objects.create_user(
        email='protected-profile@example.com',
        password='Strong12345!',
        full_name='Organizador Protegido',
        role='organizer',
        siape='SIAPE-7000',
    )

    client = APIClient()
    client.force_authenticate(user=organizer)

    response = client.patch(
        '/api/v1/usuarios/meu-perfil/',
        {
            'full_name': 'Nome Atualizado',
            'role': 'admin',
            'email': 'novo-email@example.com',
        },
        format='json',
    )

    assert response.status_code == 200, response.data

    organizer.refresh_from_db()

    assert organizer.full_name == 'Nome Atualizado'
    assert organizer.role == 'organizer'
    assert organizer.email == 'protected-profile@example.com'
