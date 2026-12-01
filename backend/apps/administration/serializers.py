
"""Serializers de auditoria e documentação administrativa."""

from rest_framework import serializers

from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    """Representação dos registros de auditoria do sistema."""

    class Meta:
        model = AuditLog
        fields = [
            'id',
            'actor',
            'action',
            'entity',
            'record_id',
            'before',
            'after',
            'created_at',
        ]
        read_only_fields = fields
        extra_kwargs = {
            'id': {
                'help_text': 'Identificador do registro de auditoria.',
            },
            'actor': {
                'help_text': 'Usuário responsável pela operação registrada.',
            },
            'action': {
                'help_text': 'Tipo de ação realizada no sistema.',
            },
            'entity': {
                'help_text': 'Tipo de entidade afetada pela operação.',
            },
            'record_id': {
                'help_text': 'Identificador do registro afetado.',
            },
            'before': {
                'help_text': 'Dados da entidade antes da operação, quando disponíveis.',
            },
            'after': {
                'help_text': 'Dados da entidade depois da operação, quando disponíveis.',
            },
            'created_at': {
                'help_text': 'Data e horário em que a operação foi registrada.',
            },
        }


class OrganizerReassignmentSerializer(serializers.Serializer):
    """Dados necessários para transferir a responsabilidade de um evento."""

    organizer = serializers.UUIDField(
        help_text='Identificador do novo organizador responsável pelo evento.',
    )


class DashboardUsersSerializer(serializers.Serializer):
    """Indicadores quantitativos dos usuários cadastrados."""

    total = serializers.IntegerField(
        help_text='Quantidade total de usuários cadastrados.',
    )
    participantes = serializers.IntegerField(
        help_text='Quantidade de usuários com perfil de participante.',
    )
    organizadores = serializers.IntegerField(
        help_text='Quantidade de usuários com perfil de organizador.',
    )
    administradores = serializers.IntegerField(
        help_text='Quantidade de usuários com perfil de administrador.',
    )
    ativos = serializers.IntegerField(
        help_text='Quantidade de usuários ativos.',
    )
    inativos = serializers.IntegerField(
        help_text='Quantidade de usuários inativos.',
    )


class DashboardEventStatusesSerializer(serializers.Serializer):
    """Quantidade de eventos agrupados por situação."""

    inscricoes_abertas = serializers.IntegerField(
        help_text='Quantidade de eventos com inscrições abertas.',
    )
    em_breve = serializers.IntegerField(
        help_text='Quantidade de eventos que ainda não começaram.',
    )
    em_andamento = serializers.IntegerField(
        help_text='Quantidade de eventos em andamento.',
    )
    encerrados = serializers.IntegerField(
        help_text='Quantidade de eventos encerrados.',
    )
    cancelados = serializers.IntegerField(
        help_text='Quantidade de eventos cancelados.',
    )
    excluidos = serializers.IntegerField(
        help_text='Quantidade de eventos excluídos logicamente.',
    )
    pendentes_responsavel = serializers.IntegerField(
        help_text='Quantidade de eventos com pendências relacionadas ao responsável.',
    )


class DashboardEventsSerializer(serializers.Serializer):
    """Indicadores quantitativos dos eventos."""

    total = serializers.IntegerField(
        help_text='Quantidade total de eventos.',
    )
    por_situacao = DashboardEventStatusesSerializer(
        help_text='Distribuição dos eventos por situação.',
    )


class DashboardRegistrationsSerializer(serializers.Serializer):
    """Indicadores quantitativos das inscrições."""

    total = serializers.IntegerField(
        help_text='Quantidade total de inscrições.',
    )
    ativas = serializers.IntegerField(
        help_text='Quantidade de inscrições ativas.',
    )
    canceladas = serializers.IntegerField(
        help_text='Quantidade de inscrições canceladas.',
    )


class DashboardSerializer(serializers.Serializer):
    """Estrutura consolidada dos indicadores do painel administrativo."""

    usuarios = DashboardUsersSerializer(
        help_text='Indicadores relacionados aos usuários.',
    )
    eventos = DashboardEventsSerializer(
        help_text='Indicadores relacionados aos eventos.',
    )
    inscricoes = DashboardRegistrationsSerializer(
        help_text='Indicadores relacionados às inscrições.',
    )
    solicitacoes_organizador_pendentes = serializers.IntegerField(
        help_text='Quantidade de solicitações de organizador aguardando análise.',
    )
    certificados_emitidos = serializers.IntegerField(
        help_text='Quantidade total de certificados emitidos.',
    )
