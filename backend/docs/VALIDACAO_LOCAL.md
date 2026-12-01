
# Roteiro de validação local — Windows PowerShell

Este roteiro orienta a validação do backend SiSA em ambiente Python local e Docker.

## 1. Preparar o ambiente Python

Com Python 3.12 instalado, na raiz do projeto:

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
py -m pip install --upgrade pip
py -m pip install -r requirements.txt
```

## 2. Conferir o Django e a configuração

Execute:

```powershell
py manage.py check
```

Sem configuração de PostgreSQL, o projeto pode utilizar SQLite para desenvolvimento local, conforme as variáveis de ambiente e as configurações de banco.

Confira o banco configurado antes de aplicar migrações. Não apague nem recrie o volume PostgreSQL existente para aplicar alterações.

## 3. Executar a validação automatizada na máquina local

Com o ambiente virtual ativado e as dependências instaladas:

```powershell
.\scripts\validar_local.ps1
```

O roteiro:

- Confere a existência das migrações versionadas.
- Verifica alterações de modelos sem migração.
- Confere o plano de aplicação das migrações.
- Aplica as migrações no banco configurado.
- Executa a suíte de testes com Pytest.

**Importante:** o script não gera migrações automaticamente. Se estiverem ausentes, execute `.\scripts\gerar_migracoes.ps1`, revise os arquivos gerados e versione-os no Git antes de continuar.

Para executar apenas os testes depois da preparação:

```powershell
py -m pytest -v
```

Se houver falha, salve a saída completa do terminal para identificar o teste, endpoint e regra envolvidos.

## 4. Conferir a API local

Execute:

```powershell
py manage.py runserver 127.0.0.1:8000
```

Acesse:

- Swagger: http://127.0.0.1:8000/api/docs/
- Schema OpenAPI: http://127.0.0.1:8000/api/schema/

Confira os caminhos em português descritos em `INTEGRACAO_REACT.md`.

Para gerar certificados com QR Code nessa execução direta, configure `PUBLIC_BASE_URL=http://127.0.0.1:8000` no ambiente.

## 5. Cenários mínimos de validação manual

1. Cadastro de participante e solicitação de organizador.
2. Login por e-mail para participante/administrador e por SIAPE para organizador; logout e renovação do token.
3. Recuperação de senha com código de quatro dígitos.
4. Alteração de e-mail com confirmação do novo endereço.
5. Aprovação de organizador, ativação/inativação e transferência de eventos.
6. Evento com capacidade e período de inscrição; inscrição, cancelamento e reativação.
7. Atividades com capacidade independente e bloqueio de conflito de horários.
8. Frequência Presente/Ausente: responsável registra uma vez; tentativa de editar ou excluir deve retornar 405.
9. Inativação de organizador com evento futuro: evento permanece e recebe situação `pendente_responsavel`; novas inscrições ficam suspensas até transferência.
10. Exclusão lógica por administrador de evento de outro organizador: registro e histórico permanecem; evento não aparece na listagem comum.
11. Emissão e download autenticado de certificado.
12. Dashboard, auditoria e os três relatórios administrativos em PDF.
13. Com conta de administrador, conferir que `/inscricoes/` respeita o escopo de acesso às inscrições.
14. Consultar `/eventos/?status=excluido` sem autenticação e confirmar que eventos excluídos logicamente não aparecem; com administrador, `?status=excluido&incluir_excluidos=true` deve permitir a consulta.
15. Conferir os PDFs de frequência do evento principal e dos subeventos.
16. Testar promoção e rebaixamento de perfil, incluindo a exigência de transferência dos eventos.

## 6. Validar com PostgreSQL e Docker

Copie o arquivo de exemplo:

```powershell
Copy-Item .env.example .env
```

Edite `.env` e configure valores próprios para `DJANGO_SECRET_KEY` e `POSTGRES_PASSWORD`. Não compartilhe o arquivo `.env` nem o inclua no Git.

Com Docker Desktop aberto, execute:

```powershell
docker compose -p sisa_etapa3 up --build -d
docker compose -p sisa_etapa3 ps
docker compose -p sisa_etapa3 logs web --tail=100
```

Swagger: http://localhost:8003/api/docs/

Schema OpenAPI: http://localhost:8003/api/schema/

Execute a suíte completa:

```powershell
docker compose -p sisa_etapa3 exec web pytest -v
```

O PostgreSQL é publicado apenas em `127.0.0.1:5433` para conexão local do pgAdmin. Utilize:

- Host: `127.0.0.1`
- Porta: `5433`
- Banco: valor de `POSTGRES_DB` no `.env`
- Usuário: valor de `POSTGRES_USER` no `.env`
- Senha: valor de `POSTGRES_PASSWORD` no `.env`

**Não execute** `docker compose down -v`, pois isso apaga os volumes persistentes.

## 7. Gerar migrações

As migrações iniciais dos aplicativos já estão versionadas nesta revisão.

Para futuras alterações nos modelos, com o ambiente virtual ativado, execute:

```powershell
.\scripts\gerar_migracoes.ps1
```

Revise os arquivos gerados e inclua-os no Git.

A geração das migrações depende do Django instalado no ambiente local. Ela não deve ser feita durante a construção da imagem Docker.

Não apague nem recrie migrações que já tenham sido aplicadas em um banco com dados.

## 8. Resultado da validação automatizada

Na revisão atual, a suíte completa foi executada no Docker com PostgreSQL:

- **104 testes aprovados.**
- Nenhuma falha.
- Nenhum aviso reportado na execução.

Essa validação comprova os testes automatizados do backend, mas não substitui a conferência manual dos fluxos nem a integração completa com o frontend React.
