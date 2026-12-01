
# SiSA — Back-end (MVP)

Sistema de Gestão de Eventos Acadêmicos — IFCE Campus Cedro.

## Tecnologias

Python 3.12, Django 5.2, Django REST Framework, PostgreSQL 16, Docker Compose, JWT, OpenAPI/Swagger, ReportLab, QR Code e Pytest.

## Requisitos

- Docker Desktop + Docker Compose
- Git e VS Code (recomendados)

## Preparação obrigatória antes do primeiro Docker

O projeto precisa ter as migrações versionadas antes da construção da imagem.

Com o Python 3.12 instalado, crie e ative o ambiente virtual, instale os requisitos e gere as migrações, caso ainda não existam:

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
py -m pip install -r requirements.txt
.\scripts\gerar_migracoes.ps1
```

Confira os arquivos `migrations/0001_initial.py` em cada aplicativo e inclua-os no Git. O Dockerfile exige essas migrações e não tenta gerá-las durante a construção da imagem.

Se as migrações já estiverem versionadas, não é necessário gerá-las novamente.

## Início rápido (Windows PowerShell)

1. Copie `.env.example` para `.env` e altere obrigatoriamente `DJANGO_SECRET_KEY` e `POSTGRES_PASSWORD`.
2. Abra o Docker Desktop.
3. Na pasta do projeto, execute:

```powershell
docker compose up --build -d
docker compose logs -f web
```

4. Após a inicialização do Gunicorn, acesse:

- Swagger: http://localhost:8003/api/docs/
- Schema OpenAPI: http://localhost:8003/api/schema/

5. Crie um administrador:

```powershell
docker compose exec web python manage.py createsuperuser
```

6. Execute os testes:

```powershell
docker compose exec web pytest -v
```

Para validar primeiro no ambiente Python local, com o ambiente virtual ativado, execute:

```powershell
.\scripts\validar_local.ps1
```

O script verifica a existência das migrações, confere alterações pendentes nos modelos, aplica as migrações e executa os testes. Caso faltem migrações, execute antes `.\scripts\gerar_migracoes.ps1`.

7. Para encerrar:

```powershell
docker compose down
```

**Não use** `docker compose down -v` se quiser preservar os dados e arquivos.

## Migrações

As migrações devem estar versionadas no repositório. O serviço web executa `migrate` na inicialização; a imagem não gera migrações automaticamente.

Não altere nem recrie migrações já aplicadas em um banco com dados. Para mudanças nos modelos, gere novas migrações, revise os arquivos e versione-os no Git.

## E-mails

O `.env.example` usa backend de e-mail em console. Códigos de recuperação aparecerão nos logs do serviço `web`, não chegarão ao e-mail até configurar SMTP.

Para envio real, configure `EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend` e credenciais SMTP válidas.

## Recuperação de senha

O código de recuperação possui quatro dígitos.

O fluxo permite solicitar o código, verificá-lo e redefinir a senha. O código possui validade limitada e é armazenado de forma protegida.

## Certificados

O serviço `scheduler` executa `issue_certificates` aproximadamente a cada minuto. Para testar manualmente:

```powershell
docker compose exec web python manage.py issue_certificates
```

A atividade precisa estar encerrada, possuir sessões (carga horária calculável) e frequência marcada como presente. O PDF é armazenado em volume privado persistente, acessível apenas por endpoint autenticado. A validação do certificado é feita por endpoint autenticado; o QR Code direciona para essa validação.

## Frequência

O sistema permite registrar frequência no evento principal e em seus subeventos.

A exportação das listas é realizada em PDFs separados:

- Evento principal: `GET /api/v1/listas-frequencia/{event_id}/`
- Subevento: `GET /api/v1/listas-frequencia-atividades/{id}/`

O acesso é restrito ao organizador responsável ou administrador responsável pelo evento.

## Repositórios separados

Este repositório contém apenas o back-end. O React consome `/api/v1/`.

Consulte [docs/INTEGRACAO_REACT.md](docs/INTEGRACAO_REACT.md) para orientações de integração.

## Limitações e segurança

- A suíte automatizada foi executada no Docker com PostgreSQL: **104 testes aprovados**.
- A aprovação dos testes automatizados não substitui a validação manual dos fluxos e a integração completa com o frontend React.
- `DJANGO_DEBUG=1` é apenas para desenvolvimento; use `0`, HTTPS, hosts e origens permitidas explícitas em produção.
- O endpoint de recuperação envia código pelo provedor de e-mail configurado; proteja e monitore tentativas e envio de mensagens em produção.
- A publicação de arquivos de mídia privados deve ser controlada por proxy ou armazenamento seguro em produção.
- O agendador simples é adequado ao MVP local; ambientes com múltiplas réplicas exigem coordenação de tarefas.

## Revisão baseada no Figma

Consulte `docs/ALTERACOES_V2.md` para conhecer as alterações da revisão e orientações de atualização sem perda de dados.

Consulte `docs/DECISOES_FIGMA.md` para as diferenças entre as telas e a API.

A aplicação continua sendo **somente back-end**: as telas React não fazem parte deste repositório.

## Permissões do administrador (revisão 3)

O administrador possui permissões acumulativas: pode atuar como participante, como organizador e executar as operações administrativas.

Assim, pode se inscrever em eventos, gerenciar atividades dos eventos sob sua responsabilidade, registrar frequência nesses eventos e acessar seus próprios certificados.

A ação `POST /api/v1/administracao/usuarios/{id}/alterar-perfil/` permite promover um organizador a administrador ou rebaixá-lo a participante.

Antes do rebaixamento, todos os eventos futuros ou em andamento sob responsabilidade do organizador devem ser transferidos para outro organizador ou administrador aprovado e ativo.
