# Conferência requisito por requisito

Relatório final de validação pós-Fase 4 (`#127`) · 02/12/2026 · números e evidências atualizados depois da Fase 3 (investigação por perícia e tranca, `#193` a `#199`) em 04/12/2026 (`#211`)

## Resumo da validação

- **Base verificada:** `main` depois da Fase 3 (migração `0031_poi_oculto.sql`, regras **Ordem Paranormal 2 v1.1**).
- **Evidências automatizadas executadas:**
  - `pnpm test:coverage`: **112 arquivos / 1179 testes** passando, com **100% de cobertura** em `shared/src/regras/**/*.ts` e `shared/src/schemas/ficha-op2.ts`, incluindo `server/src/exemplos-das-regras.test.ts` (exemplos de `docs/regras-do-jogo.md`).
  - `pnpm test:e2e`: **5/5 cenários Playwright** passando contra o servidor real:
    - `e2e/jogador.spec.ts` em `1440×900` e `390×844`;
    - `e2e/mestre.spec.ts` em `1440×900`, com prova de isolamento do Escudo;
    - `e2e/investigacao.spec.ts` em `1440×900` e `390×844`: mestre e jogador em navegadores diferentes passam por Investigar, Examinar, Destrancar e Arrombar no mesmo ponto, e o tráfego do jogador é conferido para não receber senha, DT, PA nem contexto do mestre. Os dados dessa jornada vêm de uma fila controlada que só existe no servidor de teste (veja `docs/arquitetura-tecnica.md`, "Ponta a ponta").
  - `pnpm lint`, `pnpm format:check`, `pnpm typecheck` e `pnpm build`: todos passando sem erros.

### Distribuição dos 66 requisitos avaliados

| Status | Quantidade | Códigos |
| --- | --- | --- |
| **Feito** | **60** | RF-01, RF-03, RF-05..RF-24, RF-30..RF-33, RF-35..RF-38, RF-40..RF-47, RF-50..RF-52, RF-54..RF-60, RF-62, RF-70..RF-74, RF-80..RF-81, RF-83..RF-93 |
| **Parcial** | **6** | RF-04, RF-34, RF-53, RF-61, RF-63, RF-82 |
| **Em andamento** | **0** | — |
| **Simulado** | **0** | — |
| **Não feito** | **0** | — |

## Conferência detalhada (RF-01 a RF-93)

| Código | Status | Onde está no código | Evidência / Observação |
| --- | --- | --- | --- |
| RF-01 | **Feito** | `client/src/pages/NovoCaso/`, `server/src/http/campanhas/` | `NovoCaso.test.tsx`, `mestre.spec.ts` |
| RF-03 | **Feito** | `client/src/pages/Casos.tsx` | `Casos.test.tsx` (situação, papel, busca) |
| RF-04 | **Parcial** | `client/src/pages/NovoCaso/`, `campaigns` | Grava gancho, tom, formato, nível, DT, dados físicos, fichas visíveis, agenda e convites; **não** tem capa personalizada nem “tipo de personagens” separado |
| RF-05 | **Feito** | `client/src/pages/Convite.tsx`, `server/src/http/convites/` | `Convite.test.tsx`, `jogador.spec.ts`, `mestre.spec.ts` |
| RF-06 | **Feito** | `client/src/pages/Casos/`, `server/src/http/campanhas/dossie.ts` | `Dossie.test.tsx` (diário, quadro com barbantes, objetivos, linha do tempo) |
| RF-07 | **Feito** | `client/src/pages/Criar/` | `Criar.test.tsx` (5 etapas, trava em `d10`/`d8` e passos), `jogador.spec.ts` |
| RF-08 | **Feito** | `client/src/pages/Ficha/`, `client/src/pages/Escudo/index.tsx` | `Ficha.test.tsx` (ficha em branco completa) |
| RF-09 | **Feito** | `client/src/pages/Ficha/Edicao.tsx` | `Ficha.test.tsx` (avisos sem bloquear) |
| RF-10 | **Feito** | `client/src/ui/EnviarImagem.tsx`, `server/src/http/uploads/` | `EnviarImagem.test.tsx`, `uploads.test.ts` |
| RF-11 | **Feito** | `server/src/http/personagens/`, `server/src/mesa/` | Atualização imediata do token na mesa e grupo |
| RF-12 | **Feito** | `client/src/pages/Ficha/`, `server/src/http/personagens/testes.ts` | `Tela.test.tsx`, `testes.test.ts` |
| RF-13 | **Feito** | `client/src/pages/Ficha/`, `server/src/http/personagens/pistas.ts` | `Tela.test.tsx` (carga, notas, ferimentos, pistas) |
| RF-14 | **Feito** | `client/src/mesa/MapaUpload.tsx`, `server/src/http/uploads/mapa.ts` | `mestre.spec.ts` (upload PNG real, ativação, grade) |
| RF-15 | **Feito** | `client/src/mesa/Palco.tsx`, `client/src/mesa/painel/` | Ferramentas mover, medir, marcar, breu, névoa, sala, pista, grade e encaixe |
| RF-16 | **Feito** | `shared/src/permissoes.ts`, `server/src/mesa/` | `permissoes.test.ts`, `socket.test.ts`, `jogador.spec.ts` |
| RF-17 | **Feito** | `shared/src/mesa/breu.ts`, `server/src/mesa/` | `breu.test.ts`, `socket.test.ts` (recusa destino no breu) |
| RF-18 | **Feito** | `client/src/mesa/Tokens.tsx`, `client/src/mesa/Palco.tsx` | `jogador.spec.ts` (setas do teclado), `projecao.test.ts` (token oculto) |
| RF-19 | **Feito** | `client/src/mesa/painel/Npcs.tsx`, `token.gather` | Modelos prontos, upload e “Trazer o grupo” |
| RF-20 | **Feito** | `client/src/mesa/Props.tsx`, `client/src/mesa/painel/NovoProp.tsx` | Props prontos e enviados abaixo dos tokens |
| RF-21 | **Feito** | `client/src/mesa/Props.tsx`, `prop.update` | Mover, girar, redimensionar, duplicar, travar e ordenar só pelo mestre |
| RF-22 | **Feito** | `client/src/mesa/painel/Breu.tsx`, `darkness.*` | `mestre.spec.ts` (cobrir tudo e revelar por sala) |
| RF-23 | **Feito** | `client/src/mesa/Breu.tsx`, `shared/src/mesa/projecao.ts` | `projecao.test.ts` (oculta tokens/props sob breu) |
| RF-24 | **Feito** | `client/src/mesa/Palco.tsx` (`onDrop`) | Arrastar e soltar imagem cria token (mestre) ou troca imagem (jogador) |
| RF-30 | **Feito** | `client/src/mesa/CartaoPoi.tsx`, `poi.investigate` | Revelação automática por `DT ≤ faces(perícia)` gravada em `poi_discoveries`; `investigacao.spec.ts` (Percepção d6 revela só a DT 6, Pesquisa d4 não revela nada) |
| RF-31 | **Feito** | `client/src/mesa/CartaoPoi.tsx`, `poi.investigate` | Examinar (−1 PD sem novidade) e Interagir; `investigacao.spec.ts` (Examinar alcança a DT 10 e, sem nada pendente, falha com −1 PD) |
| RF-32 | **Feito** | `shared/src/mesa/projecao.ts` (`PoiParaJogador`) | `projecao.test.ts` (tarja sem texto nem DT); `investigacao.spec.ts` confere o tráfego Socket.IO do jogador |
| RF-33 | **Feito** | `shared/src/regras/op2/desafios.ts`, `poi_challenges` | `desafios.test.ts` (100% cobertura); tranca com senha, Destrancar e Arrombar (`#195` a `#197`) na `investigacao.spec.ts` |
| RF-34 | **Parcial** | `docs/regras-do-jogo.md`, `client/src/conteudo/` | Regras de Recapitular/Compartilhar disponíveis no Arquivo; **sem** botão dedicado no cartão de POI (feito via teste manual de Intuição/Pesquisa) |
| RF-35 | **Feito** | `client/src/mesa/painel/ModalCombate.tsx`, `OrdemDaRodada.tsx`, `combat.*` | `mestre.spec.ts` (iniciar, passar rodada, encerrar) e limite de turno no combate |
| RF-36 | **Feito** | `client/src/mesa/painel/DadosETestes.tsx`, `Resultado.tsx` | `jogador.spec.ts` (desktop e celular) |
| RF-37 | **Feito** | `client/src/mesa/Chat.tsx`, `chat.send` | `ChatERegistro.test.tsx` (público, sussurro, narração) |
| RF-38 | **Feito** | `client/src/mesa/medicao.ts`, `board.ping` | `medicao.test.ts` e pulso sincronizado na mesa |
| RF-40 | **Feito** | `client/src/mesa/painel/Pistas.tsx`, `clue.create` | `mestre.spec.ts` (nota secreta nunca enviada ao jogador) |
| RF-41 | **Feito** | `shared/src/mesa/projecao.ts` | `projecao.test.ts`, `mestre.spec.ts` |
| RF-42 | **Feito** | `client/src/mesa/painel/Pistas.tsx`, `clue.send`/`revoke` | `jogador.spec.ts` |
| RF-43 | **Feito** | `client/src/mesa/CartaoPista.tsx`, `clue.take` | Guardar pista visível no inventário |
| RF-44 | **Feito** | `client/src/pages/Mesa/` (aba Pistas desktop e celular) | `jogador.spec.ts` (desktop e celular) |
| RF-45 | **Feito** | `clue.present`, `session_log` | `jogador.spec.ts` (evento `clue.presented` e texto “apresentada por…”) |
| RF-46 | **Feito** | `client/src/mesa/Registro.tsx` | `ChatERegistro.test.tsx` (contador de novidades) |
| RF-47 | **Feito** | `client/src/pages/Ficha/`, `server/src/http/personagens/pistas.ts` | Lista pistas recebidas na ficha |
| RF-50 | **Feito** | `client/src/mesa/painel/Guia.tsx` | `Guia.test.tsx` (abertura editável + narrar no chat) |
| RF-51 | **Feito** | `client/src/mesa/painel/Guia.tsx` | `Guia.test.tsx` (roteiro com checklist) |
| RF-52 | **Feito** | `client/src/mesa/painel/Guia.tsx` | `Guia.test.tsx` (POIs com status verde/dourado e foco no mapa) |
| RF-53 | **Parcial** | `client/src/mesa/painel/Pistas.tsx` | Lista de pistas com visibilidade e posse existe na ferramenta/aba **Pistas**, ao lado do Guia, e não replicada dentro da aba Guia |
| RF-54 | **Feito** | `client/src/mesa/painel/Guia.tsx` | `Guia.test.tsx` (salas com notas e foco) |
| RF-55 | **Feito** | `client/src/mesa/Salas.tsx`, `room.*` | Polígono e notas secretas salvos em `rooms` |
| RF-56 | **Feito** | `shared/src/mesa/projecao.ts` | `projecao.test.ts`, `mestre.spec.ts` (`Porão Secreto` e notas ausentes no jogador) |
| RF-57 | **Feito** | `client/src/pages/Escudo/index.tsx` | `Escudo.test.tsx`, `mestre.spec.ts` (`403` para jogador) |
| RF-58 | **Feito** | `client/src/pages/Escudo/BlocosEditaveis.tsx` | `Escudo.test.tsx` |
| RF-59 | **Feito** | `client/src/pages/Escudo/index.tsx` (Socket.IO + comandos) | `mestre.spec.ts` (sala criada no Escudo revelada na Mesa) |
| RF-60 | **Feito** | `client/src/pages/Escudo/Ameacas.tsx`, `BlocosEditaveis.tsx` | `Ameacas.test.tsx` (presets v1.1 e rolador integrado) |
| RF-61 | **Parcial** | `client/src/pages/Escudo/Relogio.tsx`, `FichasDoMestre.tsx` | Segredos e relógios (2–12) estão no Escudo (`Escudo.test.tsx`); PV/PD do grupo fica no painel esquerdo da Mesa e ganchos nos blocos editáveis |
| RF-62 | **Feito** | `client/src/pages/Escudo/index.tsx` | `Escudo.test.tsx` (Virar o escudo oculta segredos) |
| RF-63 | **Parcial** | `client/src/mestre/EditorPoi.tsx` | Edita POIs na mesa e no Escudo; **não** exibe caixa de prévia separada no layout impresso do livro |
| RF-70 | **Feito** | `client/src/mesa/audio/` | 4 ambientes Web Audio sem arquivo externo |
| RF-71 | **Feito** | `server/src/http/uploads/faixas.ts`, `tracks` | Upload MP3/OGG/WAV com streaming `Range` |
| RF-72 | **Feito** | `client/src/mesa/painel/Trilha.tsx`, `audio.*` | Uma trilha ativa por vez |
| RF-73 | **Feito** | `client/src/mesa/painel/Trilha.tsx`, barra superior da mesa | Volume da mesa + volume individual + aviso de som bloqueado |
| RF-74 | **Feito** | `server/src/mesa/`, `Registro.tsx` | Troca de trilha registrada em `session_log` |
| RF-80 | **Feito** | `client/src/pages/Arquivo/`, `client/src/pages/Escudo/Itens.tsx` | `Arquivo.test.tsx`, `Itens.test.tsx` |
| RF-81 | **Feito** | `client/src/mesa/Inventario.tsx`, `shared/src/regras/op2/ficha.ts` | Carga `5 + faces(Físico)` com aviso de sobrecarga |
| RF-82 | **Parcial** | `client/src/pages/Perfil.tsx`, `server/src/http/perfil.ts` | Conta, Dados e mesa, Som e Privacidade (`Perfil.test.tsx`); **fora do escopo:** conquistas, tema papel, estilo de dados e avisos de conteúdo |
| RF-83..87 | **Feito** | `client/src/ui/ModoDados.tsx`, `ModalDadosFisicos.tsx`, `test.report` | `ModoDados.test.tsx`, `testes.test.ts` |
| RF-88 | **Feito** | `client/src/mesa/NevoaDaMembrana.tsx`, `painel/Nevoa.tsx` | `NevoaDaMembrana.test.tsx`, `mestre.spec.ts` |
| RF-89 | **Feito** | `client/src/mestre/EditorPoi.tsx`, `pois.destino_map_id` | Troca de mapa oculta do jogador (`projecao.test.ts`) |
| RF-90 | **Feito** | `client/src/pages/Personagens.tsx`, `memberships.character_id` | `Personagens.test.tsx` |
| RF-91 | **Feito** | `client/src/app/AppLayout.tsx` | `AppLayout.test.tsx` (barra comum e notificações) |
| RF-92 | **Feito** | `server/src/http/auth/`, `client/src/pages/acesso/` | `acesso.test.tsx`, `jogador.spec.ts`, `mestre.spec.ts` |
| RF-93 | **Feito** | `server/src/http/campanhas/sessoes.ts`, `resumo.ts`, `perfil.ts` | Sessões, diário/resumo, exportação JSON e exclusão de conta |

## Diferenças encontradas (itens `Parcial`)

Nenhuma diferença bloqueia uma sessão real de jogo. Todas são simplificações conscientes ou melhorias opcionais para backlog futuro:

1. **RF-04 (Capa e tipo de personagens no Novo Caso):** o caso usa cor/tom e número (`Caso nº ...`) sem upload de capa dedicada.
2. **RF-34 (Recapitular e Compartilhar):** sem botão dedicado no cartão de POI; jogadores rolam Intuição/Pesquisa normalmente pela ficha ou painel de testes.
3. **RF-53 (Pistas no Guia):** pistas ficam centralizadas na aba/ferramenta **Pistas** ao lado do **Guia**, evitando duplicação na interface.
4. **RF-61 (PV/PD do grupo e ganchos no Escudo):** PV/PD do grupo fica visível ao vivo no painel esquerdo da Mesa (onde é mais consultado durante a sessão), enquanto o Escudo concentra segredos e relógios.
5. **RF-63 (Prévia de POI no formato do livro):** o editor já mostra todos os campos estruturados e o cartão real da mesa serve de visualização.
6. **RF-82 (Perfil simplificado):** removidos do escopo conquistas, tema claro “papel”, estilo visual de dados e avisos de conteúdo para manter foco no essencial da sessão.

## Leitura cruzada dos documentos (contradições corrigidas)

Na revisão cruzada entre `produto-e-funcionalidades.md`, `arquitetura-tecnica.md`, `regras-do-jogo.md`, `guia-do-design.md`, `servidor.md` e `README.md`, foram corrigidas as seguintes divergências:

1. **Faixa de requisitos:** `arquitetura-tecnica.md` citava `RF-01 a RF-82` e `README.md` citava `RF-01 a RF-87`, enquanto o catálogo já ia até `RF-89` (agora unificado em `RF-01` a `RF-93`).
2. **Regra da Gambiarra (v1.1):** `arquitetura-tecnica.md` ainda descrevia a regra antiga (`Máquinas ou Crime, custa 2 PV`); alinhada com `regras-do-jogo.md` e o código (`Máquinas ou Tecnologia`, sem custo de PV).
3. **Recuperação de senha:** `arquitetura-tecnica.md` afirmava que recuperação por e-mail ficaria para depois; atualizado para refletir `password_resets` e `/redefinir-senha` (ativo quando `SMTP_URL` está configurado, com fallback manual sem SMTP).
4. **Status do protótipo obsoleto:** `produto-e-funcionalidades.md` ainda trazia a tabela “Status no protótipo” marcando tudo como “Sim” e citando multiplayer simulado, dados só no navegador e habilidades provisórias; substituído pela tabela real em 5 estados e pela lista única de limitações alinhada ao `guia-do-design.md`.
5. **Schema do banco:** `arquitetura-tecnica.md` agora cobre todas as 28 tabelas até a migração `0027_conta_e_perfil.sql`, incluindo `memberships.character_id`, `characters.campaign_id` nulo, `game_systems` só `op2` (`0025`) e remoção de `campaigns.rodadas` (`0021`).
6. **Nome do canvas:** `design/fonte/canvas.json` foi atualizado de `LIMIAR — Telas finais` para `MEMBRANA — Telas finais` (sem ocorrências restantes de `Taverna Arcana`).
