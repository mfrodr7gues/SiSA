
# Serviço de envio de e-mails pela Gmail API.

from base64 import urlsafe_b64encode
from email.message import EmailMessage

from django.conf import settings

from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build


GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.send"


def enviar_email(destinatario, assunto, mensagem):
    # Carrega as credenciais OAuth armazenadas nas variáveis de ambiente.
    credenciais = Credentials(
        token=None,
        refresh_token=settings.GMAIL_REFRESH_TOKEN,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.GMAIL_CLIENT_ID,
        client_secret=settings.GMAIL_CLIENT_SECRET,
        scopes=[GMAIL_SCOPE],
    )

    # Monta a mensagem.
    email = EmailMessage()
    email["To"] = destinatario
    email["From"] = f"SiSA <{settings.GMAIL_SENDER_EMAIL}>"
    email["Subject"] = assunto
    email.set_content(mensagem)

    # Codifica a mensagem no formato exigido pela Gmail API.
    mensagem_codificada = urlsafe_b64encode(
        email.as_bytes()
    ).decode()

    # Envia o e-mail pela API do Google.
    servico = build(
        "gmail",
        "v1",
        credentials=credenciais,
        cache_discovery=False,
    )

    servico.users().messages().send(
        userId="me",
        body={"raw": mensagem_codificada},
    ).execute()
