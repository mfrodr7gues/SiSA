from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.utils.deconstruct import deconstructible


@deconstructible
class PrivateCertificateStorage(FileSystemStorage):
    """Armazena certificados em uma pasta separada dos arquivos públicos."""

    def __init__(self):
        super().__init__(
            location=settings.BASE_DIR / "private_certificates"
        )
