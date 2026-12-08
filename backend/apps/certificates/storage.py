import os

from django.conf import settings
from django.core.files.storage import FileSystemStorage, Storage
from django.utils.deconstruct import deconstructible
from storages.backends.s3 import S3Storage


@deconstructible
class PrivateCertificateStorage(Storage):
    """Armazena certificados localmente ou no bucket privado do Supabase."""

    def __init__(self):
        if settings.SUPABASE_STORAGE_ENABLED:
            self.storage = S3Storage(
                bucket_name=os.getenv(
                    'AWS_PRIVATE_BUCKET_NAME',
                    'sisa-certificados'
                ),
                endpoint_url=os.getenv('AWS_S3_ENDPOINT_URL'),
                region_name=os.getenv('AWS_S3_REGION_NAME', 'us-east-2'),
                access_key=os.getenv('AWS_ACCESS_KEY_ID'),
                secret_key=os.getenv('AWS_SECRET_ACCESS_KEY'),
                querystring_auth=True,
                default_acl=None,
                addressing_style='path',
                file_overwrite=False,
            )
        else:
            self.storage = FileSystemStorage(
                location=settings.BASE_DIR / 'private_certificates'
            )

    def _open(self, name, mode='rb'):
        return self.storage.open(name, mode)

    def _save(self, name, content):
        return self.storage.save(name, content)

    def delete(self, name):
        return self.storage.delete(name)

    def exists(self, name):
        return self.storage.exists(name)

    def size(self, name):
        return self.storage.size(name)

    def url(self, name):
        return self.storage.url(name)

    def get_available_name(self, name, max_length=None):
        return self.storage.get_available_name(name, max_length)

    def get_valid_name(self, name):
        return self.storage.get_valid_name(name)