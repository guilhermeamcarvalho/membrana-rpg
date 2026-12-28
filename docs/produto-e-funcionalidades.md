# Produto e funcionalidades

Atualizado em 02/12/2026 (conferência pós-Fase 4) · @Guilherme

## Visão do produto

A **MEMBRANA** é uma mesa virtual para um grupo de amigos jogar RPG de mesa online em **Ordem Paranormal II** (Livro de Regras da Mesa v1.2). Ela reúne ficha, mapa, breu, névoa, pistas, pontos de interesse, dados (virtuais e físicos), combate, chat, dossiê do caso e trilha sonora num só lugar.

A documentação do produto é composta por:

- **Produto e funcionalidades** (este documento): o que o sistema faz, requisitos com status real, ator, critério de aceite e matriz de permissões.
- **[Arquitetura técnica](arquitetura-tecnica.md):** pilha, estrutura do código, mesa ao vivo, modelo de dados, hospedagem e testes.
- **[Regras do jogo](regras-do-jogo.md):** regras de Ordem Paranormal II v1.2 implementadas pelo motor (com exemplos testados no CI).
- **[Guia do design](guia-do-design.md):** tokens, regras de cor, catálogo de componentes (espelhando `/dev/componentes`), acessibilidade e limitações.
- **[Conferência requisito por requisito](conferencia-requisitos.md):** relatório final de verificação de cada RF no produto real e leitura cruzada dos documentos.

### Escala de status dos requisitos

Cada requisito abaixo é classificado em um de cinco estados reais:

| Status | Significado |
| --- | --- |
| **Feito** | Implementado no produto real e validado contra o critério de aceite (testes unitários, integração e/ou Playwright). |
| **Parcial** | Parte principal funciona no produto real, mas algum subitem do requisito foi simplificado ou ficou para depois (detalhado na [conferência](conferencia-requisitos.md)). |
| **Em andamento** | Trabalho iniciado, ainda sem critério de aceite completo. |
| **Simulado** | Funciona apenas como demonstração/mock local, sem persistência ou sincronização real. |
| **Não feito** | Ainda não implementado no produto. |

### Papéis

| Papel | Quem é | O que faz |
| --- | --- | --- |
| **Mestre** | Quem conduz o caso | Prepara mapas, salas, pontos de interesse, pistas e ameaças; controla o breu, a névoa, o combate e a trilha; narra; vê tudo |
| **Jogador** | Cada amigo com um personagem | Move o próprio token, investiga, rola testes (virtuais ou físicos), guarda e apresenta pistas |
| **Administrador** | Quem cuida do servidor | Vê as pessoas, os casos e o estado do servidor em `/admin`; gera senha provisória, desconecta e bloqueia contas. Não entra nos casos de ninguém |

Uma mesma pessoa pode ser mestre num caso e jogador em outro. O papel vale por caso (`memberships`), não por conta. O administrador é a exceção: vale para a conta (`users.admin`) e só o script `tornar-admin`, rodado no servidor, liga ou desliga.

## Glossário

| Termo | Significado |
| --- | --- |
| Caso | Uma campanha: história, grupo, sistema de jogo (`op2`) e sessões |
| Sessão | Um encontro de jogo iniciado/encerrado pelo mestre, com diário e registro próprios |
| Cena | Um trecho da história num lugar, normalmente um mapa ativo |
| Rodada | Ciclo de turnos **exclusivo do combate**, com ordem de iniciativa (`Físico + Percepção`) |
| Ponto de interesse (POI) | Lugar do mapa com informações liberadas por perícia/DT e, opcionalmente, um desafio de acesso ou atalho para outro mapa |
| Pista | Informação que o mestre coloca no mapa ou envia a um jogador, e que ele pode apresentar ao grupo |
| Inventário de pistas | Pistas que um personagem possui e os outros ainda não viram |
| Registro (Acontecimentos) | Aba lateral da mesa com o histórico da sessão (rolagens, testes, pistas apresentadas, trilhas, combate e sessões) |
| Token | Peça de um personagem ou NPC no mapa |
| Prop | Objeto de cena no mapa (caixote, mancha, papel, etc.), abaixo dos tokens |
| Breu | Área do mapa que o mestre tampa para os jogadores não verem; eles enxergam preto até o mestre revelar |
| Névoa | Névoa da Membrana sobre o mapa (global ou por área). Só visual: não esconde nada nem barra movimento |
| Sala | Área demarcada no mapa com notas que só o mestre vê |
| Guia de cena | Aba lateral do mestre na mesa, com abertura, roteiro, pontos de interesse e salas |
| Escudo do mestre | Tela privada (`/campanhas/:id/escudo`) com painéis editáveis de salas, pistas, POIs, ameaças/NPCs, itens, segredos/relógios e regras |
| DT | Dificuldade de um teste; o padrão é 7 |

## Mapa de telas

São 13 rotas principais autenticadas (além das telas de acesso `/entrar`, `/criar-conta`, `/redefinir-senha` e `/c/:codigo`):

| Tela | Rota | Para que serve | Quem usa |
| --- | --- | --- | --- |
| Entrar / Criar conta / Redefinir senha | `/entrar`, `/criar-conta`, `/redefinir-senha` | Login e cadastro por e-mail/senha ou Discord e recuperação de senha | Todos |
| Convite | `/c/:codigo`, `/convite` | Validar código e entrar num caso como jogador | Todos |
| Central | `/` | Início: caso em andamento, notificações, próximas sessões e atalhos | Todos |
| Casos (Dossiê) | `/casos`, `/casos/:id` | Lista de casos com filtros e busca; dossiê com diário, quadro de pistas, objetivos e linha do tempo | Todos |
| Novo caso | `/casos/novo` | Assistente para abrir um caso de Ordem Paranormal II | Mestre |
| Personagens | `/personagens` | Lista de sobreviventes da conta (com ou sem caso vinculado) | Todos |
| Criar personagem | `/personagens/novo`, `/personagens/novo/ficha` | Criação guiada em 5 etapas ou ficha em branco | Jogador / Mestre |
| Ficha | `/personagens/:id/ficha` | Atributos, perícias, testes virtuais/físicos, PV/PD/barra de perfil, foto, token, itens e pistas | Jogador (mestre consulta) |
| Mesa | `/campanhas/:id/mesa` | Mapa, tokens, props, breu, névoa, POIs, pistas, combate, dados, chat, trilha e guia do mestre | Todos |
| Mesa no celular | `/campanhas/:id/mesa` (≤ 390 px) | Barra inferior e gavetas: Jogador (`Mapa`, `Ficha`, `Teste`, `Pistas`, `Chat`); Mestre (`Mapa`, `Controle`, `Guia`, `Pistas`, `Chat`) | Todos |
| Escudo do mestre | `/campanhas/:id/escudo` | Painéis privados de salas, pistas, POIs, ameaças/NPCs, itens, segredos/relógios e regras | Mestre |
| Arquivo | `/arquivo` | Biblioteca pesquisável de regras, 20 perícias, perfis, 17 ocupações, ameaças, desafios e falha crítica | Todos |
| Perfil | `/perfil` | Conta (e-mail, senha, Discord), aparência (tema e estilo dos dados), modo de dados e mesa, som e privacidade (exportar dados e excluir conta) | Todos |
| Administração | `/admin` | Pessoas (senha provisória, encerrar sessões, bloquear), casos (só leitura) e sistema (versão, e-mail, Discord, banco, uploads, último backup) | Administrador (para os outros, "Página não encontrada") |

## Casos, campanhas e sistemas de jogo

| Código | Ator | Requisito | Critério de aceite | Status |
| --- | --- | --- | --- | --- |
| RF-01 | Mestre | Criar um caso de Ordem Paranormal II | Assistente `/casos/novo` cria campanha vinculada a `game_systems` (`op2`) e abre o dossiê `/casos/:id` | **Feito** |
| RF-03 | Todos | Filtrar a lista de casos por situação (em curso ou encerrado), por papel e por busca | Filtros e campo de busca em `/casos` exibem somente os casos correspondentes | **Feito** |
| RF-04 | Mestre | Definir premissa (gancho), tom, formato, nível inicial, regras de dados/fichas, agenda e convites (a DT não é do caso: o mestre escolhe a de cada teste) | Assistente `/casos/novo` grava os campos em `campaigns`, o tipo de personagens (texto livre) e a capa enviada, e gera o convite inicial; a capa aparece no cartão do caso, no dossiê e no convite, e se troca em Editar caso | **Feito** |
| RF-05 | Jogador | Entrar no caso por código ou link de convite | Abrir `/c/:codigo` ou digitar o código em `/convite` valida o convite e cria `memberships` como jogador | **Feito** |
| RF-06 | Todos | Dossiê do caso com diário, quadro de pistas com ligações (barbantes), objetivos e linha do tempo | Abas de `/casos/:id` carregam e persistem `session_diary`, `clue_boards`, `case_objectives` e eventos de `session_log` | **Feito** |

## Personagens e fichas

| Código | Ator | Requisito | Critério de aceite | Status |
| --- | --- | --- | --- | --- |
| RF-07 | Jogador | Criação guiada em 5 etapas (perfil, ocupação, atributos, perícias e toques finais) com prévia ao lado | Fluxo `/personagens/novo` aplica limites da regra v1.2 (`d10` em atributos, `d8` em perícias, trava de passos) e cria o personagem | **Feito** |
| RF-08 | Jogador / Mestre | Ficha em branco com todos os campos numa página, dados de `d4` a `d12`, habilidade livre e PV/PD | Rota `/personagens/novo/ficha` e modal no Escudo criam personagem completo sem passar pelo assistente | **Feito** |
| RF-09 | Jogador | A ficha em branco avisa, sem bloquear, quando atributos ou perícias fogem da regra de criação | Avisos de validação aparecem nos campos fora do padrão, mantendo o botão de salvar habilitado | **Feito** |
| RF-10 | Jogador | Enviar arte do personagem (foto) e imagem do token (ou gerar token a partir da foto) | Upload em WebP salva `foto` e `token_img` em `characters` com recorte no modal | **Feito** |
| RF-11 | Jogador | A imagem do token aparece na mesa e na lista do grupo assim que é trocada | Trocar `token_img` atualiza a mesa conectada e os cartões do grupo sem recarregar | **Feito** |
| RF-12 | Jogador / Mestre | Rolar testes pela ficha (virtuais ou físicos), aplicando Ajuda, barra de perfil e habilidades, com histórico | Clicar numa perícia resolve no servidor, atualiza recursos/efeitos e grava em `test_log` / `session_log` | **Feito** |
| RF-13 | Jogador | Exibir itens (espaços limitados por `5 + faces(Físico)`), anotações, ferimentos e inventário de pistas | Ficha exibe carga, notas, ferimentos e pistas de `GET /api/personagens/:id/pistas` | **Feito** |
| RF-83 | Jogador | Escolher **Dados virtuais** ou **Dados físicos** por personagem (na criação, ficha, mesa e celular) | Seletor `ModoDados` persiste `modoDados` na ficha e reflete imediatamente nas duas telas | **Feito** |
| RF-84 | Jogador | No modo físico, modal mostra dados a rolar e aceita digitar cada dado ou informar apenas o resultado | `ModalDadosFisicos` oferece os dois modos, calcula soma/críticos no servidor e lembra a última escolha | **Feito** |
| RF-85 | Jogador | No modo simplificado, soma é opcional e pede soma/RA/RB quando o teste exige | Envio sem soma conta como DT exata; campos extras aparecem quando solicitados | **Feito** |
| RF-86 | Jogador | Falha crítica no modo físico pede `d8` da tabela e `d4` de perda (Acidente/Frustração) | Modal coleta `d8`/`d4` e o servidor aplica as mesmas consequências do modo virtual | **Feito** |
| RF-87 | Jogador / Mestre | Resultado físico consome recursos, registra origem “Dados físicos” e cancelar não envia nada | Registro da sessão marca `origem: 'fisico'`; cancelar fecha sem enviar `test.report` | **Feito** |

## Mesa: mapas, tokens, props, breu e névoa

| Código | Ator | Requisito | Critério de aceite | Status |
| --- | --- | --- | --- | --- |
| RF-14 | Mestre | Enviar mapas (ou usar prontos), trocar entre mapas e ajustar a grade de cada um | Upload PNG/JPG/WebP/AVIF até 20 MB, troca via `map.activate` e ajuste via `map.grid` sincronizam para todos | **Feito** |
| RF-15 | Mestre / Jogador | Barra de ferramentas (mover, medir 1 quad = 1,5 m, marcar ponto, breu, névoa, sala, pista, grade e encaixe), as do mestre em três grupos com submenu, pílula do modo ativo, paleta `Ctrl+K`, guia de atalhos `?`, ficha e mini-Escudo em gaveta sobre a mesa (duplo clique, `C`, `E`), seguir o token da vez e Modo Foco `H` (também no menu `Visão ▾`); topo enxuto: sessão e quem está na mesa num controle só, combate como pílula de status que abre a aba Ordem, onde ficam os controles do combate (modo, Anterior/Próximo, Atacar, PV/PD com `[−] valor [+]` e edição direta, cards recolhíveis, arrastar para reordenar, menu `⋯`, Desfazer em aviso) | Ferramentas funcionam no palco Konva respeitando permissões por papel; o modo que toma o clique fica à vista e sai com Esc | **Feito** |
| RF-16 | Jogador | Arrastar apenas o próprio token; token alheio não se move e mostra o dono | Servidor recusa `token.move` de outro jogador e desfaz no cliente | **Feito** |
| RF-17 | Jogador | Não soltar o token dentro do breu | Servidor valida `sobBreu` em `token.move` e recusa destino coberto | **Feito** |
| RF-18 | Jogador / Mestre | Tokens com imagem, tamanho `1×`/`2×`/`3×`, movimento pelas setas e ocultação pelo mestre | Setas movem token selecionado; token oculto não entra na projeção do jogador | **Feito** |
| RF-19 | Mestre | Criar tokens de NPC/ameaça (imagem própria ou prontos) e trazer o grupo (`token.gather`) | Criação de NPC e `token.gather` posicionam tokens no mapa ativo | **Feito** |
| RF-20 | Mestre | Colocar props com arte própria ou modelos prontos | `prop.create` adiciona prop pronto ou enviado abaixo dos tokens | **Feito** |
| RF-21 | Mestre | Mover, girar, redimensionar, duplicar, travar e ordenar props; jogadores não mexem | `prop.update` altera transformações; comandos de jogador em props são recusados | **Feito** |
| RF-22 | Mestre | Breu: cobrir/revelar por retângulo ou polígono, desfazer, cobrir/limpar tudo e revelar por sala | `darkness.add`/`reveal`/`remove` funcionam e botão “Revelar [Sala]” libera a área da sala | **Feito** |
| RF-23 | Todos | Jogadores veem o breu em preto; mestre vê hachurado e enxerga o que está embaixo | Palco renderiza breu opaco para jogador e translúcido para mestre; servidor oculta tokens/props sob o breu | **Feito** |
| RF-24 | Mestre / Jogador | Soltar uma imagem do computador sobre o mapa cria token (mestre) ou troca imagem do próprio token (jogador) | `onDrop` em `Palco.tsx` sobe a imagem e executa `token.create` ou `token.update` | **Feito** |
| RF-88 | Mestre | Névoa da Membrana (0–100, atalhos e por área), só visual, igual para todos | `mist.set` e `mist.*Area` sincronizam névoa animada sem bloquear movimento nem esconder itens | **Feito** |
| RF-89 | Mestre | Atalhos entre mapas via ponto de interesse (`destinoMapaId`), ocultos do jogador até a troca | Vincular destino no POI troca o mapa ativo ao clicar; `destinoMapaId` não vai na projeção do jogador | **Feito** |

## Pistas, inventário e registro

| Código | Ator | Requisito | Critério de aceite | Status |
| --- | --- | --- | --- | --- |
| RF-40 | Mestre | Criar pista no mapa com título, texto para o jogador e nota secreta do mestre | `clue.create` salva em `clues`; `notaMestre` nunca entra na projeção do jogador | **Feito** |
| RF-41 | Mestre | Marcador oculto até marcar visível; pistas sob o breu não aparecem para jogadores | `projetarPara` filtra pistas com `visivel = false` ou sob o breu | **Feito** |
| RF-42 | Mestre | Enviar ou recolher pista do inventário de cada personagem com um clique | `clue.send` e `clue.revoke` atualizam `clue_holders` e notificam em tempo real | **Feito** |
| RF-43 | Jogador | Guardar no inventário uma pista visível encontrada no mapa | `clue.take` adiciona a pista ao inventário do personagem | **Feito** |
| RF-44 | Jogador | Aba Pistas lista pistas recebidas com Apresentar ao grupo e localização | Painel de pistas (desktop e celular) exibe pistas próprias e do grupo | **Feito** |
| RF-45 | Jogador | Ao apresentar, entra no registro da sessão e na aba de pistas do grupo | `clue.present` emite `clue.presented`, grava em `session_log` e exibe “apresentada por …” para todos | **Feito** |
| RF-46 | Todos | Aba Registro (Acontecimentos) lista eventos da sessão com contador de novidades | Aba Registro recebe eventos filtrados por papel e exibe contador de novos itens | **Feito** |
| RF-47 | Jogador | Pistas do inventário aparecem também na ficha do personagem | `GET /api/personagens/:id/pistas` exibe na ficha as pistas recebidas na mesa | **Feito** |

## Investigação, testes, dados e chat

| Código | Ator | Requisito | Critério de aceite | Status |
| --- | --- | --- | --- | --- |
| RF-30 | Jogador | Abrir POI, escolher perícia e Investigar (rola atributo + perícia de graça e revela infos com `DT ≤ total`) | `poi.investigate` (`modo: 'investigar'`) rola no servidor sem perder PD e persiste descobertas em `poi_discoveries` | **Feito** |
| RF-31 | Jogador | Examinar (perícia d6+, gasta 1 PD — 0 PD com Faro — e revela até a face do dado sem rolar) e Interagir (texto livre) | `poi.investigate` (`examinar`/`interagir`) exige d6+, cobra 1 PD (ou consome Faro) e revela até `faces(dado)` | **Feito** |
| RF-32 | Jogador | Informações ainda não descobertas aparecem como tarjas pretas, sem o texto | `PoiParaJogador` envia `{ id, descoberta: false }` sem `texto` nem `nivel` | **Feito** |
| RF-33 | Jogador | Desafios de acesso (destrancar, arrombar, hack técnico, hack social, alcançar) com estado persistido | Motor em `shared/src/regras/op2/desafios.ts` e `poi_challenges` resolvem e salvam progresso | **Feito** |
| RF-34 | Jogador | Recapitular (Intuição DT 10) e Compartilhar (Pesquisa ou Intuição DT 10, a melhor do aliado) para gerar pistas de grupo | Botões no painel esquerdo da mesa: Recapitular espera o mestre julgar a coerência e rola Intuição pelo servidor; Compartilhar rola a melhor perícia do aliado sem gastar a ação dele; no sucesso, o mestre é avisado para entregar a pista e a ação fica desligada para todos até a próxima cena (troca de mapa, sessão nova ou “Nova cena”) | **Feito** |
| RF-35 | Todos | Rodadas só no combate: 1 ação importante + 6 quadrados por turno; fora do combate ações livres | Combate (`combat.*`) aplica limite de turno e ordem de iniciativa; fora do combate o movimento é livre | **Feito** |
| RF-36 | Todos | Teste livre (atributo + perícia) e dados avulsos (`d4` a `d100`), com resultado em destaque e no registro | `dice.roll` e `test.resolve` exibem cartão `Resultado` e registram em `session_log` | **Feito** |
| RF-37 | Todos | Chat da mesa com narração do mestre em caixa própria e sussurros | `chat.send` suporta mensagem pública, sussurro (`para`) e narração (só mestre) | **Feito** |
| RF-38 | Todos | Marcar ponto (pulso para todos) e medir distância (quadrados e metros) | `board.ping` pulsa em todos os clientes; régua mede células (`1 quad = 1,5 m`) | **Feito** |

## Ferramentas do mestre

| Código | Ator | Requisito | Critério de aceite | Status |
| --- | --- | --- | --- | --- |
| RF-50 | Mestre | Aba Guia mostra leitura de abertura editável com botão para narrar no chat | `Guia.tsx` salva em `gm_notes` e envia `chat.send` (`narracao: true`) | **Feito** |
| RF-51 | Mestre | Roteiro do ato com passos em ordem marcáveis como feitos | Checklist editável em `Guia.tsx` persiste em `gm_notes.guia.roteiro` | **Feito** |
| RF-52 | Mestre | Lista de POIs no Guia com descrição, contexto secreto, status de descoberta e atalhos | `Guia.tsx` mostra progresso (verde/dourado), edição rápida e foco no mapa | **Feito** |
| RF-53 | Mestre | Acesso rápido às pistas do mapa com visibilidade e posse na barra lateral | Atendido na ferramenta/aba **Pistas** ao lado da aba Guia (não duplicado dentro da aba Guia) | **Parcial** |
| RF-54 | Mestre | Lista de salas com notas e foco no mapa | `Guia.tsx` permite selecionar sala, editar notas secretas e focar no mapa | **Feito** |
| RF-55 | Mestre | Desenhar área da sala no mapa e anotar notas secretas | `room.create`/`update` salva polígono e `notas_mestre` em `rooms` | **Feito** |
| RF-56 | Mestre | Salas aparecem só para o mestre; jogadores nunca recebem nada delas | `projetarPara` omite `salas`; validado por testes unitários e E2E (`mestre.spec.ts`) | **Feito** |
| RF-57 | Mestre | Escudo do mestre com painéis editáveis (Salas, Pistas, POIs, Ameaças/NPCs, Itens, Segredos/Relógios, Regras) | `/campanhas/:id/escudo` exibe todos os painéis com seção retrátil e acesso exclusivo (403 para jogador) | **Feito** |
| RF-58 | Mestre | Blocos editáveis no lugar, com inclusão e remoção de anotações e regras | `BlocosEditaveis.tsx` persiste em `gm_notes` via `PUT /api/campanhas/:id/escudo/notas` | **Feito** |
| RF-59 | Mestre | Salas, POIs e pistas do Escudo são as mesmas tabelas da mesa (sincronizados em tempo real) | Escudo executa comandos da mesa e escuta Socket.IO para manter estado sincronizado | **Feito** |
| RF-60 | Mestre | Fichas de ameaças (Capanga/Tenente/Chefe) com atributos, perícias clicáveis para rolar e fichas completas | `BlocosEditaveis.tsx`, `Ameacas.tsx` e `FichasCompletasDoMestre` rolam direto e entram na iniciativa | **Feito** |
| RF-61 | Mestre | Segredos com marcação de sessão revelada, relógios (2–12 segmentos), PV/PD do grupo e ganchos | Segredos e relógios no Escudo (`Relogio.tsx`); PV/PD do grupo ao vivo e só leitura no Escudo (`GrupoDoEscudo.tsx`, #215), com o ajuste na mesa e na ficha | **Feito** |
| RF-62 | Mestre | Botão “Virar o escudo” oculta segredos e deixa só a tabela de referência | `Escudo/index.tsx` alterna o modo virado exibindo apenas a escala de DT | **Feito** |
| RF-63 | Mestre | Editor de pontos de interesse no Escudo e na mesa | `EditorPoi.tsx` edita perícias, infos por perícia e DT (#193), contexto e atalho de mapa; `PreviaDoPoi.tsx` mostra o ponto no formato do livro e copia o texto (#216) | **Feito** |

## Trilha sonora

| Código | Ator | Requisito | Critério de aceite | Status |
| --- | --- | --- | --- | --- |
| RF-70 | Mestre | Quatro ambientes prontos gerados via Web Audio (Estática, Drone, Chuva, Coração) | Ambientes tocam sem arquivo externo em `client/src/mesa/audio/` | **Feito** |
| RF-71 | Mestre | Enviar músicas próprias (MP3, OGG, WAV até 15 MB) que tocam em repetição | Upload grava em `tracks` e toca em loop com streaming `Range` | **Feito** |
| RF-72 | Mestre | Tocar e parar pela ferramenta de trilha; só uma faixa toca por vez | `audio.play` e `audio.stop` trocam ou encerram a faixa ativa para toda a sala | **Feito** |
| RF-73 | Todos | Mestre define volume da mesa; cada pessoa ajusta o próprio volume, silencia e ativa som bloqueado | `audio.volume` sincroniza o geral; controle local ajusta volume individual e exibe aviso de autoplay bloqueado | **Feito** |
| RF-74 | Todos | Trocar de trilha entra no registro da sessão | `audio.changed` registra entrada na aba Registro | **Feito** |

## Arquivo, itens e perfil

| Código | Ator | Requisito | Critério de aceite | Status |
| --- | --- | --- | --- | --- |
| RF-80 | Todos / Mestre | Arquivo pesquisável (20 perícias, perfis, 17 ocupações, ameaças, desafios, falha crítica) e “Meus itens” no Escudo | `/arquivo` lista e filtra o livro v1.2; `gm_items` guarda catálogo pessoal do mestre e entrega às fichas | **Feito** |
| RF-81 | Jogador / Mestre | Itens vão para o inventário do personagem respeitando limite de carga (`5 + faces(Físico)`) | Ficha e aba Itens da mesa calculam espaços ocupados e alertam sobrecarga | **Feito** |
| RF-82 | Todos | Perfil com conta, preferências de dados/mesa, som e privacidade | `/perfil` gerencia Conta, Aparência (tema escuro ou papel e estilo dos dados), Dados e mesa, Som e Privacidade; avisos de conteúdo e conquistas ficaram fora do escopo (#217) | **Feito** |

## Novos requisitos (pós-protótipo)

| Código | Ator | Requisito | Critério de aceite | Status |
| --- | --- | --- | --- | --- |
| RF-90 | Todos | Lista de sobreviventes (`/personagens`), permitindo personagens sem caso (`campaign_id` nulo) e escolha do personagem ativo por campanha (`memberships.character_id`) | `/personagens` lista, filtra, ordena, cria e vincula personagens a casos | **Feito** |
| RF-91 | Todos | Barra superior comum (`AppLayout`) com Central, Casos, Personagens, Arquivo, sininho de notificações, “Entrar com código” e Perfil | Navegação consistente em todas as telas (exceto Mesa, que usa barra própria) com sino de novidades | **Feito** |
| RF-92 | Todos | Login e cadastro por e-mail e senha (Argon2id, 10+ caracteres, confirmação e recuperação opcionais via SMTP) e Discord OAuth na mesma conta | `/entrar`, `/criar-conta`, `/redefinir-senha` e vínculo de Discord no Perfil passam nos testes HTTP e E2E | **Feito** |
| RF-93 | Todos | Gestão de sessões (`session.start`/`end`), resumo de sessão e privacidade (exportar dados da conta e excluir conta) | Sessões numeram o diário/resumo; Perfil permite baixar JSON dos dados e excluir a conta com confirmação | **Feito** |
| RF-94 | Administrador | Página de administração do servidor, para não depender do terminal no dia a dia | `/admin` lista usuários (com filtros rápidos: todos, reais, demo, administradores, bloqueados) e casos (com a atividade e o atalho para o dossiê dos casos em que o administrador está) e mostra o sistema, cada aba com um resumo no topo; senha provisória, encerrar sessões e bloquear/desbloquear valem no servidor (conta bloqueada não entra por senha, Discord nem link); quem não é administrador recebe 404 (testes HTTP, de tela e E2E) | **Feito** |

## Matriz de permissões

Toda permissão é decidida no servidor (`shared/src/permissoes.ts`). Esconder algo só na tela não conta como permissão.

| Ação | Mestre | Jogador (no que é dele) | Jogador (no que é de outro) |
| --- | --- | --- | --- |
| Mover token | Sim | Sim, fora do breu (e até 6 quad no turno de combate) | Não |
| Trocar imagem e tamanho do token | Sim | Sim | Não |
| Ocultar token, criar ou remover NPC | Sim | Não | Não |
| Colocar, mover, girar e apagar props | Sim | Não | Não |
| Enviar mapa, trocar mapa e mudar grade | Sim | Não | Não |
| Desenhar e remover o breu | Sim | Não | Não |
| Ver o que está sob o breu | Sim | Não | Não |
| Mudar a névoa (cena e áreas) | Sim | Não | Não |
| Criar, editar, enviar e recolher pistas | Sim | Não | Não |
| Guardar pista visível no mapa | Não se aplica | Sim | Não se aplica |
| Apresentar pista ao grupo | Não se aplica | Sim | Não |
| Ver salas, notas de salas, `contextoMestre` e `destinoMapaId` | Sim | Não | Não |
| Iniciar/encerrar combate e avançar turno | Sim | Só encerrar o próprio turno | Não |
| Tocar trilha e mudar o volume da mesa | Sim | Não | Não |
| Mudar o próprio volume ou silenciar | Sim | Sim | Não se aplica |
| Editar ficha | Sim | Sim | Ver, se `fichasVisiveis` estiver ligado |
| Escudo do mestre, guia de cena e catálogo `gm_items` | Sim | Não (`403`) | Não (`403`) |

## Limitações atuais conhecidas

A lista única de limitações (incluindo o que é exclusivo do computador no celular do mestre) é mantida no [Guia do design](guia-do-design.md#limitações-conhecidas):

- **Só no computador (mestre):** ferramentas de desenho/preparação de cena na mesa (**Névoa**, **Salas**, **Props**, **Mapa/grade** e **Breu**). No celular, o mestre conduz a sessão por `Mapa`, `Controle`, `Guia`, `Pistas` e `Chat`, e uma faixa fixa (`client/src/mesa/celular/Aviso.tsx`) lembra dessa restrição. O jogador não tem nenhuma limitação no celular.
- **Dados físicos:** o app confia no resultado informado pelo jogador, marcando o registro como `Dados físicos` para transparência com o mestre.
- **Áudio no navegador:** navegadores bloqueiam reprodução automática sem interação; a mesa exibe o aviso para ativar o som quando necessário.
- **Propriedade intelectual:** Ordem Paranormal pertence a terceiros; uso privado entre amigos tem risco baixo, mas publicação comercial exigiria licença.
