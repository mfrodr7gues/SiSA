# Execute na raiz do projeto, com o ambiente virtual ativado.
# Gera e confere as migrações iniciais que precisam ser versionadas no Git.
$ErrorActionPreference = 'Stop'

Write-Host 'Gerando migrações do SiSA...' -ForegroundColor Cyan
python manage.py makemigrations accounts events registrations attendance certificates administration
if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar migrações.' }

Write-Host 'Conferindo se há alterações de modelos sem migração...' -ForegroundColor Cyan
python manage.py makemigrations --check --dry-run
if ($LASTEXITCODE -ne 0) { throw 'Há alterações de modelos sem migração.' }

Write-Host 'Conferindo o plano de aplicação das migrações...' -ForegroundColor Cyan
python manage.py migrate --plan
if ($LASTEXITCODE -ne 0) { throw 'Falha ao conferir o plano de migrações.' }

Write-Host 'Migrações geradas. Confira os arquivos em apps/*/migrations e inclua-os no Git.' -ForegroundColor Green
