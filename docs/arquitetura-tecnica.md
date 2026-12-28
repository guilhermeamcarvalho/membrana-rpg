# Arquitetura técnica

Atualizado em 04/12/2026 (até a migração `0032_capa_e_tipo_do_caso.sql`) · @Guilherme

## Visão geral

A MEMBRANA roda como um único processo Node com banco SQLite num servidor pequeno, feito para um grupo de amigos jogar RPG de mesa online em **Ordem Paranormal II** (Livro de Regras da Mesa v1.2).

Premissas:

- **Grupo:** de 4 a 8 pessoas, uma ou duas campanhas ativas, uma sessão por vez.
- **Custo:** de zero a poucos dólares por mês de hospedagem.
- **Time:** uma pessoa desenvolvendo nas horas livres.

Objetivos:

- **Jogar de verdade:** mesa com mapa, tokens, props, breu, névoa, pistas, dados (virtuais e físicos), combate e ficha funcionando bem no dia da sessão.
- **Código simples:** fácil de entender e mudar, sem serviços que ninguém precisa.
- **Portfólio:** boas práticas onde elas custam pouco, como regras testadas em 100% de cobertura, projeção por papel no servidor e testes E2E no Playwright.

O canvas das telas em [`design/`](../design/) e a página `/dev/componentes` são a referência visual; os detalhes estão no [Guia do design](guia-do-design.md).

## Requisitos

O que importa é a mesa funcionar bem no dia do jogo e o mestre poder esconder coisas de verdade. Escala e alta disponibilidade ficam de fora.

### Funcionais

O catálogo completo (`RF-01` a `RF-93`), com status real e critérios de aceite, está em [Produto e funcionalidades](produto-e-funcionalidades.md) e na [Conferência requisito por requisito](conferencia-requisitos.md). Os pontos que mais pesam na arquitetura são:

- **Mesa ao vivo:** tokens que cada jogador move, props, breu desenhado pelo mestre, névoa visual (global e por área), salas com notas, combate com ordem de iniciativa, dados (virtuais e físicos) e chat.
- **Pistas e pontos de interesse:** marcadores no mapa, atalhos entre mapas (`destino_map_id`), envio ao inventário do jogador, apresentação ao grupo e desafios de acesso.
- **Mestre:** guia de cena na mesa e Escudo do mestre editável, ligados às mesmas tabelas de salas, pontos de interesse e pistas.
- **Personagens:** página própria (`Personagens`) onde personagens podem existir fora de um caso (`characters.campaign_id` nulo) e cada membro escolhe qual personagem usa por campanha (`memberships.character_id`).
- **Mídia:** mapas, props, tokens, fotos e músicas enviados pelo grupo, além de bibliotecas prontas.
- **Trilha sonora:** o mestre toca e todos ouvem, cada um no próprio volume.
- **Sistema:** Ordem Paranormal II (`tipo = 'op2'`) completo.

### Não funcionais

| Requisito | Meta |
| --- | --- |
| Latência da mesa | Movimento aparece para os outros em menos de 200 ms |
| Disponibilidade | No ar nos dias de jogo; manutenção fora desses horários é aceitável |
| Usuários | Até 10 contas e até 8 pessoas conectadas ao mesmo tempo |
| Uploads | Mapas até 20 MB; tokens, fotos e props até 5 MB; músicas até 15 MB |
| Segredos do mestre | Nunca enviados ao navegador de um jogador |
| Dados | Backup diário; no pior caso perde-se um dia |
| Custo | De zero a poucos dólares por mês |

## Arquitetura

Tudo roda num só processo Node: ele entrega as telas (build estático do Vite em `client/dist`), responde à API REST (`/api/*`) e mantém a mesa ao vivo (Socket.IO), com o banco SQLite e os uploads no disco do mesmo servidor.

```text
Navegador (React + Konva) ──HTTPS / WSS──▶ Caddy ──▶ Node (Fastify + Socket.IO)
                                                       ├── SQLite (WAL) · data/membrana.db
                                                       ├── Uploads      · data/uploads/
                                                       └── Backup diário (rclone → Google Drive)
```

A mesa ao vivo é a peça central: é ela que valida cada ação e esconde o que o mestre não revelou.

- **Navegador → Caddy → Node:** HTTPS para páginas e API; WebSocket (Socket.IO) para a mesa. O Caddy emite e renova o certificado Let's Encrypt sozinho.
- **Node → SQLite:** tudo o que é oficial num arquivo só (`data/membrana.db`), sem servidor de banco separado.
- **Node → pasta de uploads:** mapas, props, tokens, fotos e músicas em `data/uploads/`, com imagens convertidas para WebP na hora do envio.
- **Trilha sonora:** o servidor só manda o comando (`audio.changed` com faixa, volume e horário de início); cada navegador toca o áudio por conta própria.
- **Backup:** timer do systemd (`membrana-backup.timer`) copia o banco com `.backup` e sincroniza os uploads todo dia para fora do servidor.
- **Regras compartilhadas:** o mesmo código em `shared/` roda na ficha e no servidor, então os dois nunca discordam.

## Estrutura do código

Um monorepo com três pacotes (`pnpm workspaces`), além dos testes ponta a ponta, scripts de deploy e design:

```text
membrana-rpg/
  client/                React 19 + Vite + TypeScript (PWA)
    src/app/             AppLayout (barra comum), rotas lazy (/entrar, /, /casos, /personagens, /campanhas/:id/mesa, /escudo, /arquivo, /perfil)
    src/pages/           Central, Casos (dossiê), NovoCaso, Personagens, Criar, Ficha, Mesa, Escudo, Arquivo, Perfil, Convite, acesso, dev/Componentes
    src/mesa/            palco Konva (mapa, grade, props, salas, breu, névoa, POIs, pistas, tokens), painéis, áudio (Web Audio + faixas)
    src/ui/              componentes base e tokens (client/src/styles/tokens.css)
  server/                Node 26 + Fastify + Socket.IO + Drizzle
    src/http/            rotas: auth (e-mail, Discord, confirmação, recuperação), campanhas (dossiê, escudo, notificações, registro, resumo, sessões), convites, personagens, itens, perfil, uploads
    src/mesa/            salas Socket.IO, estado em memória, projeção por papel, persistência
    src/db/              schema.ts, migrações Drizzle (0000..0032), seed.ts
    src/e2e.ts           servidor em processo único para os testes Playwright
  shared/                código isomórfico compartilhado entre client e server
    src/regras/op2/      Ordem Paranormal II v1.2 (testes, passos, críticos, perfis, ocupações, criação, desafios, investigação, combate, evolução, paranormal)
    src/schemas/         contratos Zod (mesa, ficha-op2, teste-op2, campanha, convite, dossiê, escudo, itens, personagem)
    src/mesa/            projeção por papel, breu, pistas, bibliotecas prontas, trilha
    src/permissoes.ts    regras de permissão usadas por rotas HTTP e Socket.IO
  e2e/                   Playwright (jornada do jogador e de investigação em desktop/celular, jornada do mestre + isolamento do Escudo)
  deploy/                scripts de provisionamento VPS, systemd, Caddyfile, backup e restauração
  design/                telas-fonte (*.dc.html), tokens, HTMLs gerados e PNGs
  docs/                  documentação do projeto
  data/                  membrana.db e uploads/ (fora do Git)
```

## Motor de regras

As regras são funções puras em `shared/src/regras/op2/`: a ficha mostra a prévia na hora e o servidor roda a mesma função para dar a palavra final. A cobertura de testes em `shared/src/regras/**/*.ts` e `shared/src/schemas/ficha-op2.ts` é mantida em **100%** no CI.

```ts
export function resolverTeste(
  entrada: { atributo: Dado; pericia: Dado; extras: Dado[]; dt: number | null },
  rng: () => number, // no servidor, crypto; nos testes, semente fixa
): ResultadoDoTeste {
  // rola até 4 dados, soma os 3 maiores,
  // detecta sucesso crítico (2+ dados contados iguais ≥ 6) e falha crítica (todos em 1),
  // devolve total, RA, RB e o veredito
}
```

- **Dados rolados no servidor:** a ficha mostra a prévia, mas o resultado oficial vem do servidor (`test.resolve`) e entra no registro da sessão.
- **Dados virtuais / Dados físicos:** o seletor da ficha e da mesa usa os rótulos **Dados virtuais** e **Dados físicos** (`modoDados`). No modo físico, o cliente envia `test.report` com os valores rolados (ou o veredito com soma/RA/RB quando aplicável, mais o `d8`/`d4` de falha crítica) e o servidor aplica exatamente as mesmas regras e consequências.
- **Ficha validada:** guardada como JSON com `versao` e validada por schema Zod na entrada e na saída.
- **Habilidades como dados:** habilidades como **Gambiarra** (`+d4` em Máquinas ou Tecnologia, sem custo de PV, conforme Ordem Paranormal 2 v1.2) são declaradas como modificadores estruturados, não como casos especiais na tela.
- **Documentação testada:** os exemplos numéricos de [Regras do jogo](regras-do-jogo.md) são lidos e executados automaticamente por `server/src/exemplos-das-regras.test.ts`.

## Mesa ao vivo

Cada campanha é uma sala do Socket.IO. O servidor guarda o estado da mesa em memória, valida cada ação com Zod (`validarComando`) e envia a cada pessoa só o que o papel dela permite ver.

### Caminho de uma ação

1. O jogador arrasta o token; a tela já reflete o movimento e envia `token.move`.
2. O servidor confere se ele é o dono do token (ou o mestre), se o destino não está sob o breu e — durante o combate — se respeita o limite de movimento do turno (6 quadrados).
3. Se válido, atualiza o estado em memória, incrementa o número de sequência (`seq`) e grava eventos relevantes em `session_log`.
4. Projeta e envia o evento para cada socket conectado na sala conforme o papel (`projetarPara`).
5. Se recusado, só o autor recebe `{ ok: false, motivo }` pelo ack e o cliente desfaz o movimento.
6. Até 1 segundo após a última mudança, o estado é persistido no SQLite (`table_states` e tabelas do mapa ativo).

### O que cada um recebe

Segredo escondido só no navegador não é segredo. A função `projetarPara` (`shared/src/mesa/projecao.ts`) filtra o estado inicial (`mesa.estado`) e cada evento antes de emitir no Socket.IO:

| Dado | Mestre | Jogador |
| --- | --- | --- |
| Tokens ocultos, e tokens e props sob o breu | Recebe | Não recebe |
| Formas do breu | Recebe | Recebe, para desenhar o preto |
| Névoa (cena inteira e áreas) | Recebe | Recebe igual (só visual; não esconde nada) |
| Salas e notas secretas das salas | Recebe | Nunca recebe |
| Pontos de interesse (`pois`) | Recebe completo (incluindo DTs, `contextoMestre` e `destinoMapaId`) | Recebe sem `contextoMestre`, sem `destinoMapaId` e sem DTs; informações não descobertas vão como tarja |
| Passagens entre cenas (`passagens`) | Recebe completas (destino, chegada, se leva o grupo, se está escondida e quem atravessa) | Recebe só as que não estão escondidas nem sob o breu, com nome, desenho, posição (ou a área desenhada) e quem atravessa; nunca o destino nem a chegada |
| Pedidos para atravessar uma passagem | Recebe todos | Recebe só os próprios |
| Pistas ocultas no mapa | Recebe | Não recebe |
| Nota do mestre de uma pista (`notaMestre`) | Recebe | Nunca recebe |
| Pistas no inventário (`clue_holders`) | Recebe todas | Só as próprias e as já apresentadas |
| Props (imagens sobre o mapa) | Recebe | Recebe os fora do breu; só o mestre altera |
| Faixa tocando e horário de início | Recebe | Recebe; o volume individual é de cada um |
| Guia de cena e Escudo do mestre (`gm_notes`) | Recebe | Nunca recebe (HTTP `403` e ausente no Socket.IO) |
| Pedido de teste em grupo (`pedidoDeTeste` com DT) | Recebe | Não recebe a DT |
| Rolagens secretas e sussurros | Recebe | Só o destinatário (e quem rolou) |

A imagem do mapa vai inteira ao navegador, então para um cômodo realmente secreto o mestre usa outro mapa e vincula a troca (ou ativa o mapa quando o grupo entrar).

### Rodadas só no combate

Na migração `0021`, a coluna `campaigns.rodadas` foi removida: fora do combate, a investigação é livre (sem turno nem contagem de rodadas). Quando o mestre inicia um combate (`combat.start`), o estado de combate (`combate` em `table_states`) controla a ordem de iniciativa (`Físico + Percepção`), a rodada atual, o índice do turno e o que o participante da vez já gastou no turno (1 ação importante e movimento de 6 quadrados).

### Detalhes operacionais

- **Reconexão:** ao reconectar, o servidor envia o `mesa.estado` completo projetado para aquela pessoa.
- **Arrasto:** `token.drag` e `prop.drag` são transmitidos durante o movimento sem gravação no banco; só a posição final (`token.move` / `prop.update`) vira evento persistido.
- **Reinício do servidor:** ao subir, o servidor recarrega o último estado salvo de cada campanha a partir de `table_states` e das tabelas relacionais.
- **Trilha sonora:** `audio.changed` leva faixa, volume da mesa e `iniciadaEm` no relógio do servidor; se o navegador bloquear autoplay, a barra da mesa exibe o aviso para ativar o som.
- **Pista apresentada:** apresentar mantém a pista no inventário de quem a tinha, registra o evento em `session_log` e a libera para todo o grupo.

## Comandos e eventos da mesa

Todos os comandos enviados pelo cliente (`cmd`) e eventos enviados pelo servidor (`evt`) têm contrato Zod em `shared/src/schemas/mesa.ts`:

| Grupo de comandos | Eventos emitidos | Quem pode | Quem recebe |
| --- | --- | --- | --- |
| `token.move`, `token.drag`, `token.create`, `token.update`, `token.delete`, `token.gather` | `token.moved`, `token.dragging`, `token.changed` | Dono (mover / imagem e tamanho) ou mestre (tudo) | Quem vê o token |
| `prop.create`, `prop.update`, `prop.delete`, `prop.drag` | `prop.changed`, `prop.dragging` | Mestre | Todos (fora do breu) |
| `darkness.add`, `darkness.reveal`, `darkness.remove` | `darkness.changed` | Mestre | Todos (jogador recebe só as formas) |
| `mist.set`, `mist.addArea`, `mist.updateArea`, `mist.removeArea` | `mist.changed`, `mist.areasChanged` | Mestre | Todos |
| `map.activate`, `map.grid` | `map.activated`, `map.gridChanged` | Mestre | Todos |
| `room.create`, `room.update`, `room.delete` | `room.changed` | Mestre | Só o mestre |
| `poi.create`, `poi.update`, `poi.delete` | `poi.changed` | Mestre | Projetado por papel |
| `portal.create`, `portal.update`, `portal.delete`, `portal.enter` | `portal.changed`; ao atravessar, `map.activated` (+ `mesa.estado`) e os tokens do grupo na chegada | Mestre (criar, mudar, apagar e atravessar qualquer uma); jogador atravessa só a passagem livre que vê | Todos; o jogador não recebe a passagem escondida nem sob o breu, e da que recebe vê só nome, desenho, posição e acesso (nunca o destino) |
| `portal.request`, `portal.resolveRequest` | `portal.requestsChanged`; aceitar atravessa (como `portal.enter`), recusar manda um `chat.message` só para quem pediu | Jogador pede na passagem de pedir que vê; mestre aceita ou recusa | Mestre vê todos os pedidos; o jogador, só os dele |
| `portal.lock`, `portal.unlock`, `portal.force` | `portal.changed`; `portal.lockChanged` (vai para o registro) quando a tranca abre ou emperra; o arrombar também `test.resolved` e `character.changed` | Mestre sorteia a senha, abre com a chave ou reinicia; jogador destranca ou arromba a passagem que vê. Trancada, ninguém atravessa nem pede (nem o mestre, antes da chave) | Todos que veem a passagem; o jogador recebe a tranca sem a senha, a DT e a PA |
| `poi.investigate` | `poi.infoRevealed`, `poi.changed` | Jogador / mestre | Conforme descoberta |
| `clue.create`, `clue.update`, `clue.delete` | `clue.changed` | Mestre | Mestre; jogador só se visível |
| `clue.send`, `clue.revoke`, `clue.take`, `clue.present` | `clue.received`, `clue.revoked`, `clue.presented` | Mestre (`send`/`revoke`), jogador (`take`/`present`) | Mestre e dono, ou todos (`presented`) |
| `dice.roll` | `dice.rolled` | Todos | Todos, ou só autor e mestre se secreta |
| `test.resolve`, `test.report`, `test.judge` | `test.resolved`, `test.judged`, `character.changed` | Dono da ficha / mestre (`judge` só mestre) | Todos (veredito/DT só para o mestre) |
| `group.requestTest`, `group.adjustPd` | `group.testRequested`, `character.changed` | Mestre | Todos (sem DT para jogador) |
| `audio.play`, `audio.stop`, `audio.volume` | `audio.changed` | Mestre | Todos |
| `chat.send` | `chat.message` | Todos (narração só mestre) | Todos, ou só destinatário e mestre no sussurro |
| `combat.start`, `combat.end`, `combat.nextTurn`, `combat.prevTurn`, `combat.finishTurn`, `combat.addParticipant`, `combat.removeParticipant`, `combat.updateParticipant`, `combat.reorder` | `combat.updated`, `combat.started`, `combat.roundChanged`, `combat.ended` | Mestre; jogador apenas `combat.finishTurn` na própria vez | Todos (ocultando participantes ocultos) |
| `combat.applyDamage`, `combat.applyHeal`, `combat.undoDamage` | `combat.updated`, `combat.vitalsChanged`, `combat.vitalsUndone` (+ `character.changed` quando o participante tem ficha) | Mestre | Todos (o jogador vê PV/PD do próprio personagem; dos outros e das ameaças, só o estado qualitativo, sem `aplicado` nem os ajustes desfazíveis) |
| `combat.deathSave`, `combat.stabilize` | `combat.updated`, `combat.vitalsChanged` (efeitos `sucessoDeMorte`, `falhaDeMorte`, `estabilizou`, `morreu`; o Vigor gera também `test.resolved`) | Dono de quem está morrendo, na vez dele, ou o mestre (`stabilize` e o Vigor anotado sem dados: só o mestre) | Todos (as marcas `morrendo` e `morto` são públicas) |
| `combat.setMode`, `combat.attackDeclare`, `combat.attackReact`, `combat.attackApply`, `combat.attackCancel` | `combat.updated`, `combat.attackResolved` (+ `test.resolved`/`test.judged`/`character.changed` das rolagens de personagem e `combat.vitalsChanged` quando o dano entra) | Mestre (modo, aplicar, descartar e ataques de NPC); jogador ataca com o próprio personagem na vez dele e reage quando é o alvo | Todos; o jogador recebe o ataque pendente só na fase da reação e o resultado sem a proteção da ameaça, nunca a ficha dela. A declaração e a reação podem gastar Ímpeto e até 2 habilidades na rolagem (`impeto`, `habilidades`), conferidos na hora; cada reação com teste soma em `reacoes` do alvo, sem limite (regra "quando provocada"), zerado quando a vez dele começa. Nada rola sozinho: os dados vêm do modal de rolagem de quem rola, em `dados` (`valores`, o d8/d4 da falha crítica e a `origem`: `app` quando o Rolar sorteou, `mao` quando foram digitados); a declaração e a reação que rola os exigem e o servidor só confere e aplica a regra (a ameaça rola os dados do Escudo, sem falha crítica); os dados do ataque esperam a reação no estado, fora da projeção do jogador; no registro do teste, `app` vira a origem `virtual` e `mao` a `fisico`. O combate guarda o `ultimoAtaque` (os dados de cada lado, o desfecho, o dano e o estado: `sem-dano`, `esperando`, `aplicado` com o `valorAplicado`, `nao-aplicado` ou `descartado`) para o cartão do resultado; sai quando outro ataque é declarado e vai ao jogador pela mesma regra do `combat.attackResolved` |
| `combat.ongoingApply`, `combat.ongoingDismiss` (e a virada de rodada, `combat.updateParticipant` com `duracoes`) | `combat.updated`, `combat.conditionsChanged` (+ `combat.vitalsChanged` do dano de fim de rodada) | Mestre | Todos veem as condições e a `duracoes` de cada uma; a fila `danoContinuo` só o mestre. Condições vivas (#237), com a automação ligada (no manual são só etiquetas): a condição nova ganha a duração do livro (Exposto até o fim da próxima rodada, Surpreendido até o primeiro ataque ou o fim da rodada, Paralisado até a próxima vez), ou a que o mestre mandar em `duracoes` (`manual`, `rodadas` com `ateRodada`); no fim da rodada, primeiro Sangrando (1 PV) e Em chamas (d6, rolado pelo servidor) ferem (no automático na hora, com Desfazer; no assistido, ficam em `danoContinuo` até o mestre aplicar ou dispensar, e a fila some na virada seguinte), depois saem as condições vencidas; Paralisado leva a ação importante no começo da vez; Surpreendido sai depois do primeiro ataque sofrido; qualquer cura de PV estanca o Sangrando. No turno do jogador, Agarrado não se move, Inconsciente não age nem anda e Lento faz só a ação importante ou o movimento. Nas rolagens (teste da mesa, ataque e reação), as condições de quem rola tiram passos (`penalidades` no pedido; Abalado no dado de Emoção, o resto no da perícia; Cego −2 passos nos ataques; tiro em alvo Caído −1 passo) e aparecem nos `efeitos` do teste e nas `penalidades` da rolagem do ataque; só o mestre deixa alguma de fora com `ignorarCondicoes` |
| `ritual.cast` | `ritual.performed` (+ `combat.vitalsChanged`/`character.changed` do PD) | Jogador com o próprio personagem / mestre | Todos. Só ritual da lista `rituais` da ficha e com o NEX do círculo; custa o círculo em PD (+1 sem kit de componentes, + o extra da forma ampliada) e, em combate, a ação importante. O efeito é narrado pelo mestre: não há teste |
| `board.ping` | `board.pinged` | Todos; com `puxarCamera`, só o mestre (leva a câmera de todos até o ponto, com o pulso destacado) | Todos |
| `session.start`, `session.end` | `session.started`, `session.ended` | Mestre | Todos |
| `scene.recap`, `scene.judgeRecap`, `scene.share`, `scene.reset` | `scene.changed`, `test.resolved`, `character.changed`, `chat.message` | Jogador (`recap`, `share`); mestre (`judgeRecap`, `reset`) | Todos (o jogador recebe só os próprios pedidos de Recapitular; veredito/DT só para o mestre) |

## Modelo de dados

O schema oficial fica em `server/src/db/schema.ts` (Drizzle + SQLite em modo WAL com `foreign_keys = ON`). Até a migração `0032_capa_e_tipo_do_caso.sql`, o banco possui **28 tabelas**:

```mermaid
erDiagram
  USERS ||--o{ IDENTITIES : entra_por
  USERS ||--o{ SESSIONS : mantem
  USERS ||--o{ EMAIL_TOKENS : confirma
  USERS ||--o{ PASSWORD_RESETS : recupera
  USERS ||--o{ MEMBERSHIPS : participa
  USERS ||--o{ CHARACTERS : controla
  USERS ||--o{ GM_ITEMS : cadastra
  GAME_SYSTEMS ||--o{ CAMPAIGNS : regras
  GAME_SYSTEMS ||--o{ CHARACTERS : sistema
  CAMPAIGNS ||--o{ MEMBERSHIPS : tem
  CAMPAIGNS ||--o{ INVITES : convida
  INVITES ||--o{ MEMBERSHIPS : ocupa_vaga
  CHARACTERS ||--o{ MEMBERSHIPS : em_uso
  CAMPAIGNS ||--o{ CHARACTERS : vincula_opcional
  CAMPAIGNS ||--o{ MAPS : usa
  MAPS ||--o{ TOKENS : posiciona
  CHARACTERS ||--o{ TOKENS : representa
  MAPS ||--o{ PROPS : decora
  MAPS ||--o{ ROOMS : divide
  MAPS ||--o{ POIS : marca
  ROOMS ||--o{ POIS : agrupa
  POIS ||--o{ POI_DISCOVERIES : revela
  POIS ||--o{ POI_CHALLENGES : desafio
  MAPS ||--o{ CLUES : esconde
  CLUES ||--o{ CLUE_HOLDERS : entregue
  CHARACTERS ||--o{ CLUE_HOLDERS : guarda
  CAMPAIGNS ||--o{ TRACKS : trilha
  CAMPAIGNS ||--|| TABLE_STATES : estado_mesa
  CAMPAIGNS ||--o{ SESSION_LOG : registra
  CAMPAIGNS ||--|| GM_NOTES : escudo
  CAMPAIGNS ||--o{ SESSION_DIARY : diario
  CAMPAIGNS ||--o{ CASE_OBJECTIVES : objetivos
  CAMPAIGNS ||--|| CLUE_BOARDS : quadro
  CHARACTERS ||--o{ TEST_LOG : historico
```

### Resumo das tabelas (`server/src/db/schema.ts`)

| Domínio | Tabelas e colunas-chave |
| --- | --- |
| **Contas e acesso** | `users` (`id`, `nome`, `email`, `email_confirmado_em`, `itens_prontos_recebidos`, `preferencias` JSON, `admin`, `bloqueado_em`, `ultimo_acesso_em`), `identities` (`user_id`, `provedor` `'email'\|'discord'`, `id_externo`, `senha_hash`), `email_tokens`, `password_resets` (`usado_em`, validade 30 min), `sessions` (`id` SHA-256 do cookie, `expira_em`, `manter`) |
| **Sistema e casos** | `game_systems` (apenas Ordem Paranormal II, `tipo = 'op2'`, migração `0025`, com `config` JSON de dados, atributos, perícias, recursos e DT padrão), `campaigns` (`id`, `system_id`, `numero` único, `nome`, `gancho`, `capa` e `tipo_de_personagens` (`0032`, RF-04), `proxima_sessao`, `tom`, `formato`, `nivel_inicial`, `dados_fisicos`, `fichas_visiveis`, `agenda` JSON, `encerrado_em`, `criado_por` — sem as colunas `rodadas`, removida na migração `0021`, e `dt_padrao`, removida na `0028`: a DT é do mestre em cada teste), `invites` (`codigo`, `vagas`, `usados`, `expira_em`), `memberships` (`campaign_id`, `user_id`, `papel`, `character_id` personagem em uso no caso, `invite_id`, `entrou_em`) |
| **Personagens** | `characters` (`id`, `owner_id`, `campaign_id` **nulo** enquanto o personagem está só na lista do dono, `system_id`, `ficha` JSON, `foto`, `token_img`), `test_log` (histórico de testes feitos pela ficha, com `origem` `'virtual'\|'fisico'`) |
| **Mapa e cena** | `maps` (`imagem`, `largura`, `altura`, `grade` JSON, `breu` JSON, `nevoa_areas` JSON, `ativo` com índice único parcial `maps_um_ativo`), `tokens` (`character_id` opcional, `nome`, `imagem`, `x`, `y`, `tamanho`, `oculto`), `props` (`imagem`, `x`, `y`, `tamanho`, `rotacao`, `travado`, `ordem`), `rooms` (`nome`, `area` JSON, `notas_mestre`), `pois` (`room_id`, `numero`, `nome`, `descricao`, `x`, `y`, `pericias` JSON, `informacoes` JSON com a perícia e a DT de cada informação (`0029`), `desafio` JSON com a tranca configurada pelo mestre (`0030`), `contexto_mestre`, `destino_map_id`, `oculto` escondido dos jogadores (`0031`)), `poi_discoveries`, `poi_challenges`, `map_portals` (passagens entre cenas: `destino_map_id`, `rotulo`, `icone`, `x`, `y`, `area` JSON (`0036`), chegada `destino_x`/`destino_y`, `trazer_grupo`, `oculto`, `acesso`, e a tranca `tranca` JSON com `estado_tranca` JSON (`0037`)) |
| **Pistas e itens** | `clues` (`map_id`, `titulo`, `texto`, `imagem`, `tamanho`, `nota_mestre`, `x`, `y`, `visivel`, `manter_visivel`, `descoberta`), `clue_holders` (`clue_id`, `character_id`, `apresentada`, `em`), `gm_items` (catálogo pessoal de itens do mestre, entregue às fichas de qualquer caso dele; `dados` e `estrutura` em JSON: ações, cargas, passivo e maldição, copiados inteiros para o item da ficha) |
| **Áudio, mesa e dossiê** | `tracks` (músicas MP3/OGG/WAV do caso), `table_states` (`campaign_id`, `estado` JSON com combate/trilha/névoa/sessão, `seq`), `session_log` (`campaign_id`, `seq`, `tipo`, `dados` JSON), `gm_notes` (Escudo e guia de cena, só o mestre), `session_diary` (`nota` privada por autor e `resumo` publicado pelo mestre), `case_objectives` (objetivos do caso), `clue_boards` (quadro de pistas com posições, barbantes e notas) |

- **Modo WAL ligado:** leituras e escritas não se bloqueiam, e o backup pode copiar o banco com o app rodando.
- **Migrações:** geradas com `pnpm db:generate` (Drizzle) e versionadas em `server/src/db/migrations/`; o banco nunca é alterado à mão.

## Uploads de mapa, prop, token, foto, capa e música

1. O navegador envia o arquivo por `@fastify/multipart` com limite de **20 MB** para mapas, **5 MB** para props, tokens, pistas, fotos e capas de caso e **15 MB** para músicas.
2. O servidor valida o papel: só o mestre envia mapas, props, fotos de pistas, a capa do caso e músicas; cada jogador envia foto e token do próprio personagem.
3. O `sharp` valida que é uma imagem real, remove metadados (EXIF/GPS) e converte para WebP (`256 × 256 px` em tokens, até `1600 px` no lado maior em pistas e capas, até `4096 px` em mapas).
4. O arquivo é salvo em `data/uploads/` com o hash SHA-256 do conteúdo no nome.
5. A entrega valida se o usuário pertence à campanha (ou é dono do personagem), com cache longo no navegador e suporte a `Range` para músicas MP3/OGG/WAV. A capa do caso é a única exceção pública: `GET /api/convites/:codigo/capa` entrega só a capa do caso daquele código, sem login (quem recebe o convite ainda não é do caso) e com o mesmo limite de 30 consultas por minuto por IP da consulta do convite.
6. Trocar ou tirar uma imagem (e excluir o caso) apaga o arquivo antigo do disco quando nada mais o usa (`apagarSeLivre`, que também confere `campaigns.capa`).

## Login, permissões e segurança

- **Login (decisão de 19/11/2026):** duas formas na mesma conta, ligadas via `identities`:
  - **E-mail e senha:** hash Argon2id, senha mínima de 10 caracteres, limite de tentativas por IP e por e-mail; confirmação de e-mail opcional quando `SMTP_URL` está configurado; recuperação de senha via link de uso único válido por 30 minutos (`password_resets`, rota `/redefinir-senha`) quando há SMTP — sem SMTP, o administrador gera uma senha provisória na página `/admin` (ou pelo script `reset-senha`, no servidor).
  - **Discord (OAuth):** habilitado quando `DISCORD_CLIENT_ID` e `DISCORD_CLIENT_SECRET` estão definidos; pode ser vinculado depois pelo Perfil.
- **Sessão:** cookie `httpOnly`, `Secure` (em produção) e `SameSite=Lax`, com o SHA-256 salvo em `sessions`; validado também na conexão do Socket.IO.
- **Convites:** código de uso limitado (`/c/:codigo` ou digitado em `/convite`), que adiciona a pessoa ao caso como jogadora.
- **Permissões num lugar só:** `shared/src/permissoes.ts` centraliza as regras usadas tanto nas rotas HTTP quanto na mesa.
- **Segurança do servidor:** SSH apenas por chave, firewall UFW (portas 22, 80 e 443), atualizações automáticas de segurança, app rodando como usuário `membrana` sem privilégios.

**Propriedade intelectual:** Ordem Paranormal pertence a terceiros. O uso privado entre amigos tem risco baixo; publicar comercialmente exigiria licença.

## Hospedagem, deploy e backup

Decidido em 19/11/2026: **VPS pequeno com Ubuntu LTS**, onde o app roda como serviço do `systemd` (`membrana.service`) atrás do **Caddy** (HTTPS automático e proxy WebSocket). O passo a passo completo está em [Servidor](servidor.md) e os scripts em [`deploy/`](../deploy/).

- **Deploy (`sudo membrana-deploy`):** busca o código, instala dependências, gera o build, faz backup pré-deploy do SQLite, aplica migrações, aponta o symlink `current` e verifica `/health`; em caso de falha, mantém ou volta para a versão anterior.
- **Backup (`membrana-backup.timer`):** executa todo dia às 4h usando `sqlite3 ".backup"` + `rclone` para o Google Drive (14 cópias), com script `deploy/restaurar.sh` para teste mensal de restauração.
- **Acompanhamento:** logs no `journalctl -u membrana`, captura de erros opcional no Sentry (`SENTRY_DSN` / `SENTRY_DSN_CLIENT`) sem dados pessoais, e monitoramento externo de `/health`.

## Testes

O CI (`.github/workflows/ci.yml`) executa em toda PR e push na `main`:

1. **Lint (`pnpm lint`):** ESLint estrito com checagem de tipos + Stylelint (reprova cores fora de `tokens.css`).
2. **Formatação (`pnpm format:check`):** Prettier.
3. **Tipos (`pnpm typecheck`):** `tsc` em `shared`, `server`, `client` e `e2e`.
4. **Unitários, integração e cobertura (`pnpm test:coverage`):** Vitest nos três pacotes (`shared`, `server`, `client`), incluindo:
   - **100% de cobertura** exigida em `shared/src/regras/**/*.ts` e `shared/src/schemas/ficha-op2.ts`.
   - Exemplos de [Regras do jogo](regras-do-jogo.md) validados diretamente em `server/src/exemplos-das-regras.test.ts`.
   - Permissões e projeção por papel (garantindo que nenhum segredo do mestre vaza).
   - Mesa ao vivo com clientes Socket.IO reais (latência `< 200 ms`, breu, combate, reconexão).
5. **Build (`pnpm build`):** produção do `client`.
6. **Ponta a ponta (`pnpm test:e2e`):** Playwright contra o servidor real (`server/src/e2e.ts`) em SQLite temporário:
   - `e2e/jogador.spec.ts` em `1440×900` (desktop) e `390×844` (celular): convite, criação de personagem, mesa, mover token, teste de perícia e apresentação de pista.
   - `e2e/mestre.spec.ts` em `1440×900`: criação de caso, convite, upload real de mapa PNG, névoa, breu, sala/POI/pista/segredo no Escudo, revelar sala, combate completo e prova de que o jogador conectado não recebe nada do Escudo (HTTP `403`, tráfego Socket.IO e DOM).
   - `e2e/investigacao.spec.ts` em `1440×900` e `390×844`: o mestre cria pela tela do Escudo um ponto com informações por perícia e uma tranca; o jogador investiga, examina, erra a senha até emperrar e arromba com Luta. O mestre vê o mesmo histórico da tranca, e o tráfego Socket.IO do jogador nunca traz `senha`, `nivel`, `dt`, `pa`, `contextoMestre` nem a informação que ninguém descobriu.

   **Dados viciados (só no teste):** `server/src/e2e.ts` sobe o app com um sorteio que primeiro consome uma fila de faces e, com a fila vazia, volta ao criptográfico. O teste põe as faces que quer com `POST /e2e/dados` (`{ dados: [{ valor, faces }] }`, helper `viciarDados` em `e2e/apoio.ts`), na ordem em que o servidor rola (num teste da ficha: atributo, perícia e extras). A rota é registrada só nesse arquivo: o app de produção (`criarApp` chamado por `server/src/index.ts`) não a tem, e o sorteio dele continua sendo o criptográfico.

## Decisões de arquitetura

| Nº | Decisão | Alternativa descartada | Motivo |
| --- | --- | --- | --- |
| 1 | Um só processo Node | API e tempo real separados | Um deploy, um log, latência mínima e manutenção simples |
| 2 | SQLite em modo WAL | PostgreSQL | Zero administração, backup é copiar um arquivo, desempenho de sobra |
| 3 | Socket.IO | WebSocket puro ou serviço gerenciado | Salas, ack por comando e reconexão prontos |
| 4 | Servidor valida e rola os dados | Tudo no navegador | Regra num lugar só e segredos do mestre protegidos |
| 5 | Regras em código compartilhado (`shared/`) | Regras só no servidor | Ficha responde na hora com a mesma lógica oficial |
| 6 | Konva para o mapa | PixiJS ou DOM puro | Integração simples com React e bom desempenho no celular |
| 7 | VPS Ubuntu + systemd + Caddy | Plataforma gerenciada | Custo mínimo e controle total do SQLite e uploads |
| 8 | Trilha por comando; áudio tocado no navegador | Stream de áudio ao vivo | Sem servidor de mídia, sem atraso acumulado e volume individual |
| 9 | E-mail/senha (Argon2id) + Discord OAuth na mesma conta | Apenas um provedor | Facilita entrada de qualquer amigo sem depender de conta no Discord |
