# Revisão de UI e UX — MEMBRANA

Branch `fase-3/revisao-ui-ux`, a partir de `7028f1d`, com as mudanças sem commit.

**Como foi feita:** rodei o app num banco temporário com dados de exemplo (mestre, jogadora, caso com mapa, ponto de interesse, pista, NPC, chat e trilha). Percorri as telas no Edge (Playwright) em **360, 768 e 1440 px**, como mestre, como jogadora e como visitante. Abri também os estados mais usados em sessão: painel de Dados, painel de Trilha, modal de combate e aba Registro. Foram 54 capturas antes e 54 depois. Cada captura mediu rolagem horizontal, alvos de toque abaixo de 44 px, botões sem nome acessível e a altura dos botões.

**Escopo desta passada:** a prioridade foi o que atrapalha em plena sessão, e o lugar onde isso acontece é a **Mesa**. As outras telas (Central, Casos, Personagens, Ficha, Arquivo, Perfil, acesso) foram capturadas e medidas, sem problema bloqueante. Elas receberam só a consolidação de tokens. Uma revisão de polimento tela a tela fica nas sugestões (seção 6).

## 1. Design system

O projeto já tinha uma base sólida. O trabalho foi completá-la e fazer as telas que escapavam dela voltarem a usá-la.

### Tokens (`client/src/styles/tokens.css`)

| Grupo     | Tokens                                                                                                                                                                                                   | Regra                                                                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Cor       | `--bg`, `--panel` a `--panel-4`, `--text`, `--muted`, `--muted-2`, `--placeholder`, `--red`/`--red-hi`/`--red-soft`, `--gold`, `--green`/`--green-hi`, `--blue`/`--blue-hi`, versões translúcidas `-aNN` | O Stylelint recusa cor fora de token. Texto sobre fundo escuro usa as versões claras (`-hi`, `-soft`): todas passam de 4,5:1. |
| Texto     | `--t-2xs` 11, `--t-xs` 12, `--t-sm` 13, `--t-md` 15, `--t-lg` 17 e, **novos**, `--t-h3` 20, `--t-h2` 26, `--t-h1` 34, `--t-display` 44                                                                   | Títulos na fonte serifada (`--f-disp`); interface em `--f-ui`; números com `.tabular`.                                        |
| Espaço    | `--s1` 4 … `--s8` 64                                                                                                                                                                                     | Múltiplos de 4.                                                                                                               |
| Raio      | `--r-sm` 6 (etiquetas), `--r` 8 (botões, campos, cartões), `--r-lg` 12 (painéis e janelas), `--r-full` (pílulas)                                                                                         |                                                                                                                               |
| Camadas   | `--z-panel` 10, `--z-res` 20, `--z-modal` 40, `--z-toast` 50                                                                                                                                             |                                                                                                                               |
| Movimento | `--dur-micro` 160 ms, `--dur-ui` 240 ms, `--dur-enter` 440 ms, `--ease-out` `cubic-bezier(0.22, 1, 0.36, 1)`                                                                                             | Só `transform` e `opacity`; `prefers-reduced-motion` zera tudo (`base.css`).                                                  |

**Migração feita:** os tamanhos de texto e raios soltos que coincidiam com a escala passaram a usar os tokens, em 11 arquivos de CSS. Valores como 13,5 e 11,5 px arredondaram para o degrau mais próximo. As transições soltas passaram para os tokens de duração. O interruptor (`.switch`) animava `left`, o que refaz o layout a cada quadro; agora anima `transform`.

### Componentes base (`client/src/ui/`)

| Componente                                                             | Variantes e estados                                                                                                                                                                                               | Regra de uso                                                                                                         |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `Button`                                                               | `primary` (vermelho), `secondary` (padrão: fundo elevado e borda), `ghost`, `danger`; só ícone (o tipo exige `aria-label`); `sm` (36 px) e `md` (44 px no toque); `loading` (bloqueia o duplo clique) e `success` | Um `primary` por área. Avisos e opções não usam `primary`.                                                           |
| `Input`, `Select`, `Textarea` (`.fld`)                                 | **novo `.fld.sm`** (36 px, da altura do `Button sm`)                                                                                                                                                              | Campo na mesma linha de botões `sm` usa `sm`.                                                                        |
| `Tag` / `.chip`                                                        | `red`, `blue`, `green`, `gold`, `ink`: fundo translúcido, borda fina e texto claro                                                                                                                                | Âmbar (`gold`) = mestre e privacidade; verde = sucesso, visível, sua vez; vermelho = perigo e falha; `ink` = neutro. |
| `Modal`, `Toast`, `EmptyState`, `Skeleton`, `Tabs`, `useCarga`/`Async` | já existiam e foram mantidos                                                                                                                                                                                      |                                                                                                                      |

Os estados também já eram globais: `:focus-visible` com contorno vermelho, clique com `scale(0.98)`, barra de rolagem fina e movimento reduzido.

## 2. Problemas encontrados

| #   | Severidade | Perfil  | Tela                   | Problema                                                                                                | Status    | Solução                                                                                                                                                                             |
| --- | ---------- | ------- | ---------------------- | ------------------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Alta       | Ambos   | Mesa, celular          | O topo quebrava em **4 linhas (jogadora) e 5 (mestre)**: cerca de 270 de 780 px, espremendo o mapa.     | Corrigido | Duas linhas no máximo: título, etiqueta e conexão em cima; as ações numa faixa que rola de lado, com esfumado na borda. O topo caiu para cerca de 112 px. "Central" vira só a seta. |
| 2   | Alta       | Mestre  | Mesa, celular          | Na faixa do topo, "Grupo" e "Controle" vinham antes de "Dados" e "Chat", que ficavam escondidos.        | Corrigido | Ordem por frequência de uso: combate, chat, dados e o resto.                                                                                                                        |
| 3   | Alta       | Jogador | Mesa                   | "sua vez" era um texto cinza miúdo depois do título.                                                    | Corrigido | Etiqueta **verde "Sua vez"** ou neutra "Ação usada", com `role="status"` para o leitor de tela anunciar a mudança.                                                                  |
| 4   | Média      | Ambos   | Mesa                   | "Ativar som" em vermelho sólido disputava com a ação principal da tela ("Pedir a todos", "Abrir mesa"). | Corrigido | Passou a `secondary`: é um aviso do navegador, não a ação da mesa.                                                                                                                  |
| 5   | Média      | Ambos   | Mesa, painel lateral   | Abas com larguras iguais forçadas: "Registro" encostava em "Pistas".                                    | Corrigido | Cada aba tem pelo menos a largura do nome; o que sobra é dividido e, faltando espaço, a faixa rola.                                                                                 |
| 6   | Média      | Ambos   | Mesa, tablet e celular | Ícones da barra de ferramentas sem nome. No toque não há tooltip, então só dava para adivinhar.         | Corrigido | Em telas de toque (`pointer: coarse`), o nome curto aparece embaixo do ícone (Mover, Medir, Marcar, Dados, Breu…). Ele já estava definido e não era mostrado.                       |
| 7   | Média      | Mestre  | Mesa                   | Faltavam atalhos para focar o chat e passar o turno.                                                    | Corrigido | `/` foca o chat (no celular, abre a gaveta) e `]` passa o turno no combate. Cada botão anuncia a tecla em `aria-keyshortcuts` e no tooltip.                                         |
| 8   | Baixa      | Mestre  | Mesa, topo             | O seletor "Visão: Mestre" tinha 44 px, e os botões vizinhos, 36 px.                                     | Corrigido | Novo `.fld.sm`.                                                                                                                                                                     |
| 9   | Baixa      | Ambos   | Todas                  | Tamanhos de texto e raios em pixel solto; transições sem token; interruptor animando `left`.            | Corrigido | Seção 1.                                                                                                                                                                            |
| 10  | Média      | Jogador | Mesa, celular          | PV e PD do personagem não aparecem sem abrir "Você".                                                    | Pendente  | Decisão A.                                                                                                                                                                          |
| 11  | Média      | Mestre  | Mesa, tablet           | A barra de ferramentas do tablet não cabe inteira (a Trilha fica fora e é preciso rolar).               | Pendente  | Decisão B.                                                                                                                                                                          |
| 12  | Baixa      | Ambos   | Mesa, Dados            | Os sete dados avulsos quebram em duas linhas (o d100 sozinho embaixo).                                  | Pendente  | Polimento: grade de 7 colunas.                                                                                                                                                      |
| 13  | Baixa      | Ambos   | Mesa, chat             | "Narrar" (chip) e "Para todos" (select) têm alturas e estilos diferentes na mesma linha.                | Pendente  | Polimento: os dois como `sm`.                                                                                                                                                       |
| 14  | Média      | Ambos   | Exclusões              | Ações destrutivas têm confirmação, mas não "Desfazer".                                                  | Pendente  | Decisão C.                                                                                                                                                                          |

Antes da revisão, a medição automática já não acusava rolagem horizontal nem botão sem nome acessível em nenhuma das 54 capturas.

## 3. Cliques e etapas: antes × depois

| Tarefa                                        | Antes                                           | Depois                                                    |
| --------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------- |
| Mestre, celular: ver o mapa com o topo aberto | topo com 5 linhas (~270 px)                     | 2 linhas (~112 px)                                        |
| Mestre, celular: abrir Dados ou Chat          | 1 toque, mas o botão ficava na 3ª linha do topo | 1 toque, no início da faixa                               |
| Mestre: passar o turno do combate             | 1 clique no topo                                | 1 tecla (`]`) ou o mesmo clique                           |
| Qualquer um, computador: escrever no chat     | levar o mouse até o campo e clicar              | 1 tecla (`/`)                                             |
| Jogadora: saber se ainda tem a ação da rodada | ler um texto cinza de 12 px                     | etiqueta verde ao lado do título, anunciada               |
| Mestre, 1440 px: ver os 6 painéis do Escudo   | rolar de lado, sem indicação (metade escondida) | rolar a página para baixo (corrigido na revisão anterior) |

## 4. Atalhos de teclado (Mesa)

| Tecla           | Ação                                                               | Quem             |
| --------------- | ------------------------------------------------------------------ | ---------------- |
| `V` / `M` / `P` | Mover / Medir / Marcar um ponto                                    | todos (com mapa) |
| `D`             | Dados e testes                                                     | todos            |
| `/`             | Escrever no chat                                                   | todos            |
| `G`             | Mapa e grade                                                       | mestre           |
| `B`             | Breu                                                               | mestre           |
| `S`             | Salas                                                              | mestre           |
| `T`             | Tokens e NPCs                                                      | mestre           |
| `O`             | Props                                                              | mestre           |
| `I`             | Pontos de interesse                                                | mestre           |
| `C`             | Pistas                                                             | mestre           |
| `N`             | Névoa                                                              | mestre           |
| `A`             | Trilha sonora                                                      | mestre           |
| `]`             | Próximo turno (em combate)                                         | mestre           |
| `Esc`           | Fecha o que estiver aberto (escolha no mapa, cartão, painel, modo) | todos            |

As teclas não disparam enquanto se digita num campo. Cada botão expõe a sua em `aria-keyshortcuts` e no tooltip.

## 5. Decisões pendentes

**A. PV e PD do jogador no topo da Mesa, no celular (problema 10).**

- Opção 1: uma etiqueta compacta "PV 12/12 · PD 10/12" ao lado do título, vermelha quando o PV estiver baixo.
- Opção 2: deixar como está (abre em "Você").
- **Recomendação: opção 1.** É a informação crítica do jogador em sessão. Muda o topo para todos os jogadores, por isso não apliquei sem você.

**B. Barra de ferramentas no tablet (problema 11).**

- Opção 1: no tablet, recolher "Preparar" num botão que abre as ferramentas do mestre.
- Opção 2: duas linhas de ferramentas.
- Opção 3: manter a rolagem lateral.
- **Recomendação: opção 1.** Mantém o mapa livre e põe o essencial (Mover, Medir, Marcar, Dados) sempre à mão.

**C. "Desfazer" nas ações destrutivas (problema 14).**

- Opção 1: aviso com "Desfazer" por alguns segundos em apagar pista, ponto de interesse, token, prop e música. Precisa de um comando de restaurar na mesa.
- Opção 2: manter só a confirmação.
- **Recomendação: opção 1 para pista e ponto de interesse**, que têm conteúdo escrito; nos outros, a confirmação basta.

## 6. Resultado e sugestões

| Verificação                      | Antes      | Depois                                                     |
| -------------------------------- | ---------- | ---------------------------------------------------------- |
| `pnpm typecheck`                 | passa      | passa                                                      |
| `pnpm lint` (ESLint e Stylelint) | passa      | passa                                                      |
| `pnpm format:check`              | passa      | passa                                                      |
| `pnpm test`                      | 989 testes | **991 testes** (novos: `/` foca o chat; `]` passa o turno) |
| `pnpm build`                     | passa      | passa                                                      |

**Sugestões fora do escopo:**

- Polimento tela a tela de Central, Casos, Ficha e Arquivo: um único primário por tela, metadados mais discretos e densidade das listas.
- Alvos de toque: a medição ainda acha de 19 a 22 controles abaixo de 44 px na Mesa do celular (zoom do mapa, botões `sm` do topo). Subir o `sm` para 44 px no toque resolve a maioria.
- Uma ajuda de atalhos (`?`) listando a seção 4 dentro da Mesa.
- Os problemas 12 e 13.
