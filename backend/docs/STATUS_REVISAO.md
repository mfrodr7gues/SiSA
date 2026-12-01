
# Status da revisão do SiSA

## Funcionalidades implementadas

- Recuperação de senha com código de quatro dígitos, validade de 15 minutos, limite de cinco tentativas incorretas e intervalo de 60 segundos para reenvio.
- Alteração de e-mail com código enviado ao novo endereço; a alteração só é efetivada após confirmação.
- Inativação de organizador preserva seus eventos. Eventos futuros ou em andamento recebem a situação `pendente_responsavel` e ficam sem novas inscrições até a transferência.
- Alteração de perfil de organizador ou administrador exige transferência prévia dos eventos futuros ou em andamento não cancelados.
- Transferência de eventos exige que o novo responsável seja organizador ou administrador aprovado e ativo.
- Administrador possui permissões acumulativas de participante e organizador, além das funções administrativas.
- Exclusão lógica de evento preserva o registro e seus relacionamentos históricos.
- Frequência exige confirmação explícita no envio e não pode ser editada nem excluída após o primeiro lançamento.
- Exportação de frequência em PDFs separados para eventos principais e subeventos.
- Validação de certificado exige autenticação; QR Code utiliza a rota em português.
- Painel administrativo com totais de usuários, eventos, inscrições, solicitações pendentes e certificados.
- Três relatórios administrativos em PDF: participantes/usuários, eventos e detalhe de evento.
- Listagens e históricos de inscrições respeitam as permissões e o escopo de acesso.
- Compose publica PostgreSQL apenas em `127.0.0.1:5433` para uso local do pgAdmin.
- Documentação de integração React, regras de negócio e roteiro de validação atualizados.

## Verificações realizadas

- Compilação sintática dos arquivos Python: aprovada.
- `python manage.py check`: sem problemas identificados.
- Arquivo `compose.yaml`: configuração utilizada na execução dos serviços.
- Migrações iniciais dos aplicativos versionadas e presentes na cópia de trabalho.
- Dockerfile verifica a existência das migrações antes de construir a imagem.
- Imagens dos serviços `web` e `scheduler` construídas com sucesso.
- Serviços `web` e `scheduler` recriados e iniciados.
- Aplicação executada com PostgreSQL no Docker.
- Suíte completa de testes automatizados: **104 testes aprovados**, sem falhas.

## Infraestrutura Docker

- PostgreSQL 16 Alpine.
- Python 3.12 Slim.
- Aplicação executada com usuário não privilegiado.
- Serviço web disponibilizado em `127.0.0.1:8003`.
- PostgreSQL disponibilizado em `127.0.0.1:5433` para acesso local.
- Volumes persistentes para banco de dados, mídia, arquivos de certificados e arquivos estáticos.
- Serviço `scheduler` executa periodicamente a emissão de certificados pendentes.

## Antes da entrega

- Executar testes manuais dos principais fluxos pela documentação Swagger.
- Validar a integração entre os endpoints e as telas do frontend React.
- Conferir os fluxos completos de cadastro, login, recuperação de senha e alteração de e-mail.
- Validar permissões de participante, organizador e administrador.
- Testar inscrições, cancelamentos, reativações e conflitos de horários.
- Conferir registro e exportação de frequência para eventos e subeventos.
- Testar emissão, acesso e validação de certificados.
- Revisar as configurações reais de SMTP e segurança para o ambiente de implantação.

## Revisão adicional — carga horária e administrador inicial

- O cálculo da carga horária limita as sessões ao período oficial da atividade e une intervalos sobrepostos, evitando contagem duplicada.
- Foram adicionados testes para sessões sobrepostas e fora do período.
- O comando `createsuperuser` solicita o nome completo e cria o primeiro administrador com perfil administrativo.
- Dockerfile não gera migrações durante o build; exige os arquivos iniciais versionados para evitar esquemas diferentes entre imagens.
- Foi criado `scripts/gerar_migracoes.ps1` para gerar e conferir migrações no ambiente com Django instalado.

## Resultado da revisão

O backend passou pela suíte automatizada completa em ambiente Docker com PostgreSQL: **104 testes aprovados**.

A validação automatizada não substitui os testes manuais dos fluxos completos nem a integração com o frontend React. Essas etapas permanecem necessárias antes da entrega final do sistema.
