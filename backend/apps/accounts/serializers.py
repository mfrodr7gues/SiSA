
"""Validação de entrada e representação de usuários.

Serializers validam dados antes de qualquer gravação no PostgreSQL.
"""

from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import User, OrganizerRequest


def normalize_email(value):
    """Remove espaços externos e padroniza o e-mail."""
    return value.strip().lower()


def normalize_siape(value):
    """Remove espaços externos do SIAPE."""
    return value.strip()



class UserSerializer(serializers.ModelSerializer):
    """Representação dos dados públicos e cadastrais do usuário."""

    class Meta:
        model = User
        fields = [
            'id',
            'full_name',
            'email',
            'role',
            'siape',
            'institutional_email',
            'photo',
            'biography',
            'field_of_work',
            'institutional_info',
            'is_active',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'role',
            'email',
            'is_active',
            'created_at',
        ]
        extra_kwargs = {
            'siape': {
                'required': False,
                'allow_null': True,
                'allow_blank': True,
                'help_text': 'SIAPE do organizador.',
            },
            'institutional_email': {
                'required': False,
                'allow_blank': True,
                'help_text': 'E-mail institucional do organizador.',
            },
            'full_name': {
                'help_text': 'Nome completo do usuário.',
            },
            'photo': {
                'help_text': 'Imagem de perfil do usuário.',
            },
            'biography': {
                'help_text': 'Texto biográfico do usuário.',
            },
            'field_of_work': {
                'help_text': 'Área de atuação do usuário.',
            },
            'institutional_info': {
                'help_text': 'Informações institucionais complementares.',
            },
        }

    def validate_siape(self, value):
        """Permite alteração do SIAPE somente por organizadores."""

        if self.instance.role != 'organizer':
            raise serializers.ValidationError(
                'Somente organizadores podem alterar o SIAPE.'
            )

        if value:
            value = normalize_siape(value)

            if User.objects.filter(
                siape=value
            ).exclude(pk=self.instance.pk).exists():
                raise serializers.ValidationError(
                    'SIAPE já utilizado.'
                )

        return value or None

    def validate_institutional_email(self, value):
        """Permite alteração do e-mail institucional somente por organizadores."""

        if self.instance.role != 'organizer':
            raise serializers.ValidationError(
                'Somente organizadores podem alterar o e-mail institucional.'
            )

        if value:
            value = normalize_email(value)

            if User.objects.filter(
                institutional_email__iexact=value
            ).exclude(pk=self.instance.pk).exclude(
                institutional_email=''
            ).exists():
                raise serializers.ValidationError(
                    'E-mail institucional já utilizado.'
                )

        return value

class RegisterSerializer(serializers.Serializer):
    """Dados necessários para cadastrar uma conta."""

    full_name = serializers.CharField(
        max_length=200,
        help_text='Nome completo do usuário.',
    )
    email = serializers.EmailField(
        help_text='E-mail utilizado para entrar na plataforma.',
    )
    password = serializers.CharField(
        write_only=True,
        validators=[validate_password],
        help_text='Senha de acesso à plataforma.',
    )
    request_organizer = serializers.BooleanField(
        default=False,
        help_text=(
            'Indica se o usuário também deseja solicitar cadastro '
            'como organizador.'
        ),
    )
    siape = serializers.CharField(
        required=False,
        allow_blank=True,
        help_text='SIAPE informado na solicitação de organizador.',
    )
    institutional_email = serializers.EmailField(
        required=False,
        allow_blank=True,
        help_text='E-mail institucional informado na solicitação de organizador.',
    )

    def validate_email(self, value):
        email = normalize_email(value)

        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError('E-mail já cadastrado.')

        return email

    def validate(self, data):
        data['email'] = normalize_email(data['email'])

        if not data['request_organizer']:
            data['siape'] = ''
            data['institutional_email'] = ''
            return data

        siape = normalize_siape(data.get('siape', ''))
        institutional_email = normalize_email(
            data.get('institutional_email', '')
        )

        if not siape or not institutional_email:
            raise serializers.ValidationError(
                'SIAPE e e-mail institucional são obrigatórios.'
            )

        if User.objects.filter(siape=siape).exists():
            raise serializers.ValidationError(
                {'siape': 'SIAPE já utilizado.'}
            )

        if OrganizerRequest.objects.filter(
            siape=siape,
            status__in=['pending', 'approved'],
        ).exists():
            raise serializers.ValidationError(
                {'siape': 'SIAPE já utilizado.'}
            )

        if User.objects.filter(
            institutional_email__iexact=institutional_email
        ).exclude(institutional_email='').exists():
            raise serializers.ValidationError(
                {
                    'institutional_email':
                    'E-mail institucional já utilizado.'
                }
            )

        if OrganizerRequest.objects.filter(
            institutional_email__iexact=institutional_email,
            status='pending',
        ).exists():
            raise serializers.ValidationError(
                {
                    'institutional_email':
                    'E-mail institucional já reservado por outra solicitação.'
                }
            )

        data['siape'] = siape
        data['institutional_email'] = institutional_email

        return data

    def create(self, data):
        request_organizer = data.pop('request_organizer')
        siape = data.pop('siape', '')
        institutional_email = data.pop('institutional_email', '')

        user = User.objects.create_user(**data)

        if request_organizer:
            OrganizerRequest.objects.create(
                user=user,
                siape=siape,
                institutional_email=institutional_email,
            )

        return user


class LoginSerializer(serializers.Serializer):
    """Dados necessários para autenticação."""

    identifier = serializers.CharField(
        help_text=(
            'E-mail para participantes e administradores; '
            'SIAPE para organizadores.'
        ),
    )
    password = serializers.CharField(
        write_only=True,
        help_text='Senha da conta.',
    )

    def validate(self, data):
        identifier = data['identifier'].strip()

        if '@' in identifier:
            identifier = normalize_email(identifier)
            user = User.objects.filter(
                email__iexact=identifier
            ).first()

            if user and user.role == 'organizer':
                raise serializers.ValidationError(
                    'Organizadores devem entrar com SIAPE.'
                )
        else:
            identifier = normalize_siape(identifier)
            user = User.objects.filter(
                siape=identifier,
                role='organizer',
            ).first()

            if not user and User.objects.filter(
                siape=identifier
            ).exclude(role='organizer').exists():
                raise serializers.ValidationError(
                    'Utilize seu e-mail.'
                )

        user = (
            authenticate(
                username=user.email,
                password=data['password'],
            )
            if user else None
        )

        if not user or not user.is_active:
            raise serializers.ValidationError(
                'Credenciais inválidas.'
            )

        data['user'] = user
        return data


class OrganizerRequestSerializer(serializers.ModelSerializer):
    """Representação de uma solicitação de cadastro como organizador."""

    user = UserSerializer(read_only=True)

    class Meta:
        model = OrganizerRequest
        fields = [
            'id',
            'user',
            'siape',
            'institutional_email',
            'status',
            'reviewed_by',
            'justification',
            'requested_at',
            'reviewed_at',
        ]
        read_only_fields = fields
        extra_kwargs = {
            'siape': {
                'help_text': 'SIAPE informado na solicitação.',
            },
            'institutional_email': {
                'help_text': 'E-mail institucional informado na solicitação.',
            },
            'status': {
                'help_text': 'Situação atual da solicitação.',
            },
            'justification': {
                'help_text': 'Justificativa registrada na análise.',
            },
        }


class RecoveryRequestSerializer(serializers.Serializer):
    """Solicitação de recuperação de acesso."""

    email = serializers.EmailField(
        help_text='E-mail cadastrado na conta.',
    )

    def validate_email(self, value):
        return normalize_email(value)


class RecoveryVerifySerializer(RecoveryRequestSerializer):
    """Verificação do código de recuperação."""

    code = serializers.RegexField(
        regex=r'^\d{4}$',
        error_messages={
            'invalid': 'Informe o código de 4 dígitos.'
        },
        help_text='Código de verificação de quatro dígitos.',
    )


class RecoveryResetSerializer(RecoveryVerifySerializer):
    """Dados para redefinição de senha."""

    new_password = serializers.CharField(
        write_only=True,
        help_text='Nova senha da conta.',
    )


class ChangePasswordSerializer(serializers.Serializer):
    """Dados para alteração de senha autenticada."""

    current_password = serializers.CharField(
        write_only=True,
        help_text='Senha atual da conta.',
    )
    new_password = serializers.CharField(
        write_only=True,
        help_text='Nova senha desejada.',
    )

    def validate(self, data):
        user = self.context['request'].user

        if not user.check_password(data['current_password']):
            raise serializers.ValidationError(
                {'current_password': 'Senha atual incorreta.'}
            )

        validate_password(data['new_password'], user)
        return data


class ChangeEmailSerializer(serializers.Serializer):
    """Dados para alteração do e-mail da conta."""

    new_email = serializers.EmailField(
        help_text='Novo endereço de e-mail desejado.',
    )
    current_password = serializers.CharField(
        write_only=True,
        help_text='Senha atual para confirmar a operação.',
    )

    def validate(self, data):
        user = self.context['request'].user
        new_email = normalize_email(data['new_email'])

        if not user.check_password(data['current_password']):
            raise serializers.ValidationError(
                {'current_password': 'Senha atual incorreta.'}
            )

        if new_email == user.email.lower():
            raise serializers.ValidationError(
                {'new_email': 'Informe um e-mail diferente do atual.'}
            )

        if User.objects.filter(
            email__iexact=new_email
        ).exclude(pk=user.pk).exists():
            raise serializers.ValidationError(
                {'new_email': 'E-mail já cadastrado.'}
            )

        data['new_email'] = new_email
        return data


class ConfirmEmailSerializer(serializers.Serializer):
    """Confirmação de alteração de e-mail."""

    code = serializers.RegexField(
        regex=r'^\d{4}$',
        error_messages={
            'invalid': 'Informe o código de 4 dígitos.'
        },
        help_text='Código de confirmação de quatro dígitos.',
    )
