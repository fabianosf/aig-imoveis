# AIG Imóveis — site + painel

Reescrita do site aigimoveis.com.br (hoje no Ego Real Estate) com código e banco de dados próprios.

- **apps/api**: TypeScript, Hono, Drizzle ORM, PostgreSQL (Docker), Zod
- **apps/web**: React 18, Vite, Tailwind CSS 4, componentes no padrão shadcn/ui, React Router, TanStack Query

## Rodar em desenvolvimento

Use Node.js 22+ e Docker.

```bash
npm install
cp apps/api/.env.example apps/api/.env   # edite JWT_SECRET (openssl rand -hex 48), ADMIN_EMAIL, ADMIN_PASSWORD
docker compose up -d db                  # PostgreSQL 16 em localhost:5434 (banco/usuário "aig")
npm run seed                             # cria admin, 14 páginas e os imóveis importados
npm run dev                              # site: http://localhost:5173  |  painel: /admin
```

A senha do Postgres (desenvolvimento e produção) é `aig@2026`; vem de `POSTGRES_PASSWORD` no `docker-compose.yml`. Para trocar, defina a variável antes do primeiro `up` (o volume guarda a senha original) e ajuste `DATABASE_URL`.
Na `DATABASE_URL`, `@` vira `%40`. Dados antigos em SQLite (`apps/api/data/aig.db`) podem ser copiados com `npm run migrate-sqlite -w apps/api`.

## Produção (Docker)

```bash
# apps/api/.env: NODE_ENV é forçado para production; defina SITE_URL, JWT_SECRET, ADMIN_*
docker compose --profile app up -d --build   # app em http://localhost:3000 (APP_PORT muda a porta)
docker compose --profile app run --rm app npx tsx src/seed.ts   # só em banco novo: cria admin, páginas e imóveis
```

- Banco: volume Docker `pgdata`. Fotos: pasta `apps/api/uploads` (montada no contêiner).
- O serviço `backup` faz diariamente um dump do banco e um arquivo das fotos em `./backups`, com retenção de 7 dias. Ele sobe com `docker compose --profile app up -d --build`; confira falhas com `docker compose logs backup`.
- Os backups ficam no próprio servidor e não protegem contra sua perda. Copie-os também para um armazenamento externo seguro. Para restaurar, pare o app, restaure o dump em um banco vazio com `pg_restore` e recupere o arquivo de fotos em `apps/api/uploads`.
- Coloque um proxy com HTTPS (Caddy, Nginx ou o da hospedagem) na frente da porta 3000.
- `/api/health` serve para monitoramento.
- Avisos de contato por e-mail: preencha `SMTP_*` e `LEAD_NOTIFY_EMAIL` no `.env` (opcional).

A API serve o front compilado e injeta título, descrição, Open Graph e JSON-LD de cada página/imóvel no HTML
(bom para o Google sem precisar de SSR completo). Também publica `/sitemap.xml` e `/robots.txt`.

O painel é independente: **não há sincronização com o eGO ou outro CRM**. Alterações feitas em um sistema não aparecem automaticamente no outro.

O acesso ao painel é pelo link "Área restrita" no rodapé (ou `/admin`). A senha pode ser trocada em Configurações.

## O que o dono edita sozinho (painel /admin)

| Área | O que faz |
|---|---|
| Imóveis | criar, editar, publicar/despublicar, fotos (upload e ordem), destaque e lançamento |
| Páginas | criar páginas novas (ex.: Nova São Pedro) **duplicando** outra, editar blocos (banner, texto e imagem, lista de imóveis, formulário, chamada), SEO e menu |
| Contatos | todos os formulários do site viram leads, com status, anotações e botão de WhatsApp |
| CRM | clientes, corretores, proprietários, histórico de atendimentos, agenda, funil e relatórios |
| Configurações | telefone, WhatsApp, endereço, horário, mapa, redes sociais |

No CRM, o administrador cadastra corretores e cria seus acessos individuais. Corretores só veem clientes
atribuídos a eles e negociações e tarefas que também estejam atribuídas a eles; podem consultar, mas não
editar ou publicar imóveis. Clientes sem corretor ficam visíveis somente para administradores. Ao transferir
um cliente, o administrador também deve atualizar o corretor responsável pelas tarefas e negociações existentes.
Contas existentes precisam trocar a senha no primeiro acesso após a atualização; corretores também precisam
trocar a senha provisória criada ou redefinida pelo administrador. Senhas têm no mínimo 12 caracteres e
no máximo 72 bytes. Sessões antigas deixam de funcionar após a atualização ou redefinição da senha.
Na área de Contatos, use **Cadastrar no CRM** para vincular um contato existente a um cliente sem duplicá-lo
ao repetir a ação. Os dados originais do contato continuam disponíveis na área de Contatos.
O cadastro de clientes verifica duplicidades por e-mail ou telefone normalizado. Atendimentos, tarefas e
negociações são vinculados a um cliente; ao escolher um corretor, ele deve ser o responsável pelo cliente.
As tarefas e visitas indicam datas e atrasos no painel, mas não enviam notificações. Negociações podem ser
vinculadas a um imóvel pelo código exibido no painel de imóveis. Imóveis reservados ou vendidos continuam
publicados quando essa opção está marcada, com indicação de disponibilidade no site. Os cadastros do CRM
não são sincronizados com outros sistemas. A migração SQLite é bloqueada se já houver dados no CRM.

Para testar a API do CRM, crie um banco PostgreSQL vazio e dedicado com nome iniciado por `aig_crm_test_`,
configure `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` e `PGDATABASE` para esse banco e execute:

```bash
DATABASE_URL='' NODE_ENV=test JWT_SECRET=dev-secret-change-me npx tsx --test apps/api/tests/crm.test.ts
```

O teste grava dados no banco informado; não use o banco da aplicação.

## URLs preservadas do site antigo

`/detalhes-do-imovel/<slug>/<código>`, `/busca-de-imoveis`, `/venda`, `/imoveis`, `/imoveis/<cidade|tipo>`,
`/favoritos`, `/lancamentos`, `/lancamentosaig/...`, `/quem-somos`, `/contatos`, `/busco-imovel`,
`/captacao-do-imovel`, `/recrutamento`, `/cidades-atendidas` e as páginas de cidade.

## Pendências conhecidas

1. **Dados dos imóveis**: `script_aig/scrape_properties.py` coletou do site antigo preço, descrição, bairro e **foto principal** de 612 dos 634 imóveis (fotos em `apps/api/uploads/imoveis`, ~105 MB depois de `npm run optimize-photos -w apps/api`, que limita a 1600px e recomprime em JPEG). O `npm run seed` aplica esses dados e publica os imóveis que têm foto e preço; os 22 restantes ficam como rascunho. O site antigo só expõe a foto principal no HTML: a galeria completa, quartos/área etc. precisam ser cadastrados no painel (ou exportados do eGO). O seed nunca sobrescreve campos já editados.
2. Idiomas (CA/EN/ES/PT-PT) do site antigo **não** foram recriados.
3. O aviso de lead por e-mail depende de SMTP configurado (há também o gancho `LEAD_WEBHOOK_URL`).
4. A política de cookies é texto provisório e precisa de revisão.

Para criar uma página de bairro, duplique uma página de cidade e atualize o nome, URL, textos, filtros de cidade e bairro no bloco de imóveis e o endereço do link "ver todos". Cadastre o mesmo nome de bairro nos imóveis. A imagem da fachada nas páginas iniciais pode ser substituída no bloco de texto do painel. O seed não sobrescreve páginas já editadas.
