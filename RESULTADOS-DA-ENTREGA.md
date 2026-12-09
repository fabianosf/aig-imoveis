# Validação da entrega AIG Imóveis

**Data** · 8 de dezembro de 2026  
**Ambiente** · Node.js 22.23.5, PostgreSQL 16.16 e Chromium headless

| Verificação | Resultado |
|---|---|
| Instalação e compilação | `npm ci` e `npm run build` concluídos. TypeScript verificou frontend e API e Vite gerou o bundle de produção. |
| Fluxo original do CRM | Passou. Cobertura de autenticação, troca obrigatória de senha, clientes, corretores, tarefas, oportunidades e isolamento entre corretores. |
| Fluxo integrado da entrega | Passou. Banco legado, reaplicação das migrations, página e imóvel públicos, leads públicos e internos, equipes, importação e exportação, Kanban, visitas, financeiro, comissões, PDFs privados, auditoria e proteção de origem. |
| WhatsApp | Dois testes de normalização de telefone passaram. A API recusa o envio enquanto faltam credenciais. |
| Navegador | Passou. Página inicial e marca AIG, login, troca de senha, equipe, lançamento financeiro, criação e conversão de lead, mudança de etapa e auditoria em tela móvel. |
| Dependências | `npm audit` retornou zero alertas na verificação desta entrega após atualizar as dependências sinalizadas. |
| Docker | O YAML e o script de backup passaram na verificação de sintaxe. A compilação e a inicialização da API foram testadas com a mesma versão principal de Node.js e PostgreSQL declarada no Docker. A execução em contêiner não foi testada neste ambiente. |

## Material de origem

A base editada foi o código-fonte do ZIP recebido. Os quatro recursos visuais públicos do anexo coincidem byte a byte com o repositório AIG Imóveis, revisão `98a94860b6cbd7f214b1fedba849acaa3749dc7c`. O repositório consultado não contém capturas do eGO nem o diretório de fotos do catálogo. O projeto usa a identidade AIG e mantém o catálogo existente quando implantado com o banco e os uploads originais.

## Validação dependente do ambiente de publicação

- Configure e teste os serviços externos com credenciais reais. No WhatsApp, o envio usa modelo aprovado pela Meta. O resultado aceito pelo provedor não confirma entrega ao destinatário.
- Em homologação, restaure banco e uploads de produção em conjunto antes da atualização. Verifique a exibição das fotos, faça o teste ponta a ponta com HTTPS e execute a configuração do Compose.
- O pacote inclui fonte, lockfile, migrations, testes, exemplos de configuração e documentação. A compilação é reproduzível com o lockfile. A entrega não altera o repositório remoto nem publica a aplicação.
