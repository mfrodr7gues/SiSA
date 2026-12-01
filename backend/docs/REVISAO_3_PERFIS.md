
# Revisão 3 — permissões e perfis do SiSA

## Matriz de permissões

| Funcionalidade | Participante | Organizador | Administrador |
|---|---:|---:|---:|
| Consultar eventos | Sim | Sim | Sim |
| Inscrever-se em eventos | Sim | Sim, exceto no próprio evento | Sim, inclusive no evento sob sua responsabilidade |
| Consultar os próprios certificados | Sim | Sim | Sim |
| Criar e gerenciar eventos | Não | Eventos sob sua responsabilidade | Eventos sob sua responsabilidade |
| Gerenciar subeventos e sessões | Não | Eventos sob sua responsabilidade | Eventos sob sua responsabilidade |
| Consultar inscrições | Próprias | Próprias e dos eventos sob sua responsabilidade | Visão administrativa global |
| Registrar frequência | Não | Eventos sob sua responsabilidade | Eventos sob sua responsabilidade |
| Exportar lista de frequência | Não | Eventos sob sua responsabilidade | Eventos sob sua responsabilidade |
| Gerenciar usuários e perfis | Não | Não | Sim |
| Aprovar organizadores | Não | Não | Sim |
| Consultar auditoria e indicadores | Não | Não | Sim |

## Alteração de perfil

Endpoint: `POST /api/v1/administracao/usuarios/{id}/alterar-perfil/`

Promover um organizador a administrador:

```json
{"role": "admin"}
```

Rebaixar um organizador ou administrador a participante:

```json
{"role": "participant"}
```

A operação aceita usuários que atualmente tenham perfil `organizer` ou `admin`.

Antes da alteração de perfil, o administrador precisa transferir todos os eventos futuros ou em andamento não cancelados do usuário para outro organizador ou administrador aprovado e ativo.

A API informa os IDs dos eventos que ainda precisam ser transferidos. Enquanto houver eventos pendentes de transferência, a alteração de perfil não deve ser concluída.

A promoção preserva SIAPE e e-mail institucional. O rebaixamento remove esses identificadores, mas preserva inscrições, certificados, solicitações e históricos existentes.

Toda alteração gera registro de auditoria.

## Importante para integração

A interface deve tratar o perfil administrativo como um conjunto de permissões acumuladas, não como uma área isolada.

O administrador também pode atuar como participante e organizador, inclusive realizando inscrições em eventos sob sua própria responsabilidade.

A autorização definitiva permanece no backend. Após uma mudança de perfil, o frontend deve atualizar os dados do usuário autenticado e refletir as novas permissões.
