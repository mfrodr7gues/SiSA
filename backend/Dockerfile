FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq5 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./

RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN test -f apps/accounts/migrations/0001_initial.py \
    && test -f apps/events/migrations/0001_initial.py \
    && test -f apps/registrations/migrations/0001_initial.py \
    && test -f apps/attendance/migrations/0001_initial.py \
    && test -f apps/certificates/migrations/0001_initial.py \
    && test -f apps/administration/migrations/0001_initial.py \
    || (echo 'ERRO: gere e versione as migrações antes de construir a imagem.' && exit 1)

RUN chmod +x /app/scripts/*.sh \
    && groupadd --system app \
    && useradd --system --gid app --uid 10001 --no-create-home app \
    && mkdir -p /app/media /app/private_certificates /app/staticfiles /app/.pytest_cache \
    && chown -R app:app /app/media /app/private_certificates /app/staticfiles /app/.pytest_cache

USER app

EXPOSE 8000

CMD ["/app/scripts/start.sh"]