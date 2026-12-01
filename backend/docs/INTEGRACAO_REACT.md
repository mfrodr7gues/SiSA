
# Integração React ↔ API SiSA

## Endereços da API

Base local com Django `runserver`:

`http://localhost:8000/api/v1/`

Base local com Docker:

`http://localhost:8003/api/v1/`

Os caminhos são em português, mantendo os termos `login` e `logout`.

## Autenticação e conta

| Método | Caminho | Finalidade |
|---|---|---|
| POST | `/contas/cadastro/` | Criar conta participante e, opcionalmente, solicitar perfil de organizador |
| POST | `/contas/login/` | Autenticar por e-mail ou SIAPE conforme o perfil |
| POST | `/contas/atualizar-token/` | Renovar token de acesso |
| POST | `/contas/logout/` | Invalidar token de atualização |
| POST | `/contas/recuperacao-senha/` | Solicitar código de recuperação |
| POST | `/contas/verificar-codigo/` | Verificar código de recuperação |
| POST | `/contas/redefinir-senha/` | Redefinir senha com código válido |
| GET, PUT, PATCH | `/usuarios/meu-perfil/` | Consultar ou atualizar o próprio perfil |
| POST | `/usuarios/alterar-senha/` | Alterar senha autenticado |
| POST | `/usuarios/alterar-email/` | Solicitar alteração do e-mail |
| POST | `/usuarios/confirmar-email/` | Confirmar código e concluir alteração do e-mail |

O login retorna `access`, `refresh` e `user`. Nas rotas privadas, enviar:

`Authorization: Bearer <access>`

Não exponha tokens em logs, URLs ou commits. Em produção, use HTTPS.

Exemplo de cadastro:

```json
{
  "full_name": "Nome do participante",
  "email": "participante@exemplo.com",
  "password": "Senha-forte-123!",
  "request_organizer": false
}
```

Exemplo de login:

```json
{
  "identifier": "participante@exemplo.com",
  "password": "Senha-forte-123!"
}
```

Participantes e administradores utilizam e-mail; organizadores utilizam SIAPE.

Na alteração de e-mail, `POST /usuarios/alterar-email/` recebe `current_password` e `new_email`. A confirmação posterior recebe `code` em `POST /usuarios/confirmar-email/`.

O código de recuperação possui quatro dígitos e validade de 15 minutos.

## Eventos e atividades

| Método | Caminho | Finalidade |
|---|---|---|
| GET, POST | `/eventos/` | Listar e criar eventos |
| GET, PUT, PATCH, DELETE | `/eventos/{id}/` | Consultar, editar ou excluir logicamente evento |
| POST | `/eventos/{id}/cancelar/` | Cancelar evento |
| GET, POST | `/atividades/` | Listar e criar atividades vinculadas a eventos |
| GET, PUT, PATCH, DELETE | `/atividades/{id}/` | Consultar, editar ou excluir atividade |
| GET, POST, PUT, PATCH, DELETE | `/sessoes-eventos/` e `/sessoes-eventos/{id}/` | Consultar e gerenciar sessões de evento |
| GET, POST, PUT, PATCH, DELETE | `/sessoes-atividades/` e `/sessoes-atividades/{id}/` | Consultar e gerenciar sessões de atividade |

Para enviar ou editar imagem de capa, utilizar `multipart/form-data`.

Os campos do evento incluem:

- `title`
- `description`
- `event_type`
- `location`
- `starts_at`
- `ends_at`
- `registration_opens_at`
- `registration_closes_at`
- `capacity`
- `cover`
- `organizer`

Datas devem ser enviadas em formato ISO 8601.

Filtros de eventos disponíveis: `search`, `type` e `status`.

Valores de status:

- `inscricoes_abertas`
- `em_breve`
- `em_andamento`
- `encerrado`
- `cancelado`
- `pendente_responsavel`
- `excluido`

Eventos com responsável inativo aparecem como `pendente_responsavel` e não aceitam novas inscrições até a transferência.

O administrador pode incluir eventos excluídos logicamente com `?incluir_excluidos=true`, conforme as permissões da rota.

## Inscrições

O corpo de `POST /inscricoes/realizar-inscricao/` é:

```json
{
  "event": "<uuid-do-evento>"
}
```

Para inscrição em atividade, `POST /inscricoes/{id}/atividades/` recebe:

```json
{
  "subevent": "<uuid-da-atividade>"
}
```

| Método | Caminho | Finalidade |
|---|---|---|
| GET | `/inscricoes/` | Consultar inscrições permitidas ao perfil |
| GET | `/inscricoes/minhas/` | Consultar as próprias inscrições |
| POST | `/inscricoes/realizar-inscricao/` | Inscrever-se em evento |
| POST | `/inscricoes/{id}/cancelar/` | Cancelar própria inscrição |
| POST | `/inscricoes/{id}/reativar/` | Reativar inscrição dentro do prazo e com vaga |
| POST | `/inscricoes/{id}/atividades/` | Inscrever-se em atividade |
| GET | `/inscricoes/{id}/historico/` | Consultar histórico permitido |
| POST | `/inscricoes-atividades/{id}/cancelar/` | Cancelar inscrição em atividade |

Regras de consulta:

- Participante consulta apenas as próprias inscrições.
- Organizador consulta as próprias inscrições e as inscrições dos eventos sob sua responsabilidade.
- Administrador também consulta as próprias inscrições e as inscrições dos eventos sob sua responsabilidade.
- O administrador não recebe acesso automático às inscrições de eventos de outros organizadores por essa listagem. Os relatórios administrativos são rotas separadas.

## Frequência e certificados

| Método | Caminho | Finalidade |
|---|---|---|
| GET, POST | `/frequencias-eventos/` | Consultar e registrar frequência do evento |
| GET, POST | `/frequencias-atividades/` | Consultar e registrar frequência de atividade |
| GET | `/listas-frequencia/{event_id}/` | Exportar frequência geral do evento em PDF |
| GET | `/listas-frequencia-atividades/{id}/` | Exportar frequência de uma atividade em PDF |
| GET | `/certificados/meus/` | Consultar certificados próprios |
| GET | `/certificados/{id}/baixar/` | Baixar certificado |
| GET | `/certificados/validar/{codigo}/` | Validar certificado |

A frequência fica definitiva após o primeiro registro. Somente o responsável ativo pelo evento, organizador ou administrador, pode registrá-la.

O corpo utiliza `registration` ou `subevent_registration`, `present` com valor booleano `true` ou `false` e `confirmar: true`.

A tela deve solicitar confirmação explícita ao responsável antes de enviar a requisição. Sem essa confirmação, o backend não grava a frequência.

Os PDFs do evento principal e dos subeventos são exportados separadamente.

## Administração

| Método | Caminho | Finalidade |
|---|---|---|
| GET | `/administracao/painel/` | Indicadores administrativos |
| GET | `/administracao/usuarios/` | Listar usuários |
| POST | `/administracao/usuarios/{id}/ativar/` | Ativar conta |
| POST | `/administracao/usuarios/{id}/inativar/` | Inativar conta |
| POST | `/administracao/usuarios/{id}/alterar-perfil/` | Alterar perfil de organizador ou administrador |
| POST | `/administracao/usuarios/{id}/revogar-perfil-organizador/` | Revogar perfil de organizador |
| GET | `/administracao/solicitacoes-organizador/` | Listar solicitações |
| POST | `/administracao/solicitacoes-organizador/{id}/aprovar/` | Aprovar solicitação |
| POST | `/administracao/solicitacoes-organizador/{id}/rejeitar/` | Rejeitar solicitação |
| PATCH | `/administracao/eventos/{id}/responsavel/` | Transferir responsabilidade |
| GET | `/administracao/registros-auditoria/` | Consultar auditoria |
| GET | `/administracao/relatorios/participantes/` | Baixar relatório geral de usuários/participantes em PDF |
| GET | `/administracao/relatorios/eventos/` | Baixar relatório geral de eventos em PDF |
| GET | `/administracao/relatorios/eventos/{id}/` | Baixar relatório detalhado de evento em PDF |

O corpo de `POST /administracao/usuarios/{id}/alterar-perfil/` recebe:

Promover para administrador:

```json
{
  "role": "admin"
}
```

Rebaixar para participante:

```json
{
  "role": "participant"
}
```

A alteração aceita usuários que atualmente tenham perfil de organizador ou administrador.

Antes de concluir a alteração, todos os eventos futuros ou em andamento não cancelados sob responsabilidade do usuário precisam ser transferidos.

A transferência utiliza:

`PATCH /administracao/eventos/{id}/responsavel/`

Exemplo de corpo:

```json
{
  "organizer": "<uuid-do-novo-responsavel>"
}
```

O novo responsável precisa ser organizador ou administrador aprovado e ativo.

## Permissões acumulativas do administrador

O administrador possui permissões de participante e organizador, além das funções administrativas.

Isso significa que pode:

- Consultar eventos e realizar inscrições, inclusive nos eventos sob sua própria responsabilidade.
- Consultar seus próprios certificados.
- Criar e gerenciar eventos sob sua responsabilidade.
- Gerenciar subeventos e sessões desses eventos.
- Registrar e exportar frequência dos eventos sob sua responsabilidade.
- Executar operações administrativas permitidas pelo sistema.

A autorização definitiva permanece no backend. O frontend deve atualizar os dados do usuário autenticado após qualquer alteração de perfil.

## Erros e documentação

Principais códigos HTTP:

- `400`: dados inválidos ou regra de negócio não atendida.
- `401`: usuário não autenticado.
- `403`: acesso proibido.
- `404`: registro inexistente.
- `429`: limite de requisições excedido.

O formato usual é `{ "detail": "..." }` ou uma estrutura de erros por campo.

## Documentação interativa

Com `runserver`:

- Swagger: http://localhost:8000/api/docs/
- Schema OpenAPI: http://localhost:8000/api/schema/

Com Docker:

- Swagger: http://localhost:8003/api/docs/
- Schema OpenAPI: http://localhost:8003/api/schema/

## Estado da validação

A suíte automatizada do backend foi executada no Docker com PostgreSQL:

- **104 testes aprovados.**
- Nenhuma falha.

A integração manual das telas e dos fluxos completos com o frontend React ainda precisa ser validada pela equipe.
