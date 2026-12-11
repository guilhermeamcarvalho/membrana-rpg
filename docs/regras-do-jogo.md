# Regras e sistemas de jogo

Esta documentação descreve as regras que o motor do Membrana implementa, alinhadas ao **Ordem 2 · Livro de Regras da Mesa — Versão 1.2 (Dezembro de 2026)**.

## Como funciona um teste

Um teste soma o dado do **atributo** e o dado da **perícia** contra uma **DT** (Dificuldade do Teste). Se `total ≥ DT`, o teste passa. A DT padrão do livro é **7**, mas o app nunca a usa sozinho: o mestre escolhe a DT de cada teste (num teste rolado sem ela, define depois de ver o total).

| DT | Dificuldade |
| --- | --- |
| 4 | Trivial |
| 6 | Fácil |
| 7 | Padrão |
| 8 | Exige atenção |
| 10 | Difícil |
| 13 | Muito difícil |
| 16 | Quase impossível |

| Regra | Como o motor resolve |
| --- | --- |
| Rolagem | Dado do atributo + dado da perícia |
| Teste oposto | Vence o maior total; empate favorece quem defende/resiste; sucesso crítico vence (ambos críticos → defensor) |
| Dados extras | Bônus (barra de perfil, habilidades) somam dados; rola-se no máximo 4 dados e contam os **3 maiores** |
| Sucesso crítico | 2+ dados que contaram com mesmo valor **≥ 6**: passa sempre; em investigação revela +1 informação; com arma Precisa soma +d6 no dano |
| Falha crítica | **Todos** os dados em 1 (incluindo descartado): falha sempre e rola **1d8** na tabela abaixo |
| RA e RB | Rolagem alta (maior dado que contou) e rolagem baixa (menor dado que contou), usadas em dano, cura e desafios |
| Passos de dado | `d4 < d6 < d8 < d10 < d12` (d20 só em casos paranormais raros). Modificadores somam passos antes de rolar, limitados a `d4..d12`. Passo que cita um **atributo** entra no dado do atributo; os demais entram no dado da **perícia** |
| Ajuda | Aliado com perícia ≥ d6 gasta a ação para dar **+1 passo** (ajudante d6/d8) ou **+2 passos** (ajudante d10/d12). Não acumula |

### Falha crítica (1d8)

| d8 | Resultado | Efeito |
| --- | --- | --- |
| 1 | Vexame | Nada muda na ficha |
| 2 | Machucado | Físico −1 passo até o fim da cena |
| 3 | Desatenção | Mente −1 passo até o fim da cena |
| 4 | Irritação | Emoção −1 passo até o fim da cena |
| 5 | Acidente | Perde `d4` PV |
| 6 | Frustração | Perde `d4` PD |
| 7 | Perda | Perde um item (o jogador escolhe qual) |
| 8 | Sem efeito | Nada além da falha |

### Dados físicos

Quem prefere rolar dados reais marca **Dados físicos** na criação, na ficha ou na mesa. O app calcula os dados a rolar (com Ajuda, barra de perfil e habilidades) e aplica as mesmas regras de críticos, falha crítica e efeitos.

## Exemplos de cálculo

Todos os exemplos abaixo usam a ficha de exemplo do **Davi Rocha** (nível 2, **Executor**, **Técnico**, Físico `d8`, Mente `d6`, Emoção `d6`, Máquinas `d10`, Luta `d8`, PV `17/17`, PD `11/13`, Ímpeto `1/3`). A tabela abaixo é lida e executada diretamente pela suíte de testes (`server/src/exemplos-das-regras.test.ts`): mudar qualquer número aqui sem refletir a regra quebra o CI.

1. **Teste comum (sucesso):** Davi testa **Máquinas** (`d6 + d10`) contra DT `7` e rola `5` e `9`. Total `14` (`RA = 9`, `RB = 5`) → **sucesso**. PV continua `17` e Ímpeto continua `1`.
2. **Teste comum (falha em Físico):** Davi testa **Luta** (`d8 + d8`) contra DT `10` e rola `2` e `4`. Total `6` (`RA = 4`, `RB = 2`) → **falha**. Como é Executor falhando em teste de Físico, ganha +1 de Ímpeto (`1 → 2`).
3. **Sucesso crítico:** Davi testa **Luta** (`d8 + d8`) contra DT `16` e rola `6` e `6`. Total `12` (`RA = 6`, `RB = 6`): mesmo abaixo da DT `16`, o par de `6` garante **sucesso crítico** (`critico`).
4. **Falha crítica (1d8):** Davi testa **Luta** (`d8 + d8`) contra DT `7` e rola `1` e `1`. Total `2` (`RA = 1`, `RB = 1`) → **falha crítica** (`falhaCritica`). No `d8` sai `5` (**Acidente**) e no `d4` sai `3`: perde `3` PV (`17 → 14`) e, pela falha em Físico, Ímpeto sobe para `2`.
5. **Ímpeto (+d4):** Davi gasta `1` de Ímpeto em **Luta** (`d8 + d8 + d4`) contra DT `10` e rola `4`, `3` e `4`. Total `11` (`RA = 4`, `RB = 3`) → **sucesso**. Ímpeto vai de `1` para `0`.
6. **Ímpeto + Gambiarra (4 dados, contam os 3 maiores):** Davi arma **Ímpeto** (`+d4`) e **Gambiarra** (`+d4`) em **Máquinas** (`d6 + d10 + d4 + d4`) contra DT `16` e rola `5`, `9`, `3` e `2`. O menor dado (`2`, da Gambiarra) é descartado; somam-se os 3 maiores (`5 + 9 + 3 = 17`, `RA = 9`, `RB = 3`) → **sucesso**. Ímpeto vai de `1` para `0` e PV permanece `17` (Gambiarra não custa PV).
7. **Ímpeto (gastar 3 para subir atributo):** Com Ímpeto `3/3`, Davi gasta `3` espaços para subir **Mente** em +1 passo até o fim da cena: Mente vai de `d6` para `d8` e Ímpeto vai para `0`.

### Tabela de conferência dos exemplos

| Exemplo | Perícia | DT | Extras | Rolagens | Falha (d8/d4) | Total | RA | RB | Veredito | PV final | Ímpeto final |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Teste comum (sucesso) | maquinas | 7 | - | 5, 9 | - | 14 | 9 | 5 | sucesso | 17 | 1 |
| Teste comum (falha em Físico) | luta | 10 | - | 2, 4 | - | 6 | 4 | 2 | falha | 17 | 2 |
| Sucesso crítico | luta | 16 | - | 6, 6 | - | 12 | 6 | 6 | critico | 17 | 1 |
| Falha crítica (Acidente) | luta | 7 | - | 1, 1 | 5/3 | 2 | 1 | 1 | falhaCritica | 14 | 2 |
| Ímpeto (+d4) | luta | 10 | impeto | 4, 3, 4 | - | 11 | 4 | 3 | sucesso | 17 | 0 |
| Ímpeto e Gambiarra (4 dados) | maquinas | 16 | impeto, gambiarra | 5, 9, 3, 2 | - | 17 | 9 | 3 | sucesso | 17 | 0 |

## Criação de personagem, atributos e perícias

- **Nível 1 (campanha):** 5 passos de atributo (partindo de `d4`, máx. `d10`), 7 passos de perícia (partindo de `d4`, máx. `d8`), `PV + PD = 28`.
- **Nível 2 (one-shot):** 5 passos de atributo, 8 passos de perícia, `PV + PD = 30`.
- **Troca 1-por-1 opcional:** pode trocar 1 passo de atributo por 1 passo de perícia (ou vice-versa) uma vez na criação.
- **Vida (PV) e Sanidade (PD):**
  - `PV = 8 + faces(Físico)` (±2 ajuste opcional)
  - `PD = 28 − PV` no nível 1 (`+2` pontos entre PV/PD a cada nível acima do 1; no motor padrão `+1 PV / +1 PD` por nível extra)
  - **Ocultista** começa com NEX 1, **−2 PD máximos** e escolhe um: ritual de 1º círculo, poder paranormal I ou item amaldiçoado.
- **Carga:** `5 + faces(Físico)` espaços. Passar do limite sobrecarrega; passar do dobro imobiliza.

### Equipamento inicial

Não depende da missão: cada jogador escolhe da lista do Cap. 1 conforme o nível (roupas e objetos pessoais não contam). Uma escolha de categoria maior pode virar uma menor; arma de fogo vem com um pacote de munição; respeite a carga; item que não existe na época vira o equivalente. O Herdeiro leva 2 itens comuns a mais, e os Recursos da organização (Cap. 3) somam itens a cada missão.

| Nível | Comuns (cat. 0) | Restritos (cat. I) | Militares (cat. II) |
| --- | --- | --- | --- |
| 1 e 2 | 4 | — | — |
| 3 e 4 | 4 | 1 | — |
| 5 e 6 | 5 | 2 | — |
| 7 e 8 | 5 | 2 | 1 |
| 9 e 10 | 6 | 3 | 1 |

### As 20 perícias

| Atributo | Perícias |
| --- | --- |
| Físico (7) | Acrobacia, Atletismo, Crime, Furtividade, Luta, Pontaria, Vigor |
| Mente (8) | Aptidão (Artes, Atualidades, Burocracia, Exatas, Humanas, Tática), Máquinas, Medicina, Ocultismo, Percepção, Pesquisa, Sobrevivência, Tecnologia |
| Emoção (5) | Disciplina, Enganação, Intimidação, Intuição, Persuasão |

**Resistências:** ao corpo → Vigor; reação rápida → Acrobacia; à mente → Disciplina; mentira/ilusão → Intuição; força bruta → Atletismo.

## Perfis e barras especiais

| Perfil | Barra | Como enche | Gastar 1 | Gastar 3 (especial) |
| --- | --- | --- | --- | --- |
| Executor | **Ímpeto** (3; 4 no nv 7) | Ao falhar em teste de **Físico** | `+d4` em um teste | Sobe um atributo **+1 passo** até o fim da cena |
| Analista | **Plano** (3) | Ao falhar em teste de **Mente** | `+d4` em um teste | Mestre revela a próxima informação de um POI já investigado, sem teste nem ação |
| Vigilante | **Reflexo** (3; 4 no nv 10) | Ao ser atacado ou surpreendido | `+d4` em um teste de esquiva | Realiza uma ação importante fora do seu turno (custa **2** no nível 10) |

## As 17 ocupações

Cada ocupação traz uma habilidade inicial, uma especialização (a partir do nível 3) e duas perícias sugeridas (não concedem passos gratuitos).

| Ocupação | Habilidade | Resumo | Especialização |
| --- | --- | --- | --- |
| Acadêmico | Foco mental | 2 PD → +d4 em Mente | Método (1 PD) |
| Agente de saúde | Primeiros socorros | Medicina DT 7 → cura RB (1×/cena/aliado) | Cirurgião (cura RA) |
| Artista | Língua de prata | +d4 em Enganação | Plateia na mão (+Persuasão e Artes) |
| Atleta | Fôlego | +d4 Acrobacia/Atletismo (não ataque/esquiva) | Alto rendimento (+esquiva) |
| Criminoso | Mão leve | +d4 em Crime + item escondido | Profissional (+Furtividade, +1 destrancar) |
| Explorador | Golpe furtivo | +d6 dano contra alvo que não te viu/em combate | Golpe certeiro (+d8, Caído/Agarrado) |
| Gente do campo | Trilhas e rumos | Ignora terreno difícil natural + d4 rastrear/orientar | Conhece a terra (toda Sobrevivência + grupo) |
| Hacker | Motor de busca | 1×/cena usa Tecnologia ao investigar POI | Acesso remoto (2×/cena, sem toque) |
| Herdeiro | Patrocínio | +2 itens comuns + 1×/sessão resolve com dinheiro | Portas abertas (2×/sessão, +d4 Persuasão) |
| Investigador | Faro | 1×/cena examinar não custa PD | Fonte segura (2×/cena) |
| Líder | Comando | Ajuda à distância com Aptidão (Tática) | Leitura de batalha (Mente+Tática DT 7) |
| Ocultista | Iniciado | NEX 1 e −2 PD + escolhe 1: ritual de 1º círculo, poder paranormal I ou item amaldiçoado | Estudo dirigido (+1 opção do Iniciado) |
| Policial | Patrulha | +d4 Percepção (emboscada); tiros contra você DT 8 | Treinamento tático (+d4 esquiva) |
| Religioso | Palavra de conforto | 1×/cena ação → aliado recupera d4 PD | Fé que sustenta (d6 PD, inclusive em si) |
| Soldado | Em posição | 1ª rodada move/saca grátis + d4 no 1º ataque | Veterano (+d4 todos ataques 1ª rd, sem Abalado) |
| Técnico | Gambiarra | +d4 Máquinas/Tecnologia + 5s hack técnico | Tudo tem um jeito (+d4 destrancar, +1 tent.) |
| Trabalhador braçal | Força bruta | +d4 sustentar/arrombar sem gastar PV | Braço de ferro (+agarrar/empurrar/soltar) |

## Combate, limites e descanso

- **Iniciativa:** **Físico + Percepção**. Em empate, personagem jogador age antes de NPC.
- **Turno:** 1 ação importante + 1 ação menor (ou 2 menores) + livres; 1 reação/rodada (Esquivar, Revidar ou **Bloquear** com escudo); movimento 6 quadrados (9 m), correr 12 quadrados.
- **Corpo a corpo:** Luta vs reação do alvo (Esquivar com Acrobacia ou Revidar com Luta), ou vs **DT 7** (sem reação, ou com reação **Bloquear** usando escudo, que reduz **3** em vez de 1 somado à outra proteção; não vale contra rituais, fogo e explosões).
- **À distância:** Pontaria vs DT 7 (DT 10 cobertura parcial); sem esquiva/revide (pode **Bloquear** com escudo, reduzindo **3** se acertar); −1 passo em corpo a corpo.
- **Alvo indefeso:** corpo a corpo ou **tiro à queima-roupa** (alvo ao seu lado) acerta automaticamente (dano = soma dos dois dados do teste + bônus da arma); tiro de mais longe continua contra DT 7. No app, indefeso é quem está incapacitado ou Inconsciente; a queima-roupa pede os dois tokens lado a lado no mapa (sem mapa, o tiro vai contra DT 7).
- **Ordem do cálculo de dano:** `(RA + arma + bônus) → metade, se houver → − proteção (mín. 0) → dobro se fraco ao elemento` (desarmado usa `RB`; arredonde sempre para baixo).
- **0 PV (PCs):** Inconsciente e morrendo. No turno dele, em vez de agir, faz **Vigor DT 7**: **3 sucessos** estabiliza sozinho (Inconsciente até o fim da cena), **3 falhas** morre. Cada dano sofrido conta 1 falha; golpe corpo a corpo ou tiro à queima-roupa dado de propósito mata na hora. Um aliado ao lado estabiliza com Medicina DT 10 (ação importante) ou acorda com qualquer cura; ao estabilizar ou acordar, as marcas se apagam. NPCs morrem a 0 PV (letal) ou ficam Inconscientes até o fim da cena (não letal). No app, todo dano é letal: o NPC a 0 PV fica `morto`; para capturar vivo, o mestre usa "Reativar" no ⋯ do card, que tira a morte. No app, quem morre mantém a vez para o Vigor ("Lutar pela vida", `combat.deathSave`), o card conta as marcas, o dano anota falha (`ajustarVida`) e o ataque em quem morre, corpo a corpo ou à queima-roupa, é a execução; o mestre estabiliza com `combat.stabilize`. A morte vai para a ficha (`morto`): o personagem fica de fora dos combates novos, e só o mestre desfaz (na ficha, no Desfazer do ajuste ou em "Reativar").
- **Perturbado / 0 PD:** abaixo da metade dos PD (na 1ª vez na cena, até os PD voltarem acima da metade) rola 1d12 na tabela de **Esgotamento mental** (efeito mecânico na mesa); a 0 PD rola **Disciplina DT 7** (+3 por teste) ou entra em colapso mental (volta com trauma; na 2ª vez não volta).
- **Descanso:** **Pausa** (1 ação: Curativo d4+1/d6+2 PV, Respirar fundo d4+1 PD, Conversar +1 PD cada) ou **Interlúdio** (2 ações diferentes: Dormir d4..2d6, Relaxar d6 PD, Cuidar Medicina DT 7 → 2d6 PV, Comer bem, Revisar o caso como se investigasse, Manutenção, Preparar-se).

## Investigação e desafios de acesso

- **Investigar:** rola atributo + perícia de graça; revela todas as informações do ponto com `DT ≤ total` (+1 informação extra em crítico). Sem novidade, **não perde PD**.
- **Examinar:** no lugar do teste, exige perícia em **d6 ou mais** e gasta **1 PD** (0 PD com **Faro** do Investigador 1×/cena, ou 2× com Fonte segura; regra opcional *Investigação generosa*: 1º examinar do ponto não custa PD) para revelar **sem rolar** tudo com `DT ≤ face do dado`.
- **Interagir:** ação livre descrita pelo jogador depois de investigar ou examinar (tenha achado algo ou não), resolvida narrativamente pelo mestre.
- **Recapitular / Compartilhar:** Intuição DT 10 / Pesquisa ou Intuição DT 10 (1×/cena em sucesso).
- **Desafios:** Destrancar (exige Crime **d6** ou mais e **gazuas**; adivinha a senha sem rolar; no combate, `d6 = 2 .. d12 = 5` tentativas/rodada, `−1` sem gazuas, `±1` por `+d4`/`±1 passo` em Crime, mínimo 1; o limite de tentativas é da tranca e, passado, ela emperra), Arrombar (**Luta** (casa: o livro usa Atletismo), −1 PV pago antes de tentar (sem PV, não arromba; Força bruta não paga e soma +d4), soma o **RA** de cada sucesso até a PA; vale com a tranca emperrada; não exige Crime; no combate, gasta a ação importante), Hack técnico (Tecnologia + conta em 10s), Hack social (Intuição), Alcançar (Acrobacia seguro/arriscado), Sustentar (Atletismo, 1 PV, −1 passo/rodada).

## Evolução, O Outro Lado e Ameaças

- **Níveis 1–10:** definidos em `shared/src/regras/op2/evolucao.ts` (9 caminhos de perfil, 5 caminhos paranormais, especializações).
- **O Outro Lado:** definido em `shared/src/regras/op2/paranormal.ts` (5 elementos e ciclo de fraqueza, 12 poderes paranormais, 28 rituais de 1º a 4º círculo, 8 itens amaldiçoados).
- **Ameaças:** 3 patamares (`Capanga`, `Tenente`, `Chefe` — sem PD nem barra de perfil), 12 criaturas, pessoas/animais e perigos comuns e paranormais disponíveis no Arquivo do app e no Escudo do Mestre.
