# MEMBRANA

Plataforma web para jogar RPG de mesa de horror investigativo (**Ordem Paranormal II · Livro de Regras da Mesa v1.1**) com um grupo de amigos. Reúne fichas, mesa ao vivo com mapa, tokens, props, breu, névoa, pontos de interesse, pistas, dados (virtuais e físicos), combate, chat, trilha sonora, dossiê do caso e Escudo do mestre num único aplicativo.

## Pilha tecnológica

- **Frontend:** React 19, TypeScript, Vite, React Router, Konva (mapa e camadas) e Web Audio API.
- **Backend:** Node 26 (execução direta de TypeScript), Fastify, Socket.IO, Drizzle ORM, SQLite (modo WAL), `sharp` (processamento de imagens) e Argon2id.
- **Compartilhado:** pacote `shared/` com motor de regras puro (100% coberto por testes), permissões e contratos Zod.
- **Qualidade e testes:** Vitest (unitários, integração e cobertura), Playwright (E2E em desktop `1440×900` e celular `390×844`), ESLint, Stylelint e Prettier.
- **Produção:** VPS Ubuntu LTS, `systemd`, Caddy (HTTPS automático + WebSocket) e backup diário via `rclone`.

## Como rodar localmente

Pré-requisitos: **Node 26** (veja [`.nvmrc`](.nvmrc)) e **pnpm** (gerenciado via Corepack / campo `packageManager`). No PowerShell do Windows com scripts bloqueados, use `pnpm.cmd` no lugar de `pnpm`.

```bash
# 1. Instalar dependências
pnpm install

# 2. Criar o arquivo de configuração local do servidor (nunca vai para o Git)
cp server/.env.example server/.env
# Windows PowerShell: copy server\.env.example server\.env

# 3. Gerar e preencher SESSION_SECRET em server/.env:
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

# 4. Criar o banco SQLite (data/membrana.db), aplicar migrações e semear Ordem Paranormal II
pnpm db:migrate

# 5. Subir client (http://localhost:5173) e servidor (http://localhost:3000)
pnpm dev
```

Endereços úteis no desenvolvimento:

- `http://localhost:5173` — aplicativo (crie uma conta em `/criar-conta` para começar).
- `http://localhost:3000/health` — retorna `{ "ok": true, "versao": "…" }` quando a API está de pé.
- `http://localhost:5173/dev/componentes` — catálogo vivo de tokens, componentes e estados (só no `pnpm dev`).

Veja [`server/.env.example`](server/.env.example) para variáveis opcionais (Discord OAuth, SMTP para confirmação/recuperação de senha e Sentry).

## Estrutura de pastas

```text
membrana-rpg/
  client/        React + Vite (telas, palco Konva da mesa, áudio e componentes em src/ui/)
  server/        Fastify + Socket.IO + Drizzle/SQLite (rotas HTTP, sala ao vivo, migrações)
  shared/        Motor de regras OP2 v1.1, permissões e schemas Zod compartilhados
  e2e/           Testes ponta a ponta do Playwright (jogador e investigação em desktop/celular, mestre)
  deploy/        Scripts de provisionamento do VPS, systemd, Caddy, backup e restauração
  design/        Fontes das telas (*.dc.html), tokens, HTMLs estáticos e PNGs
  docs/          Documentação de produto, arquitetura, regras, design, servidor e validação
  data/          Banco membrana.db e pasta uploads/ (gerados em runtime; fora do Git)
```

## Como testar e verificar

Os mesmos comandos que o CI (`.github/workflows/ci.yml`) executa em toda PR:

```bash
pnpm lint            # ESLint (com checagem de tipos) + Stylelint (reprova cores fora de tokens.css)
pnpm format:check    # Prettier
pnpm typecheck       # TypeScript em shared, server, client e e2e
pnpm test            # Suíte Vitest (shared, server e client)
pnpm test:coverage   # Vitest com exigência de 100% de cobertura nas regras e ficha
pnpm build           # Build de produção do client (necessário antes do E2E)
pnpm test:e2e        # Playwright (desktop 1440×900 e celular 390×844)
```

> Na primeira vez rodando Playwright localmente, instale o Chromium com `pnpm exec playwright install chromium`.

### Banco de dados e migrações

Após alterar [`server/src/db/schema.ts`](server/src/db/schema.ts), gere a migração Drizzle e versione-a no Git (nunca altere o SQLite à mão):

```bash
pnpm db:generate
pnpm db:migrate
```

## Como publicar

O passo a passo completo — da preparação do VPS Ubuntu com Caddy e `systemd` ao comando de deploy (`sudo membrana-deploy`), backup diário no Google Drive e teste de restauração — está em [`docs/servidor.md`](docs/servidor.md), com os scripts em [`deploy/`](deploy/).

## Documentação

- [Arquitetura técnica](docs/arquitetura-tecnica.md) — pilha, estrutura do código, mesa ao vivo, modelo de dados (schema atual), segurança, hospedagem e testes.
- [Produto e funcionalidades](docs/produto-e-funcionalidades.md) — visão do produto, requisitos `RF-01` a `RF-93` com status real, ator, critério de aceite e matriz de permissões.
- [Conferência requisito por requisito](docs/conferencia-requisitos.md) — relatório de verificação final de cada RF e leitura cruzada dos documentos.
- [Regras do jogo](docs/regras-do-jogo.md) — regras de Ordem Paranormal II v1.1 implementadas pelo motor, com exemplos executados automaticamente pela suíte de testes.
- [Guia do design](docs/guia-do-design.md) — tokens, regras de cor, catálogo de componentes (`/dev/componentes`), acessibilidade e limitações conhecidas.
- [Servidor](docs/servidor.md) — provisionamento do VPS, deploy, backup, restauração e monitoramento.
- [Validação no celular](docs/validacao-celular.md) — roteiro de testes de desempenho, toque e queda de rede em 390 px.

## Canvas das telas (`design/`)

- [`design/fonte/`](design/fonte/) — arquivos-fonte das telas (`*.dc.html`), `lm.css` e `canvas.json`.
- [`design/index.html`](design/index.html) — índice navegável das telas estáticas geradas em [`design/telas/`](design/telas/).
- [`design/png/`](design/png/) — capturas de tela para consulta e issues.

Após alterar algo em `design/fonte/`, regenere o índice e os PNGs:

```powershell
powershell -ExecutionPolicy Bypass -File design/gerar.ps1 -Png
```
