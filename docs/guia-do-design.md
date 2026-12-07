# Guia do design

Referência visual e de interface da **MEMBRANA** (anteriormente *Taverna Arcana* / *LIMIAR* nos protótipos iniciais).

- **Fonte única de tokens:** [`client/src/styles/tokens.css`](../client/src/styles/tokens.css) — o Stylelint no CI (`pnpm lint`) reprova qualquer cor escrita à mão fora desse arquivo.
- **Página interativa de componentes (somente em `pnpm dev`):** `http://localhost:5173/dev/componentes` ([`client/src/pages/dev/Componentes.tsx`](../client/src/pages/dev/Componentes.tsx)).
- **Telas de referência do canvas:** [`design/index.html`](../design/index.html) e o artboard de componentes em [`design/png/Componentes.png`](../design/png/Componentes.png).

## Tokens e regra de uso das cores

### Superfícies, linhas e texto

| Grupo | Tokens | Regra de uso |
| --- | --- | --- |
| **Fundos** | `--bg-2` (`#050404`), `--bg` (`#080607`), `--field` (`#0d0a0b`), `--panel` (`#0f0b0c`), `--panel-2` (`#161112`), `--panel-3` (`#1f1819`), `--panel-4` (`#2a2122`), `--panel-glass` | Hierarquia do mais escuro (mesa/página) para o mais claro (elevado). Página usa `--bg`, cartões `--panel`, elementos dentro de cartões `--panel-2`+, campos `--field`, controles sobre o mapa `--panel-glass`. |
| **Linhas** | `--line` (`#231a1b`), `--line-2` (`#33282a`), `--line-3` (`#4a3b3d`) | Bordas e divisórias, da mais discreta à mais forte. |
| **Texto** | `--text` (`#ebe3d8`), `--muted` (`#a69c91`), `--muted-2` (`#7f766e`), `--placeholder` (`#8a8178`) | `--text` para conteúdo principal, `--muted` para legendas/rótulos, `--placeholder` (~5:1 sobre `--field`) para dicas de campo e `--muted-2` **apenas** para elementos decorativos. `--text-forte` é o texto mais forte, para hover e item ativo sobre painel; sobre fundo sólido vermelho ou verde, use `--white`. |

### Tema "papel" (claro)

Escolhido no Perfil (Aparência > Tema) e salvo na conta (`preferencias.tema`). Fica no bloco `:root[data-tema='papel']` do `tokens.css`, que troca **só cores**: fundos de papel envelhecido, texto de tinta, dourado, verde e azul mais fechados para passar 4,5:1 sobre o claro, e os `--white-a*` viram tinta translúcida. O mapa, os avatares e o papel do mundo do jogo continuam iguais. Os contrastes do tema estão em `tokens.test.ts`. No canvas da mesa (`mesa/cores.ts`), o que é desenhado no mapa usa os tokens `--map-*` (como `--map-ouro` e `--map-texto`), que o tema não troca; o que flutua sobre o mapa como controle (etiqueta do ponto, régua, ping, nome do token) usa os tokens da interface e segue o tema. A escolha fica guardada no aparelho para a página já abrir no tema certo.

### Estilo dos dados

Escolhido no Perfil (Aparência > Estilo dos dados) e salvo na conta (`preferencias.estiloDados`). Oferece quatro acabamentos (`classico`, `osso`, `obsidiana`, `membrana`) definidos em blocos `[data-estilo-dados='...']` no `tokens.css` (sem `:root` para funcionar também nas amostras locais do Perfil). Cada estilo define fundo, texto, brilho e sombra dos dados (`--dado-atr-*`, `--dado-per-*`, `--dado-bon-*`, `--dado-acabamento` e `--dado-sombra`) usados por `.dz` em `ui.css`, mantendo o contraste mínimo de 4,5:1 verificado em `tokens.test.ts` e a leitura persistida em `localStorage` para abrir já estilizado.

### Cores com significado

| Cor | Tokens principais | Regra de uso |
| --- | --- | --- |
| **Vermelho** | `--red` (`#9f2a1d`), `--red-hover`, `--red-hi` (`#d4472f`), `--red-dark`, `--red-soft`, `--focus-ring` | **Apenas** para a ação principal da tela (um botão principal por área), item ativo/selecionado, dado de atributo e falha. Nunca usado como enfeite nem em texto longo. |
| **Dourado** | `--gold` (`#e3b552`), `--gold-dark`, `--gold-a08`..`a50` | Crítico, bônus (dados extras) e elementos exclusivos do **Mestre** (Escudo, ferramentas do mestre). |
| **Verde** | `--green` (`#4a9139`), `--green-hi`, `--green-mid`, `--green-dark` | Sucesso e confirmação. |
| **Azul** | `--blue` (`#3a7fc4`), `--blue-hi`, `--blue-a14`, `--blue-a35` | Informação e barra de **PD** (Pontos de Determinação). |
| **Papel e tinta** | `--paper` (`#e7e3dc`), `--paper-2`, `--paper-line`, `--ink` (`#1a1715`), `--ink-2`, `--ink-3`, `--typed` | **Apenas** para o que existe dentro do mundo do jogo (pistas, documentos, dossiê, diário). Os tokens `--paper` nunca vestem a interface; o tema claro tem o próprio bloco (abaixo). |
| **Discord** | `--discord` (`#5865f2`), `--discord-hover` | Exclusivo do botão “Entrar com Discord”. |
| **Avatares e mapa** | `--av-red`, `--av-blue`, `--av-green`, `--av-gold`, `--av-npc`, `--map-*` | Cores de perfil nos avatares e camadas do palco (grade, salas, breu `#000` e névoa animada). |

### Tipografia, espaçamento, camadas e movimento

- **Fontes:**
  - `--f-disp` (`IM Fell English`): títulos (`--t-display` 44 px, `--t-h1` 34 px, `--t-h2` 26 px, `--t-h3` 20 px), em caixa alta.
  - `--f-ui` (`IBM Plex Sans`): interface, botões e rótulos (`--t-sm` 13 px a `--t-lg` 17 px; rótulos de seção `--t-2xs` 11 px, peso 800; nunca abaixo de 11 px).
  - `--f-type` (`Special Elite`) e `--f-doc` (`Courier Prime`): somente narração, pistas e documentos do caso.
- **Escala de espaçamento:** múltiplos de 4 px (`--s1` 4 px até `--s8` 64 px).
- **Raios:** `--r-sm` (6 px), `--r` (8 px), `--r-lg` (12 px), `--r-full` (999 px).
- **Camadas (`z-index`):** `--z-panel` (10), `--z-res` (20), `--z-modal` (40), `--z-toast` (50).
- **Movimento:** `--dur-micro` (160 ms), `--dur-ui` (240 ms), `--dur-enter` (440 ms), animando apenas `transform` e `opacity`.

## Catálogo de componentes (espelho de `/dev/componentes`)

Todos os componentes base são exportados por [`client/src/ui/index.ts`](../client/src/ui/index.ts) e demonstrados ao vivo em `/dev/componentes`:

| Seção em `/dev/componentes` | Componentes | Variantes e estados cobertos |
| --- | --- | --- |
| **Cores e Tipografia** | Tokens CSS, `Card`, `Note`, `Paper`, `Marca` | Fundos, ação/destaque, significado, papel/tinta; títulos `h1`–`h3`, texto de interface e texto datilografado |
| **Botões** | `Button` | Variantes `primary`, padrão (secundário), `ghost`, `danger`, somente ícone e `size="sm"`; estados padrão, hover, foco, carregando (`loading`, trava duplo clique), sucesso (`success`, volta em 2 s) e `disabled` |
| **Campos e seletores** | `Field`, `Input`, `Select`, `Textarea`, `Segmented`, `Tabs`, `TabPanel`, `Switch`, `Checkbox` | Estados padrão, foco, `error`, `warning`, `help`, `disabled` e variante `paper`; abas com contador e indicador de novidades (`isNew`) |
| **Etiquetas, avatares e dados** | `Tag`, `Chip`, `Avatar`, `Die` | `Tag` (`red`, `blue`, `green`, `gold`, padrão, `ink`); `Chip` (`online`, `away`, `off`); `Avatar` (cor por perfil + iniciais); `Die` (`d4`–`d20`, papéis `atributo` vermelho, `pericia` branco, `bonus` dourado e estado `discarded`) |
| **Recursos** | `ResourceBar`, `Meter` | `pv`, `pd`, `impeto` (até 20 caixas individuais; acima disso alterna para medidor contínuo com valor numérico) |
| **Ícones** | `Icon` (`NOMES_DOS_ICONES`) | Traço de 2 px herdando `currentColor`; decorativos por padrão (`aria-hidden`) |
| **Avisos e estados** | `Toast`, `ToastProvider`/`useToast`, `EmptyState`, `Skeleton`, `Banner`, `Async`, `ErrorBlock` | Tons `ok`, `warn`, `err` e neutro; esqueletos no formato do conteúdo (nunca tela em branco); estado vazio com ação principal |
| **Sobreposições e interativos** | `Modal`, `Sheet` | Modais centrados e gavetas inferiores (celular), com trap de foco e fechamento por `Esc` |
| **Domínio (ficha e mesa)** | `ModoDados`, `ModalDadosFisicos`, `ResultadoTeste`, `RevelacaoDoDado`, `EnviarImagem`, `Dicas` | Alternância **Dados virtuais / Dados físicos**, modal físico (tela cheia no celular), cartão de resultado, recorte/envio de imagem e dicas contextuais |

## Acessibilidade

- **Contraste:** mínimo **4,5:1** (WCAG 1.4.3) para texto normal, inclusive placeholders (`--placeholder` ~5:1 sobre `--field`) e rótulos pequenos (nunca abaixo de 11 px).
- **Foco visível e teclado:** anel `--focus-ring` em todo elemento interativo; `Modal` e `Sheet` prendem o foco (`Tab` circula dentro da janela) e fecham com `Esc`; `Tabs` navegam com setas, `Home` e `End`; tokens selecionados na mesa movem com as setas do teclado.
- **Alvos de toque:** mínimo de **44 × 44 px** em botões e controles tocáveis (permitido 36 px apenas em barras densas exclusivas de computador).
- **Leitores de tela:** botões somente com ícone exigem `aria-label`; ícones puramente decorativos recebem `aria-hidden="true"`; regiões dinâmicas usam `role="status"` ou `aria-busy="true"`; cor nunca é o único meio de transmitir significado (sempre acompanhada de texto, ícone ou formato do dado).

## Limitações conhecidas

Lista única de restrições vigentes na versão atual do produto (consolidada entre todos os documentos):

| Área | Limitação | Como o produto lida |
| --- | --- | --- |
| **Mesa no celular (mestre)** | Ferramentas de desenho/preparação de cena (**Névoa**, **Salas**, **Props**, **Mapa/grade** e **Breu**) existem **só no computador**, porque desenhar polígonos com o dedo em 390 px cobre o mapa e gera erros. | No celular, o mestre conduz a sessão por `Mapa`, `Controle`, `Guia`, `Pistas` e `Chat`; uma faixa fixa abaixo do cabeçalho (`client/src/mesa/celular/Aviso.tsx`) informa a restrição. O jogador não tem nenhuma restrição no celular. |
| **Dados físicos** | O aplicativo não enxerga dados físicos reais sobre a mesa. | O servidor confia no valor/veredito informado pelo jogador, aplica todas as regras oficiais (críticos, falha crítica, gasto/ganho de recursos) e marca o lançamento no registro como **Dados físicos**. |
| **Som no navegador** | Navegadores bloqueiam reprodução automática de áudio sem clique prévio do usuário. | A mesa detecta o bloqueio de autoplay e exibe um botão explícito para ativar o som na primeira interação. |
| **Multiplayer / persistência** | Nenhuma funcionalidade principal é mais simulada (tudo roda em tempo real via Socket.IO + SQLite). | Os itens simplificados em relação ao escopo original do protótipo (ex.: sem avisos de conteúdo nem conquistas no Perfil) estão documentados na [Conferência requisito por requisito](conferencia-requisitos.md). |
