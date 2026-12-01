
# SiSA — Figma x API (revisão do MVP)

Referência visual: `SiSA.pdf` (37 páginas). Regras: `Documento de requisitos - SiSA.pdf`.

## Alterações nesta versão

| Páginas | Necessidade visual | Solução |
|---|---|---|
| 2–3 | Login com e-mail/SIAPE | Schema Swagger explicita `identifier` e `password`; resposta JWT documentada |
| 4–7 | Recuperar, verificar código e trocar senha | Verificação de código de quatro dígitos e redefinição de senha implementadas |
| 17, 34 | Alterar e-mail e senha | Endpoints autenticados que exigem senha atual |
| 26 | Banner da atividade | Campo opcional `cover` em subevento |
| 31, 35 | Baixar lista de frequência | PDFs separados para o evento principal e seus subeventos, com acesso restrito ao responsável |

## Pontos para integração com React

- **Eventos (páginas 25–26):** o backend utiliza capacidade, tipo e período de inscrições. A equipe React precisa contemplar esses campos nos formulários ou definir uma etapa adicional.
- **Atividades (página 26):** a capacidade precisa ser informada. As sessões detalhadas podem ser cadastradas após a criação da atividade.
- **Recuperação de senha (página 5):** o código possui quatro dígitos, conforme a implementação atual. A quantidade de campos do Figma está alinhada com o backend.
- **Excluir conta (páginas 17 e 34):** a exclusão permanente não foi implementada, pois pode comprometer o histórico de inscrições e certificados. A política de retenção precisa ser definida antes de implementar essa funcionalidade.
- **Frequência (página 24):** o backend permite registrar presença e ausência e exportar PDFs do evento principal e dos subeventos. A integração das interações da tela com esses endpoints ainda precisa ser validada.
- **Certificados (página 29):** emissão automatizada, PDF e QR Code estão implementados no backend. A integração visual e o fluxo completo no React precisam ser validados.
- **Aprovação de organizadores (página 18):** o perfil apresenta biografia, mas o backend não exige esse campo para aprovar uma solicitação.

## Exportação de frequência

Os PDFs são disponibilizados por endpoints distintos:

- Evento principal: `GET /api/v1/listas-frequencia/{event_id}/`
- Subevento: `GET /api/v1/listas-frequencia-atividades/{id}/`

O acesso exige usuário ativo com perfil de organizador ou administrador responsável pelo evento.

## Validação

- `python manage.py check`: sem problemas identificados.
- Suíte automatizada executada no Docker com PostgreSQL: **104 testes aprovados**, sem falhas.
- A integração manual com o frontend React ainda precisa ser validada. Os testes automatizados do backend não substituem essa etapa.
