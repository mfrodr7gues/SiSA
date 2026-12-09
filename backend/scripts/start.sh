#!/bin/sh
set -eu

# Aplica as migrações do banco de dados.
python manage.py migrate --noinput

# Prepara os arquivos estáticos.
python manage.py collectstatic --noinput >/dev/null

# Inicia o agendador de certificados em segundo plano.
sh /app/scripts/scheduler.sh &

# Inicia o servidor Django na porta fornecida pelo Render.
exec gunicorn config.wsgi:application \
    --bind "0.0.0.0:${PORT:-8000}" \
    --workers 1 \
    --timeout 60
