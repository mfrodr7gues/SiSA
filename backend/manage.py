import os
import sys
from pathlib import Path

from dotenv import load_dotenv


# Carrega as variáveis do arquivo .env localizado na pasta backend.
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / '.env')


if __name__ == '__main__':
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')

    from django.core.management import execute_from_command_line

    execute_from_command_line(sys.argv)