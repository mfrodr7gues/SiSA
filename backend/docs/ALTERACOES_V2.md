
# Entrega v2 — alterações e testes

## O que mudou

- Organização dos módulos Python, com indentação consistente, espaçamento e docstrings explicativas.
- Documentação OpenAPI do login e da recuperação de senha.
- `POST /api/v1/contas/verificar-codigo/` — recebe `email` e `code`.
- Código de recuperação de senha com quatro dígitos.
- `POST /api/v1/usuarios/alterar-senha/` — recebe `current_password` e `new_password`.
- `POST /api/v1/usuarios/alterar-email/` — recebe `current_password` e `new_email`.
- `GET /api/v1/listas-frequencia/{event_id}/` — exporta PDF de frequência do evento principal.
- `GET /api/v1/listas-frequencia-atividades/{id}/` — exporta PDF de frequência de um subevento.
- Campo opcional `cover` em subeventos, com migração correspondente.
- Administração deixa de listar inscrições individuais em `GET /registrations/`.
- `.dockerignore` exclui segredos e arquivos locais do contexto de build.
- Dockerfile executa a aplicação com usuário não privilegiado.
- Serviços `web` e `scheduler` utilizam a imagem revisada.

## Como atualizar sem apagar dados

1. **Faça backup do banco antes de substituir arquivos ou atualizar a aplicação:**

   ```powershell
   docker compose exec -T db pg_dump -U sisa -d sisa > backup-sisa.sql
   ```

   Ajuste o usuário e o nome do banco caso sejam diferentes no seu `.env`.

2. Copie o novo código para uma pasta separada, se desejar preservar a versão anterior.

3. Copie o arquivo `.env` atual para a nova pasta. Não compartilhe esse arquivo nem o inclua no Git.

4. Confira a configuração:

   ```powershell
   docker compose config
   ```

5. Construa e inicie os serviços:

   ```powershell
   docker compose up --build -d
   ```

6. Acesse `/api/docs/` na porta configurada e teste os fluxos.

**Migrações:** o Dockerfile exige que as migrações estejam versionadas no repositório. Elas não são geradas automaticamente durante o build. Para alterações nos modelos, gere as novas migrações com `scripts/gerar_migracoes.ps1`, revise os arquivos e inclua-os no Git antes de construir a imagem.

Não reutilize um banco de dados existente sem backup.

## Checklist de testes manuais

1. Cadastro de participante e organizador.
2. Login por e-mail e SIAPE; refresh e logout.
3. Recuperação: solicitar código, verificar, redefinir senha e fazer login.
4. Alterar senha com senha atual incorreta e correta.
5. Alterar e-mail para endereço duplicado e novo; testar login com o e-mail atualizado.
6. Aprovar e rejeitar solicitação de organizador.
7. Criar evento, subevento com banner e sessões; testar períodos e capacidades.
8. Inscrever, cancelar e reativar inscrição; testar conflitos de horários.
9. Marcar presença e ausência; baixar PDFs de frequência do evento e do subevento; testar permissões de acesso.
10. Emitir certificado após encerramento e verificar o QR Code.
11. Consultar painel e auditoria como administrador.
12. Testar promoção e rebaixamento de perfil e transferência de eventos.

## Revisão 3 — permissões acumulativas do administrador

- O administrador passa a poder executar as ações de participante e organizador, além das funções administrativas.
- Administradores podem realizar inscrições inclusive em eventos sob sua própria responsabilidade.
- Administradores podem gerenciar frequência e exportar listas de frequência dos eventos sob sua responsabilidade; organizadores continuam limitados aos próprios eventos.
- Administradores podem ser responsáveis por eventos.
- Foi adicionada a ação `POST /api/v1/administracao/usuarios/{id}/alterar-perfil/`, permitindo alterar o perfil de usuários com função de organizador ou administrador para `admin` ou `participant`.
- O rebaixamento para participante exige a transferência prévia dos eventos futuros ou em andamento para outro organizador ou administrador aprovado e ativo.
- O histórico de inscrições e certificados é preservado. Os identificadores institucionais são removidos do perfil rebaixado.
- Foram adicionados testes automatizados para promoção, rebaixamento, inscrição e frequência por administrador.

## Validação técnica

A suíte automatizada foi executada no ambiente Docker com PostgreSQL:

- **104 testes aprovados.**
- Nenhuma falha.
- Nenhum aviso reportado na execução.

Também foram verificados:

- `python manage.py check`: sem problemas identificados.
- Construção das imagens Docker dos serviços `web` e `scheduler`.
- Inicialização dos serviços após a reconstrução.

## Limitações desta revisão

Os testes automatizados validam o comportamento do backend, mas não substituem os testes manuais de integração com o frontend React.

A integração completa das telas e dos fluxos da aplicação ainda precisa ser validada pela equipe.
