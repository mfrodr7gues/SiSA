
# Executa a validação local do backend no Windows PowerShell.
# Requer ambiente virtual ativado e dependências instaladas.
# Utiliza o banco definido nas configurações e variáveis de ambiente do Django.
$ErrorActionPreference = 'Stop'

function Invoke-Django {
    param(
        [Parameter(Mandatory = $true)]
        [string[]]$Arguments,

        [Parameter(Mandatory = $true)]
        [string]$ErrorMessage
    )

    & python manage.py @Arguments

    if ($LASTEXITCODE -ne 0) {
        throw $ErrorMessage
    }
}

Write-Host '1/5 — Conferindo a configuração do Django...' -ForegroundColor Cyan
Invoke-Django -Arguments @('check') -ErrorMessage 'A verificação de configuração falhou.'

Write-Host '2/5 — Conferindo a existência das migrações...' -ForegroundColor Cyan

$apps = @(
    'accounts',
    'events',
    'registrations',
    'attendance',
    'certificates',
    'administration'
)

$migracoesAusentes = @()

foreach ($app in $apps) {
    $diretorio = "apps/$app/migrations"

    if (-not (Test-Path $diretorio -PathType Container)) {
        $migracoesAusentes += $app
        continue
    }

    $arquivos = @(
        Get-ChildItem $diretorio -Filter '*.py' -File |
        Where-Object {
            $_.Name -match '^\d+_.+\.py$'
        }
    )

    if ($arquivos.Count -eq 0) {
        $migracoesAusentes += $app
    }
}

if ($migracoesAusentes.Count -gt 0) {
    throw "Migrações ausentes nos módulos: $($migracoesAusentes -join ', '). Execute scripts/gerar_migracoes.ps1 conscientemente antes da validação."
}

Write-Host 'Migrações encontradas em todos os módulos.' -ForegroundColor Green

Write-Host '3/5 — Conferindo alterações nos modelos...' -ForegroundColor Cyan
Invoke-Django -Arguments @('makemigrations', '--check', '--dry-run') -ErrorMessage 'Existem alterações de modelos sem migração.'

Write-Host 'Conferindo o plano de aplicação...' -ForegroundColor Cyan
Invoke-Django -Arguments @('migrate', '--plan') -ErrorMessage 'Falha ao conferir o plano de migrações.'

Write-Host '4/5 — Aplicando migrações no banco configurado...' -ForegroundColor Cyan
Invoke-Django -Arguments @('migrate', '--noinput') -ErrorMessage 'A aplicação das migrações falhou.'

Write-Host '5/5 — Executando os testes automatizados...' -ForegroundColor Cyan
& python -m pytest -v

if ($LASTEXITCODE -ne 0) {
    throw 'Há testes com falha. Salve a saída completa para correção.'
}

Write-Host 'Validação local concluída sem falhas.' -ForegroundColor Green
