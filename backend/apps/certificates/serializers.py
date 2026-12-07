
"""Serializers de certificados e respostas de validação."""

from rest_framework import serializers

from .models import Certificate


class CertificateSerializer(serializers.ModelSerializer):
    """Representação dos certificados disponíveis ao participante autenticado."""

    class Meta:
        model = Certificate
        fields = [
            'id',
            'code',
            'participant_name',
            'activity_name',
            'workload_minutes',
            'activity_starts_at',
            'activity_ends_at',
            'institution',
            'issued_at',
        ]
        read_only_fields = fields
        extra_kwargs = {
            'id': {
                'help_text': 'Identificador do certificado.',
            },
            'code': {
                'help_text': 'Código único de identificação e validação do certificado.',
            },
            'participant_name': {
                'help_text': 'Nome do participante contemplado pelo certificado.',
            },
            'activity_name': {
                'help_text': 'Nome do evento ou atividade correspondente ao certificado.',
            },
            'workload_minutes': {
                'help_text': 'Carga horária certificada, expressa em minutos.',
            },
            'activity_starts_at': {
                'help_text': 'Data e horário de início do evento ou atividade.',
            },
            'activity_ends_at': {
                'help_text': 'Data e horário de término do evento ou atividade.',
            },
            'institution': {
                'help_text': 'Instituição responsável pela emissão do certificado.',
            },
            'issued_at': {
                'help_text': 'Data e horário de emissão do certificado.',
            },
        }


class CertificateVerifySuccessSerializer(serializers.ModelSerializer):
    """Dados públicos apresentados quando a validação do certificado é bem-sucedida."""

    valid = serializers.SerializerMethodField(
        help_text='Indica se o certificado consultado é válido.',
    )

    def get_valid(self, obj) -> bool:
        return True

    class Meta:
        model = Certificate
        fields = [
            'valid',
            'code',
            'participant_name',
            'activity_name',
            'workload_minutes',
            'activity_starts_at',
            'activity_ends_at',
            'institution',
            'issued_at',
        ]
        read_only_fields = fields
        extra_kwargs = {
            'code': {
                'help_text': 'Código único de identificação do certificado.',
            },
            'participant_name': {
                'help_text': 'Nome do participante contemplado pelo certificado.',
            },
            'activity_name': {
                'help_text': 'Nome do evento ou atividade correspondente ao certificado.',
            },
            'workload_minutes': {
                'help_text': 'Carga horária certificada, expressa em minutos.',
            },
            'activity_starts_at': {
                'help_text': 'Data e horário de início do evento ou atividade.',
            },
            'activity_ends_at': {
                'help_text': 'Data e horário de término do evento ou atividade.',
            },
            'institution': {
                'help_text': 'Instituição responsável pela emissão do certificado.',
            },
            'issued_at': {
                'help_text': 'Data e horário de emissão do certificado.',
            },
        }


class CertificateVerifyNotFoundSerializer(serializers.Serializer):
    """Resposta pública para códigos de certificado não encontrados."""

    valid = serializers.BooleanField(
        help_text='Indica se o certificado é válido. Neste caso, false.',
    )
    detail = serializers.CharField(
        help_text='Mensagem explicando o resultado da consulta.',
    )
