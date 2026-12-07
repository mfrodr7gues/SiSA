
"""Serializers de inscrições e histórico de alterações."""

from rest_framework import serializers

from .models import Registration, SubeventRegistration, RegistrationHistory


class SubeventRegistrationSerializer(serializers.ModelSerializer):
    """Representação da inscrição de um participante em uma atividade."""

    participant_name = serializers.CharField(
        source='registration.user.full_name',
        read_only=True,
    )
    participant_email = serializers.EmailField(
        source='registration.user.email',
        read_only=True,
    )
    participant_photo = serializers.ImageField(
        source='registration.user.photo',
        read_only=True,
    )

    subevent_title = serializers.CharField(
        source='subevent.title',
        read_only=True,
        help_text='Título da atividade vinculada à inscrição.',
    )

    class Meta:
        model = SubeventRegistration
        fields = [
            'id',
            'registration',
            'subevent',
            'subevent_title',
            'participant_name',
            'participant_email',
            'participant_photo',
            'status',
            'registered_at',
            'cancelled_at',
            'reactivated_at',
        ]
        read_only_fields = fields
        extra_kwargs = {
            'registration': {
                'help_text': 'Inscrição principal à qual esta inscrição está vinculada.',
            },
            'subevent': {
                'help_text': 'Atividade na qual o participante está inscrito.',
            },
            'status': {
                'help_text': 'Situação atual da inscrição na atividade.',
            },
            'registered_at': {
                'help_text': 'Data e horário em que a inscrição foi realizada.',
            },
            'cancelled_at': {
                'help_text': 'Data e horário do cancelamento, quando houver.',
            },
            'reactivated_at': {
                'help_text': 'Data e horário da reativação, quando houver.',
            },
        }


class RegistrationSerializer(serializers.ModelSerializer):
    """Representação da inscrição de um participante em um evento."""

    participant_name = serializers.CharField(
        source='user.full_name',
        read_only=True,
    )
    participant_email = serializers.EmailField(
        source='user.email',
        read_only=True,
    )
    participant_photo = serializers.ImageField(
        source='user.photo',
        read_only=True,
    )

    subevent_registrations = SubeventRegistrationSerializer(
        many=True,
        read_only=True,
        help_text='Inscrições do participante nas atividades vinculadas ao evento.',
    )
    event_title = serializers.CharField(
        source='event.title',
        read_only=True,
        help_text='Título do evento no qual o participante está inscrito.',
    )

    class Meta:
        model = Registration
        fields = [
            'id',
            'user',
            'participant_name',
            'participant_email',
            'participant_photo',
            'event',
            'event_title',
            'status',
            'registered_at',
            'cancelled_at',
            'reactivated_at',
            'subevent_registrations',
        ]
        read_only_fields = fields
        extra_kwargs = {
            'user': {
                'help_text': 'Participante associado à inscrição.',
            },
            'event': {
                'help_text': 'Evento no qual o participante está inscrito.',
            },
            'status': {
                'help_text': 'Situação atual da inscrição no evento.',
            },
            'registered_at': {
                'help_text': 'Data e horário em que a inscrição foi realizada.',
            },
            'cancelled_at': {
                'help_text': 'Data e horário do cancelamento, quando houver.',
            },
            'reactivated_at': {
                'help_text': 'Data e horário da reativação, quando houver.',
            },
        }


class RegistrationHistorySerializer(serializers.ModelSerializer):
    """Representação do histórico de alterações de uma inscrição."""

    class Meta:
        model = RegistrationHistory
        fields = '__all__'
