
"""Serializers para registro de frequência em eventos e atividades."""

from rest_framework import serializers

from .models import EventAttendance, SubeventAttendance


class AttendanceConfirmationMixin:
    """Exige confirmação explícita antes do registro da frequência."""

    def validate_confirmar(self, value):
        if value is not True:
            raise serializers.ValidationError(
                'Confirme o lançamento da frequência antes de salvar.'
            )
        return value


class EventAttendanceSerializer(
    AttendanceConfirmationMixin,
    serializers.ModelSerializer,
):
    """Representação e validação da frequência em um evento."""

    confirmar = serializers.BooleanField(
        write_only=True,
        required=True,
        help_text='Deve ser true para confirmar o lançamento da frequência.',
    )

    class Meta:
        model = EventAttendance
        fields = [
            'id',
            'registration',
            'present',
            'confirmar',
            'recorded_by',
            'recorded_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'recorded_by',
            'recorded_at',
            'updated_at',
        ]
        extra_kwargs = {
            'registration': {
                'help_text': 'Inscrição do participante no evento.',
            },
            'present': {
                'help_text': 'Indica se o participante esteve presente no evento.',
            },
            'recorded_by': {
                'help_text': 'Usuário responsável pelo lançamento da frequência.',
            },
            'recorded_at': {
                'help_text': 'Data e horário do primeiro registro da frequência.',
            },
            'updated_at': {
                'help_text': 'Data e horário da última atualização do registro.',
            },
        }

    def create(self, validated_data):
        validated_data.pop('confirmar')
        return super().create(validated_data)


class SubeventAttendanceSerializer(
    AttendanceConfirmationMixin,
    serializers.ModelSerializer,
):
    """Representação e validação da frequência em uma atividade."""

    confirmar = serializers.BooleanField(
        write_only=True,
        required=True,
        help_text='Deve ser true para confirmar o lançamento da frequência.',
    )

    class Meta:
        model = SubeventAttendance
        fields = [
            'id',
            'subevent_registration',
            'present',
            'confirmar',
            'recorded_by',
            'recorded_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'recorded_by',
            'recorded_at',
            'updated_at',
        ]
        extra_kwargs = {
            'subevent_registration': {
                'help_text': 'Inscrição do participante na atividade.',
            },
            'present': {
                'help_text': 'Indica se o participante esteve presente na atividade.',
            },
            'recorded_by': {
                'help_text': 'Usuário responsável pelo lançamento da frequência.',
            },
            'recorded_at': {
                'help_text': 'Data e horário do primeiro registro da frequência.',
            },
            'updated_at': {
                'help_text': 'Data e horário da última atualização do registro.',
            },
        }

    def create(self, validated_data):
        validated_data.pop('confirmar')
        return super().create(validated_data)
