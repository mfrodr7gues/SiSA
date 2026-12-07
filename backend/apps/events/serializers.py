
"""Serializers de eventos, atividades e sessões."""

from rest_framework import serializers

from .models import Event, Subevent, EventSession, SubeventSession
from .services import (
    validate_event,
    validate_subevent,
    session_validation,
    calculate_event_workload_minutes,
    calculate_subevent_workload_minutes,
)


class EventSerializer(serializers.ModelSerializer):
    """Representação e validação dos dados de um evento."""

    status = serializers.CharField(
        read_only=True,
        help_text='Situação atual do evento, calculada pelo sistema.',
    )
    organizer_name = serializers.CharField(
        source='organizer.full_name',
        read_only=True,
        help_text='Nome completo do organizador responsável.',
    )
    registrations_count = serializers.IntegerField(
        read_only=True,
        help_text='Quantidade de inscrições ativas no evento.',
    )
    workload_minutes = serializers.SerializerMethodField(
        help_text=(
            'Carga horária total do evento em minutos, '
            'calculada automaticamente pelas atividades ou sessões próprias.'
        ),
    )

    class Meta:
        model = Event
        fields = [
            'id',
            'title',
            'description',
            'event_type',
            'location',
            'starts_at',
            'ends_at',
            'registration_opens_at',
            'registration_closes_at',
            'capacity',
            'registrations_count',
            'workload_minutes',
            'cover',
            'organizer',
            'organizer_name',
            'created_by',
            'cancelled_at',
            'deleted_at',
            'status',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'created_by',
            'cancelled_at',
            'deleted_at',
            'created_at',
            'updated_at',
            'workload_minutes',
        ]
        extra_kwargs = {
            'title': {
                'help_text': 'Título do evento.',
            },
            'description': {
                'help_text': 'Descrição e informações do evento.',
            },
            'event_type': {
                'help_text': 'Tipo ou categoria do evento.',
            },
            'location': {
                'help_text': 'Local de realização do evento.',
            },
            'starts_at': {
                'help_text': 'Data e horário de início do evento.',
            },
            'ends_at': {
                'help_text': 'Data e horário de término do evento.',
            },
            'registration_opens_at': {
                'help_text': 'Data e horário de abertura das inscrições.',
            },
            'registration_closes_at': {
                'help_text': 'Data e horário de encerramento das inscrições.',
            },
            'capacity': {
                'help_text': 'Quantidade máxima de participantes.',
            },
            'cover': {
                'help_text': 'Imagem de capa do evento.',
            },
            'organizer': {
                'help_text': 'Identificador do organizador responsável.',
            },
        }

    def get_workload_minutes(self, obj):
        """Retorna a carga horária calculada do evento em minutos."""
        return calculate_event_workload_minutes(obj)

    def validate(self, data):
        validate_event(data, self.instance)
        return data


class SubeventSerializer(serializers.ModelSerializer):
    """Representação e validação dos dados de uma atividade vinculada."""

    status = serializers.CharField(
        read_only=True,
        help_text='Situação atual da atividade, calculada pelo sistema.',
    )

    registrations_count = serializers.IntegerField(
        read_only=True,
        help_text='Quantidade de inscrições ativas na atividade.',
    )

    workload_minutes = serializers.SerializerMethodField(
        help_text=(
            'Carga horária da atividade em minutos, '
            'calculada automaticamente pelas suas sessões.'
        ),
    )

    class Meta:
        model = Subevent
        fields = [
            'id',
            'event',
            'title',
            'description',
            'location',
            'starts_at',
            'ends_at',
            'status',
            'capacity',
            'registrations_count',
            'workload_minutes',
            'cover',
            'cancelled_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'cancelled_at',
            'created_at',
            'updated_at',
            'workload_minutes',
            'registrations_count',
        ]
        extra_kwargs = {
            'event': {
                'help_text': 'Identificador do evento ao qual a atividade pertence.',
            },
            'title': {
                'help_text': 'Título da atividade.',
            },
            'description': {
                'help_text': 'Descrição e informações da atividade.',
            },
            'location': {
                'help_text': 'Local de realização da atividade.',
            },
            'starts_at': {
                'help_text': 'Data e horário de início da atividade.',
            },
            'ends_at': {
                'help_text': 'Data e horário de término da atividade.',
            },
            'capacity': {
                'help_text': 'Quantidade máxima de participantes.',
            },
            'cover': {
                'help_text': 'Imagem de capa da atividade.',
            },
        }

    def get_workload_minutes(self, obj):
        """Retorna a carga horária calculada da atividade em minutos."""
        return calculate_subevent_workload_minutes(obj)

    def validate(self, data):
        validate_subevent(data, self.instance)
        return data


class EventSessionSerializer(serializers.ModelSerializer):
    """Representação e validação das sessões de um evento."""

    class Meta:
        model = EventSession
        fields = '__all__'
        read_only_fields = ['id']
        extra_kwargs = {
            'event': {
                'help_text': 'Evento ao qual a sessão pertence.',
            },
            'starts_at': {
                'help_text': 'Data e horário de início da sessão.',
            },
            'ends_at': {
                'help_text': 'Data e horário de término da sessão.',
            },
        }

    def validate(self, data):
        session_validation(data, self.instance)
        return data


class SubeventSessionSerializer(serializers.ModelSerializer):
    """Representação e validação das sessões de uma atividade."""

    class Meta:
        model = SubeventSession
        fields = '__all__'
        read_only_fields = ['id']
        extra_kwargs = {
            'subevent': {
                'help_text': 'Atividade à qual a sessão pertence.',
            },
            'starts_at': {
                'help_text': 'Data e horário de início da sessão.',
            },
            'ends_at': {
                'help_text': 'Data e horário de término da sessão.',
            },
        }

    def validate(self, data):
        session_validation(data, self.instance)
        return data
