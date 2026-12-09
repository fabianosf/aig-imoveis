# AIG Imóveis

Site público e CRM imobiliário com React, Hono e PostgreSQL. O painel fica em `/admin`. O site público mantém as rotas de busca, favoritos, lançamentos, detalhes de imóvel e páginas institucionais.

## Instalação local

Requisitos: Node.js 22, npm e PostgreSQL 16. O Docker Compose pode subir apenas o banco para desenvolvimento.

```sh
cp .env.example .env
cp apps/api/.env.example apps/api/.env
```

Defina uma senha aleatória para o PostgreSQL no `.env` da raiz e repita-a na `DATABASE_URL` de `apps/api/.env`. Use caracteres hexadecimais ou codifique os caracteres especiais da senha para uma URL. Preencha `JWT_SECRET` com uma chave aleatória, por exemplo gerada por `openssl rand -hex 48`. Configure `ADMIN_EMAIL` e uma senha provisória única de pelo menos 12 caracteres e até 72 bytes.

```sh
docker compose up -d db
npm ci
npm run seed
npm run dev
```

Abra `http://localhost:5173` para o site e `http://localhost:5173/admin` para o painel. Altere a senha provisória no primeiro acesso. Se já houver um PostgreSQL local, aponte `DATABASE_URL` para ele e pule o primeiro comando.

## Publicação com Docker Compose

1. Para atualização, faça um backup do PostgreSQL e de `apps/api/uploads`. Preserve o volume do banco, o diretório de fotos e os arquivos de ambiente existentes. Use a senha já configurada no volume. Valide a atualização em homologação com uma cópia do banco.
2. Configure `.env` e `apps/api/.env` como na instalação local. Em `apps/api/.env`, use o endereço público HTTPS em `SITE_URL`. No Compose, a conexão usa as variáveis `PG*` do serviço. O diretório persistente de uploads é montado em `/data/uploads`.
3. Confira a configuração e suba a aplicação. As migrations são executadas na inicialização. Elas usam uma transação, trava no banco e registro em `aig_migrations`.

   ```sh
   docker compose --profile app config --quiet
   docker compose --profile app up -d --build
   docker compose logs --tail=100 app
   curl --fail http://127.0.0.1:3000/api/health
   ```

4. Em uma instalação nova, inicialize o site e crie o primeiro administrador. Em uma atualização, mantenha as páginas, contas e imóveis já cadastrados.

   ```sh
   docker compose exec app node --import tsx src/seed.ts
   ```

5. Configure o proxy reverso com HTTPS e encaminhe para `127.0.0.1:3000` ou para `APP_PORT` se alterada. No Nginx, use `client_max_body_size 9m`, encaminhe o `Host` original e sobrescreva `X-Forwarded-For` com o IP originário antes de habilitar `TRUST_PROXY=1`. As sessões de produção usam cookies Secure.
6. Confira a página inicial, a busca, uma ficha de imóvel já publicada, o formulário público, o login e os perfis administrador e corretor. Verifique o backup com `docker compose logs backup`.

O serviço de backup guarda dumps do PostgreSQL e arquivos de fotos em `./backups`, por sete dias. Copie o par de arquivos para armazenamento externo protegido. Para restaurar, pare o app, restaure o dump com `pg_restore` em um banco vazio, recupere as fotos em `apps/api/uploads` e suba a versão compatível com o backup.

Para publicar sem Docker, rode `npm ci`, `npm run build` e `npm start` sob um gerenciador de processos. Configure `NODE_ENV=production`, o PostgreSQL e o proxy HTTPS. A API serve o frontend compilado, sitemap, robots.txt e metadados.

### Catálogo legado e fotos

O ZIP inclui os recursos visuais AIG do repositório e os arquivos de metadados do catálogo antigo. Para manter um catálogo instalado, restaure o banco **e** os uploads. O inventário de fotos dos imóveis em `apps/api/uploads/imoveis` não estava no anexo nem no GitHub informado.

Em instalação nova, o seed padrão cria as páginas do site e o primeiro administrador. Para carregar os metadados do catálogo legado, use `SEED_LEGACY_CATALOG=1` e disponibilize as fotos autorizadas na pasta de uploads. O seed só publica novas fichas do catálogo quando há preço e pelo menos uma foto presente no disco. Confira disponibilidade e valores antes do uso com clientes. O seed preserva edições preexistentes. A migração SQLite histórica continua disponível em `npm run migrate-sqlite -w apps/api`.

## Uso do CRM

| Área | Operação |
|---|---|
| Dashboard e relatórios | Contagens, funil, consultas recebidas, atividades, imóveis mais procurados e desempenho por corretor |
| Imóveis e páginas | Cadastro, publicação, disponibilidade, filtros, proprietário, fotos, páginas públicas e SEO |
| Leads e contatos | Formulários públicos, cadastro interno, status, anotações, conversão para contato, atribuição a corretor e histórico |
| Oportunidades | Funil Kanban com arraste ou seletor de etapa, vínculo opcional com imóvel e histórico de alterações na auditoria |
| Agenda, visitas e tarefas | Data e horário, visão por dia, atrasos, conclusão, local da visita e vínculo opcional com imóvel |
| Corretores, proprietários e equipes | Cadastros, membros da equipe, contas individuais, ativação e troca de senha provisória |
| Financeiro | Receitas e despesas em reais com vencimento, liquidação, saldo realizado e vínculo opcional com oportunidade |
| Comissões | Base e taxa informadas ao registrar uma oportunidade ganha com corretor atribuído. Valor calculado em centavos e pagamento registrado separadamente |
| Documentos | PDFs de até 5 MB vinculados a contatos, com download autenticado |
| Configurações e auditoria | Dados do site, alteração de senha e registro de gravações com ator, data, operação e referência |

Administradores gerenciam o CRM completo, os dados do site e as contas de corretores. Corretores consultam imóveis e operam contatos, atividades, oportunidades, atendimentos e documentos do seu escopo. A associação a equipes organiza a operação. A atribuição direta do contato e dos registros relacionados define a visibilidade. Ao transferir um contato, ajuste as atividades e oportunidades que devem seguir para o novo corretor.

Os lembretes ficam na agenda. O financeiro mantém registros e comissões internas. Confira os lançamentos e pagamentos com o processo financeiro da imobiliária antes de baixá-los.

### Importação e exportação

Acesse **Gestão → Importação e exportação** como administrador. Baixe contatos, imóveis, leads e oportunidades em JSON. A importação aceita lotes de até 500 contatos ou imóveis, com até 8 MB por arquivo. Referências a corretores e proprietários precisam existir no banco de destino. As fotos são referências a URLs, e seus arquivos devem ser migrados separadamente. Exporte o banco e os uploads para um backup completo.

Exemplo de arquivo de contatos:

```json
{"resource":"contatos","items":[{"name":"Nome do contato","email":"contato@example.com","phone":"","brokerId":null}]}
```

Exemplo de arquivo de imóveis:

```json
{"resource":"imoveis","items":[{"ref":"AIG-1001","title":"Casa em Iguaba Grande","purpose":"venda","price":450000,"photos":[]}]}
```

O sistema ignora contatos repetidos por e-mail ou telefone normalizado e imóveis com referência existente. Novas fichas entram como rascunho. Valide os dados do eGO e converta-os para o formato JSON acima antes da carga.

### Integrações externas

- **WhatsApp Business.** O botão para abrir uma conversa usa o WhatsApp do operador. O envio oficial pela Meta Cloud API é uma operação separada e aparece para administradores. Configure `WHATSAPP_GRAPH_VERSION`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_TEMPLATE_NAME` e `WHATSAPP_TEMPLATE_LANGUAGE`. Use um número vinculado à conta WhatsApp Business, token com `whatsapp_business_messaging` e modelo aprovado sem variáveis. O operador confirma o consentimento do contato. O histórico registra o retorno da API e o ID quando a Meta aceita o pedido. Recebimento e entrega confirmada por webhook estão fora desta integração. [Documentação da Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/)
- **SMTP.** Para avisos de novos formulários do site, configure `SMTP_HOST`, `SMTP_PORT`, as credenciais do provedor quando exigidas, `SMTP_FROM` e `LEAD_NOTIFY_EMAIL`.
- **Webhook de leads.** `LEAD_WEBHOOK_URL` é opcional. Configure apenas um destinatário autorizado para receber os dados pessoais enviados pelo formulário.

## Testes

```sh
npm ci
npm run build
node --test apps/web/tests/whatsapp.test.mjs
```

Para os testes com PostgreSQL, crie dois bancos vazios e dedicados, por exemplo `aig_crm_test_core` e `aig_crm_test_release`. Exporte `PGHOST`, `PGPORT`, `PGUSER` e `PGPASSWORD` para o servidor de teste. Execute da raiz:

```sh
DATABASE_URL='' NODE_ENV=test JWT_SECRET=dev-secret-change-me PGDATABASE=aig_crm_test_core node --import tsx --test apps/api/tests/crm.test.ts
DATABASE_URL='' NODE_ENV=test JWT_SECRET=dev-secret-change-me PGDATABASE=aig_crm_test_release node --import tsx --test apps/api/tests/release.test.ts
```

Use bancos novos a cada execução. Os testes gravam dados e a suíte de atualização cria uma estrutura legada antes de aplicar as migrations.
