
"""Consultas, download e validação de certificados."""

from django.db.models import Q
from django.http import FileResponse, Http404

from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.renderers import BaseRenderer
from rest_framework.response import Response

from drf_spectacular.utils import (
    extend_schema,
    extend_schema_view,
    OpenApiResponse,
    OpenApiTypes,
)

from .models import Certificate
from .serializers import (
    CertificateSerializer,
    CertificateVerifySuccessSerializer,
    CertificateVerifyNotFoundSerializer,
)


class PDFRenderer(BaseRenderer):
    """Reconhece requisições que solicitam arquivos PDF."""

    media_type = 'application/pdf'
    format = 'pdf'
    charset = None

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return data


@extend_schema_view(
    list=extend_schema(
        summary='Listar meus certificados',
        description=(
            'Retorna os certificados pertencentes ao participante autenticado, '
            'ordenados do mais recente para o mais antigo. '
            'Requer autenticação.'
        ),
        tags=['Certificados'],
    ),
    retrieve=extend_schema(
        summary='Consultar certificado',
        description=(
            'Retorna os dados de um certificado pertencente ao usuário autenticado.'
        ),
        tags=['Certificados'],
    ),
)
class CertificateViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Certificate.objects.none()
    serializer_class = CertificateSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user

        return Certificate.objects.filter(
            Q(event_attendance__registration__user=user)
            | Q(
                subevent_attendance__subevent_registration__registration__user=user
            )
        ).distinct().order_by('-issued_at', '-id')

    @extend_schema(
        summary='Baixar certificado em PDF',
        description=(
            'Disponibiliza o arquivo PDF de um certificado pertencente ao '
            'usuário autenticado.'
        ),
        responses={
            200: OpenApiResponse(
                response=OpenApiTypes.BINARY,
                description='Arquivo PDF do certificado.',
            ),
            404: OpenApiResponse(
                description='Certificado não encontrado ou PDF indisponível.'
            ),
        },
        tags=['Certificados'],
    )
    @action(
        detail=True,
        methods=['get'],
        url_path='baixar',
        renderer_classes=[PDFRenderer],
    )
    def download(self, request, pk=None):
        certificate = self.get_object()

        if not certificate.pdf:
            raise Http404('PDF indisponível.')

        return FileResponse(
            certificate.pdf.open('rb'),
            as_attachment=True,
            filename=f'SiSA-certificado-{certificate.id}.pdf',
            content_type='application/pdf',
        )


class CertificateVerifyViewSet(viewsets.ViewSet):
    permission_classes = [AllowAny]

    @extend_schema(
        summary='Validar autenticidade de certificado',
        description=(
            'Consulta publicamente um certificado pelo código de validação, '
            'sem exigir autenticação. Retorna os dados básicos de autenticidade '
            'quando encontrado ou informa que o certificado não existe.'
        ),
        responses={
            200: CertificateVerifySuccessSerializer,
            404: CertificateVerifyNotFoundSerializer,
        },
        tags=['Certificados'],
    )
    def retrieve(self, request, pk=None):
        certificate = Certificate.objects.filter(code=pk).first()

        if certificate is None:
            return Response(
                {
                    'valid': False,
                    'detail': 'Certificado não encontrado.',
                },
                status=404,
            )

        serializer = CertificateVerifySuccessSerializer(certificate)

        return Response(serializer.data)
