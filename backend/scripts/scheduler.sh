#!/bin/sh
set -eu

# Aguarda a inicialização dos serviços.
sleep 35

while true; do
    if python manage.py issue_certificates; then
        :
    else
        echo "ERRO: falha ao emitir certificados pendentes." >&2
    fi

    sleep 60
done