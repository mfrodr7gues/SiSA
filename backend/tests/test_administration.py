
from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User, OrganizerRequest
from apps.administration.models import AuditLog
from apps.events.models import Event


def criar_usuario(role='participant', identificador='1', ativo=True):
    return User.objects.create_user(
        email=f'{role}-{identificador}@example.com',
        password='Senha-Forte-2026!',
        full_name=f'Usuário {role} {identificador}',
        role=role,
        siape=(
            f'SIAPE-{identificador}'
            if role == 'organizer'
            else None
        ),
        is_active=ativo,
    )


def criar_evento(organizador, **alteracoes):
    agora = timezone.now()

    dados = {
        'title': 'Evento administrativo',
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


def criar_solicitacao(usuario, identificador='1'):
    return OrganizerRequest.objects.create(
        user=usuario,
        siape=f'SIAPE-SOL-{identificador}',
        institutional_email=f'organizador-{identificador}@ifce.edu.br',
    )


def cliente_autenticado(usuario):
    cliente = APIClient()
    cliente.force_authenticate(user=usuario)
    return cliente


@pytest.mark.django_db
def test_admin_approves_organizer_request_and_records_audit():
    admin = criar_usuario('admin', 'aprovar')
    usuario = criar_usuario('participant', 'solicitante')
    solicitacao = criar_solicitacao(usuario, 'aprovar')

    cliente = cliente_autenticado(admin)

    resposta = cliente.post(
        f'/api/v1/administracao/solicitacoes-organizador/'
        f'{solicitacao.pk}/aprovar/',
    )

    assert resposta.status_code == 200, resposta.data

    usuario.refresh_from_db()
    solicitacao.refresh_from_db()

    assert usuario.role == 'organizer'
    assert usuario.siape == 'SIAPE-SOL-aprovar'
    assert (
        usuario.institutional_email
        == 'organizador-aprovar@ifce.edu.br'
    )

    assert solicitacao.status == 'approved'
    assert solicitacao.reviewed_by == admin
    assert solicitacao.reviewed_at is not None

    assert AuditLog.objects.filter(
        actor=admin,
        action='organizer_approved',
        record_id=usuario.pk,
    ).exists()


@pytest.mark.django_db
def test_admin_rejects_organizer_request_and_records_audit():
    admin = criar_usuario('admin', 'rejeitar')
    usuario = criar_usuario('participant', 'rejeitado')
    solicitacao = criar_solicitacao(usuario, 'rejeitar')

    cliente = cliente_autenticado(admin)

    resposta = cliente.post(
        f'/api/v1/administracao/solicitacoes-organizador/'
        f'{solicitacao.pk}/rejeitar/',
        {'justification': 'Dados institucionais insuficientes.'},
        format='json',
    )

    assert resposta.status_code == 200, resposta.data

    solicitacao.refresh_from_db()

    assert solicitacao.status == 'rejected'
    assert (
        solicitacao.justification
        == 'Dados institucionais insuficientes.'
    )
    assert solicitacao.reviewed_by == admin
    assert solicitacao.reviewed_at is not None

    assert AuditLog.objects.filter(
        actor=admin,
        action='organizer_rejected',
        record_id=solicitacao.pk,
    ).exists()


@pytest.mark.django_db
def test_processed_organizer_request_cannot_be_approved_twice():
    admin = criar_usuario('admin', 'dupla-aprovacao')
    usuario = criar_usuario('participant', 'solicitante-duplo')
    solicitacao = criar_solicitacao(usuario, 'dupla')

    cliente = cliente_autenticado(admin)

    primeira = cliente.post(
        f'/api/v1/administracao/solicitacoes-organizador/'
        f'{solicitacao.pk}/aprovar/',
    )
    segunda = cliente.post(
        f'/api/v1/administracao/solicitacoes-organizador/'
        f'{solicitacao.pk}/aprovar/',
    )

    assert primeira.status_code == 200, primeira.data
    assert segunda.status_code == 400, segunda.data


@pytest.mark.django_db
def test_admin_can_reassign_event_to_another_organizer():
    admin = criar_usuario('admin', 'transferencia')
    responsavel_atual = criar_usuario('organizer', 'atual')
    novo_responsavel = criar_usuario('organizer', 'novo')
    evento = criar_evento(responsavel_atual)

    cliente = cliente_autenticado(admin)

    resposta = cliente.patch(
        f'/api/v1/administracao/eventos/{evento.pk}/responsavel/',
        {'organizer': str(novo_responsavel.pk)},
        format='json',
    )

    assert resposta.status_code == 200, resposta.data

    evento.refresh_from_db()
    assert evento.organizer == novo_responsavel

    registro = AuditLog.objects.get(
        actor=admin,
        action='organizer_reassigned',
        record_id=evento.pk,
    )
    assert registro.before == {
        'organizer': str(responsavel_atual.pk)
    }
    assert registro.after == {
        'organizer': str(novo_responsavel.pk)
    }


@pytest.mark.django_db
def test_admin_can_be_assigned_as_event_responsible():
    admin = criar_usuario('admin', 'novo-responsavel')
    administrador_atual = criar_usuario('admin', 'quem-transfere')
    evento = criar_evento(administrador_atual)

    cliente = cliente_autenticado(administrador_atual)

    resposta = cliente.patch(
        f'/api/v1/administracao/eventos/{evento.pk}/responsavel/',
        {'organizer': str(admin.pk)},
        format='json',
    )

    assert resposta.status_code == 200, resposta.data

    evento.refresh_from_db()
    assert evento.organizer == admin


@pytest.mark.django_db
def test_inactive_user_cannot_become_event_responsible():
    admin = criar_usuario('admin', 'responsavel-inativo')
    responsavel_atual = criar_usuario('organizer', 'atual-inativo')
    responsavel_inativo = criar_usuario(
        'organizer',
        'inativo',
        ativo=False,
    )
    evento = criar_evento(responsavel_atual)

    cliente = cliente_autenticado(admin)

    resposta = cliente.patch(
        f'/api/v1/administracao/eventos/{evento.pk}/responsavel/',
        {'organizer': str(responsavel_inativo.pk)},
        format='json',
    )

    assert resposta.status_code == 400, resposta.data

    evento.refresh_from_db()
    assert evento.organizer == responsavel_atual


@pytest.mark.django_db
def test_dashboard_shows_administrative_indicators():
    admin = criar_usuario('admin', 'painel')
    participante = criar_usuario('participant', 'painel')
    organizador = criar_usuario('organizer', 'painel')
    criar_evento(organizador)
    criar_solicitacao(participante, 'painel')

    cliente = cliente_autenticado(admin)

    resposta = cliente.get('/api/v1/administracao/painel/')

    assert resposta.status_code == 200, resposta.data
    assert resposta.data['usuarios']['total'] == 3
    assert resposta.data['usuarios']['participantes'] == 1
    assert resposta.data['usuarios']['organizadores'] == 1
    assert resposta.data['usuarios']['administradores'] == 1
    assert resposta.data['eventos']['total'] == 1
    assert (
        resposta.data['eventos']['por_situacao']['inscricoes_abertas']
        == 1
    )
    assert resposta.data['solicitacoes_organizador_pendentes'] == 1


@pytest.mark.django_db
def test_non_admin_cannot_access_administration_dashboard():
    participante = criar_usuario('participant', 'sem-permissao')
    cliente = cliente_autenticado(participante)

    resposta = cliente.get('/api/v1/administracao/painel/')

    assert resposta.status_code == 403


@pytest.mark.django_db
def test_admin_can_download_detailed_event_report():
    admin = criar_usuario('admin', 'relatorio')
    organizador = criar_usuario('organizer', 'relatorio')
    evento = criar_evento(organizador)

    cliente = cliente_autenticado(admin)

    resposta = cliente.get(
        f'/api/v1/administracao/relatorios/eventos/{evento.pk}/'
    )

    assert resposta.status_code == 200
    assert resposta['Content-Type'] == 'application/pdf'

    conteudo = b''.join(resposta.streaming_content)
    assert conteudo.startswith(b'%PDF')


@pytest.mark.django_db
def test_non_admin_cannot_download_detailed_event_report():
    participante = criar_usuario('participant', 'relatorio-negado')
    organizador = criar_usuario('organizer', 'relatorio-negado')
    evento = criar_evento(organizador)

    cliente = cliente_autenticado(participante)

    resposta = cliente.get(
        f'/api/v1/administracao/relatorios/eventos/{evento.pk}/'
    )

    assert resposta.status_code == 403
