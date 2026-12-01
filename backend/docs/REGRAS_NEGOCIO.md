
# Regras de negócio do SiSA — revisão de implementação

## Perfis e contas

- Participante pode inscrever-se em eventos e atividades e acessar os próprios certificados.
- Organizador também pode participar de eventos, mas não pode se inscrever no evento sob sua responsabilidade.
- Administrador acumula as funções de participante e organizador, além das funções administrativas.
- Administrador pode inscrever-se inclusive em eventos sob sua própria responsabilidade.
- Organizador e administrador gerenciam os eventos sob sua responsabilidade.
- O administrador pode executar operações administrativas globais autorizadas, mas isso não significa acesso irrestrito a todas as inscrições individuais.
- Contas são inativadas, não apagadas permanentemente.
- A alteração do e-mail principal só é concluída após confirmação de código enviado ao novo endereço. O código expira em 15 minutos e aceita no máximo cinco tentativas.
- A recuperação de senha utiliza código de quatro dígitos, com validade de 15 minutos, limite de cinco tentativas incorretas e intervalo de 60 segundos para reenvio.
- A inativação de organizador preserva seus eventos. Eventos futuros ou em andamento ficam com situação `pendente_responsavel` até a transferência para um responsável ativo. Novas inscrições ficam suspensas nesse período.

## Eventos e atividades

- Evento exige título, descrição, tipo, local, datas, período de inscrição, capacidade e imagem de capa.
- Um evento tem um responsável por vez.
- A transferência de responsabilidade é registrada em auditoria; os vínculos históricos devem ser preservados.
- O novo responsável deve ser organizador ou administrador aprovado e ativo.
- A exclusão de evento é lógica: o registro e suas inscrições, frequências e certificados permanecem.
- Administrador pode excluir logicamente eventos de outros responsáveis, inclusive encerrados, respeitando as regras de preservação do histórico.
- Eventos excluídos deixam de aparecer na listagem comum.
- Atividades utilizam o período de inscrição do evento principal e possuem capacidade própria, limitada à capacidade do evento.
- Sessões devem caber no período da atividade e não podem se sobrepor dentro da mesma atividade.
- A carga horária considera as sessões válidas dentro do período oficial e evita contagem duplicada de intervalos sobrepostos.

## Inscrições

- Cada participante pode ter uma inscrição por evento.
- A reativação preserva o registro e depende do prazo, da disponibilidade de vagas e da ausência de conflitos.
- O cancelamento da inscrição principal cancela as inscrições em atividades vinculadas.
- Inscrições canceladas e seus históricos devem ser preservados.
- O participante não pode se inscrever em atividades com horários conflitantes.
- Organizador e administrador podem realizar inscrições, respeitadas as regras de responsabilidade e as permissões do perfil.
- A listagem de inscrições respeita o escopo de acesso: o administrador consulta suas próprias inscrições e as inscrições dos eventos sob sua responsabilidade, sem acesso automático às inscrições individuais de eventos de outros organizadores.

## Frequência

- Frequência é registrada como Presente ou Ausente para o evento ou atividade.
- A frequência pode ser exportada em PDF, com arquivos separados para o evento principal e seus subeventos.
- Somente o responsável ativo pelo evento pode registrar frequência. Esse responsável pode ser organizador ou administrador.
- O registro exige confirmação explícita e é definitivo: a API não permite editar nem excluir frequência já lançada.

## Certificados

- A emissão é automatizada após o encerramento, condicionada à presença na atividade correspondente e à existência de carga horária válida.
- Certificados emitidos devem permanecer acessíveis ao participante mesmo que o organizador seja inativado ou o evento seja cancelado posteriormente.
- Os certificados possuem código único e QR Code.
- A validação de certificado exige autenticação, conforme decisão do projeto.

## Administração e auditoria

- Administração aprova solicitações de organizador, ativa e inativa contas, altera perfis, transfere responsabilidades e consulta auditoria.
- Inativar organizador não apaga seus eventos. Eventos futuros ou em andamento permanecem e precisam de novo responsável.
- Antes de alterar o perfil de um organizador ou administrador para participante, é necessário transferir os eventos futuros ou em andamento não cancelados.
- A alteração de perfil aceita usuários que atualmente tenham perfil de organizador ou administrador.
- A promoção para administrador preserva os identificadores institucionais.
- O rebaixamento para participante remove os identificadores institucionais, preservando inscrições, certificados, solicitações e históricos.
- O painel apresenta totais de usuários por perfil e situação, eventos por situação, inscrições, solicitações pendentes e certificados emitidos.
- Administradores podem exportar relatórios PDF gerais de usuários e eventos e um relatório detalhado por evento.
- Toda alteração administrativa relevante deve manter seu registro de auditoria.

## Validação da implementação

- Confirmação de alteração de e-mail implementada.
- Migrações iniciais versionadas e verificadas.
- `python manage.py check`: sem problemas identificados.
- Suíte automatizada executada no Docker com PostgreSQL: **104 testes aprovados**, sem falhas.
- A validação manual dos fluxos completos e a integração com o frontend React ainda precisam ser concluídas antes da entrega final.
