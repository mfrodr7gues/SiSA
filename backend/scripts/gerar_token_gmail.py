
from google_auth_oauthlib.flow import InstalledAppFlow

# Permissão exclusiva para enviar e-mails pelo Gmail.
SCOPES = ["https://www.googleapis.com/auth/gmail.send"]

flow = InstalledAppFlow.from_client_secrets_file(
    "gmail_oauth_client.json",
    SCOPES,
)

credentials = flow.run_local_server(
    port=0,
    access_type="offline",
    prompt="consent",
)

print("\nAutorização concluída!")
print("\nRefresh Token:")
print(credentials.refresh_token)
