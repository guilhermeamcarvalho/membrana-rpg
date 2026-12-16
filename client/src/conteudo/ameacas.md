<!-- Seção do Arquivo. O formato está em client/src/conteudo/index.ts. -->

# Ameaças

icone: sword
ordem: 5

As fichas de ameaças do Livro de Regras (Cap. 8): como ler, os patamares, 12 criaturas paranormais, pessoas e animais, perigos e armadilhas. NPCs não têm barra de perfil nem PD: quando um efeito pede PD, eles fazem **Disciplina**.

## Como ler uma ficha

categoria: Regra
resumo: cabeçalho, atributos, presença, ataques, habilidades, fraqueza e comportamento
selo: Oficial
etiquetas: Sem PD; Fraqueza; Presença

Ameaças usam uma ficha curta, feita para o mestre consultar no meio da cena. NPCs não ficam morrendo em 0 PV: morrem com dano letal e desmaiam até o fim da cena com dano não letal (Cap. 4, "0 PV de NPCs").

- **Cabeçalho:** nome, elemento e patamar (capanga, tenente ou chefe).
- **Atributos:** Físico, Mente, Emoção. PV, proteção e movimento (em quadrados por ação menor).
- **Perícias:** só as que vão rolar. As outras valem d4.
- **Presença:** a DT de Disciplina para quem a vê pela primeira vez na cena, ou é atacado por ela pela primeira vez, mesmo sem vê-la; e o dano mental de quem falhar (Cap. 4).
- **Ataques mentais:** a criatura não rola. O alvo faz Disciplina contra a DT do patamar e, se falhar, sofre o dano mental indicado (normalmente o do patamar).
- **Ataques:** o teste (atributo + perícia) e o dano. Corpo a corpo, é um teste oposto contra a reação do alvo; à distância, contra DT 7 (Cap. 4).
- **Habilidades:** no máximo três. Toda resistência usa a DT do patamar: capanga 5, tenente 7, chefe 10.
- **Fraqueza:** o elemento que vence o dela (dano dobrado) e, às vezes, algo específico. Você pode criar fraquezas próprias para a história.
- **Comportamento:** o que ela quer e quando foge, se rende ou muda.

**Dano dobrado** vale para o dano todo do golpe ou ritual do elemento certo, **depois de tirar a proteção**. Se o alvo resistiu e sofreria metade, metade e dobro se cancelam: o dano fica normal.

## Patamares de ameaça

categoria: Patamar
resumo: Capanga (1 pt), Tenente (4 pts) e Chefe (8 pts)
selo: Oficial
etiquetas: Nível 2 base; DT 5, 7 e 10

Os valores são para grupos de nível 2; para cada dois níveis acima disso, some **+4 PV** e suba **um passo na perícia de ataque** (máximo d12). Os pontos montam o encontro (Cap. 7).

| Patamar | Pontos | Físico · Mente · Emoção | PV    | Prot. | Ataque | Dano              | DT do patamar | Dano mental | Especial                                           |
| ------- | ------ | ----------------------- | ----- | ----- | ------ | ----------------- | ------------- | ----------- | -------------------------------------------------- |
| Capanga | 1      | d8 · d4 · d6            | 6–8   | 0–1   | d6     | RA+1 ou +2        | 5             | 1           | Um truque simples. Foge quando metade do bando cai |
| Tenente | 4      | d10 · d6–d8 · d6–d8     | 10–16 | 0–2   | d8     | RA+1 a +3         | 7             | 2           | Um poder uma vez por cena; uma fraqueza clara      |
| Chefe   | 8      | d10 · d8–d10 · d10–d12  | 20–24 | 0–2   | d10    | RA+2, com alcance | 10            | d4          | 2 ou 3 poderes; muda com metade dos PV             |

**Mudança do chefe.** Quando o chefe chega à metade dos PV, algo muda: ataca duas vezes por rodada, se transforma, chama reforços, ou ganha uma segunda barra de PV que só cai com a fraqueza.

## Zumbi de sangue

categoria: Criatura
resumo: Sangue · Capanga · PV 8 · Luta d6 (RA+2)
selo: Comum
etiquetas: Sangue; Fraqueza: Morte; PV 8

Um cadáver de quem morreu com muita dor, deixado para trás, que voltou com fome. Anda em bando e cheira a ferro. Criaturas de Sangue são fortes, rápidas e burras; o perigo está no corpo, não na mente. **Fraqueza: Morte.**

**Físico d8 · Mente d4 · Emoção d6 · PV 8 · Proteção 0 · Movimento 6 · Luta d6 · Atletismo d6 · Presença DT 5 (1 de dano mental).**

- **Ataque:** mordida e garras, Físico + Luta, dano `RA+2`.
- **Fome de sangue:** +1 passo em Luta contra quem está **Sangrando**.
- **Não sente dor:** nunca fica Abalado, Apavorado nem Paralisado.
- **Comportamento:** vai sempre no alvo mais ferido. Não foge.

## Zumbi de sangue bestial

categoria: Criatura
resumo: Sangue · Tenente · PV 16 · Luta d8 (RA+3)
selo: Raro
etiquetas: Sangue; Fraqueza: Morte; PV 16

Um zumbi que comeu o bastante para crescer: maior, mais rápido, curvado como um animal. **Fraqueza: Morte.**

**Físico d10 · Mente d4 · Emoção d6 · PV 16 · Proteção 1 · Movimento 8 · Luta d8 · Atletismo d8 · Percepção d6 · Presença DT 7 (2 de dano mental).**

- **Ataque:** garras, Físico + Luta, dano `RA+3`.
- **Investida:** se correr pelo menos 4 quadrados em linha reta antes de atacar, quem perder o teste oposto também fica **Caído**.
- **Frenesi (uma vez por cena):** ao chegar à metade dos PV, ataca dois alvos ao seu lado com a mesma ação.
- **Comportamento:** caça quem corre. Recua para comer um corpo caído se estiver com menos de 5 PV.

## Aberração de carne

categoria: Criatura
resumo: Sangue · Chefe · PV 24 · dois ataques RA+2
selo: Raro
etiquetas: Sangue; Fraqueza: Morte; PV 24

Dois corpos costurados num só por um ritual que deu errado. Quatro braços, pele em carne viva, duas vozes gritando ao mesmo tempo. **Fraqueza: Morte.**

**Físico d10 · Mente d6 · Emoção d10 · PV 24 · Proteção 2 · Movimento 6 · Luta d10 · Atletismo d8 · Percepção d8 · Presença DT 10 (d4 de dano mental).**

- **Ataques:** quatro braços. Com a ação importante, ataca dois alvos diferentes (um teste para cada), dano `RA+2`.
- **Esmagar:** em vez de causar dano, pode agarrar quem perder o teste. Nas rodadas seguintes, causa `2d6` nele sem teste, com a ação importante.
- **Dor compartilhada:** quando sofre dano, todos ao seu lado fazem Disciplina DT 10; quem falhar sofre 1 de dano mental.
- **Mudança (metade dos PV):** os corpos se rasgam e viram **dois tenentes de 8 PV** cada, com os mesmos atributos, um ataque por rodada e sem Esmagar.
- **Fraqueza extra:** a costura entre os corpos. Atacar a costura tem −1 passo, mas o dano dobra (ou quadruplica, se for de Morte).
- **Comportamento:** quer separar-se, e acha que matar vai ajudar. Fala com os jogadores nas duas vozes, pedindo que acabem com aquilo.

## Esqueleto de lodo

categoria: Criatura
resumo: Morte · Capanga · PV 7 · Luta d6 (RA+1 e Lento)
selo: Comum
etiquetas: Morte; Fraqueza: Energia; PV 7

Um corpo consumido por um lodo preto que ainda o move por dentro. Deixa um rastro escuro por onde passa. Criaturas de Morte são lentas, pacientes e difíceis de matar; o perigo é o desgaste. **Fraqueza: Energia.**

**Físico d8 · Mente d4 · Emoção d4 · PV 7 · Proteção 1 · Movimento 4 · Luta d6 · Vigor d8 · Presença DT 5 (1 de dano mental).**

- **Ataque:** toque de lodo, Físico + Luta, dano `RA+1`, e o alvo fica **Lento** até o fim da próxima rodada.
- **Remonta:** se cair e ninguém espalhar os ossos (uma ação importante ao lado dele), levanta com 3 PV no fim da próxima rodada.
- **Comportamento:** avança devagar e em linha reta. Bloqueia portas e corredores.

## Aracnasita

categoria: Criatura
resumo: Morte · Tenente · PV 12 · Luta d8 (RA+2 e Lento)
selo: Raro
etiquetas: Morte; Fraqueza: Energia; PV 12

Uma aranha do tamanho de um cão, com patas que parecem ponteiros de relógio. Tece teias que fazem o tempo andar mais devagar. **Fraqueza: Energia.**

**Físico d10 · Mente d6 · Emoção d6 · PV 12 · Proteção 1 · Movimento 8, inclusive em paredes e teto · Luta d8 · Furtividade d8 · Percepção d8 · Presença DT 7 (2 de dano mental).**

- **Ataque:** mordida, Físico + Luta, dano `RA+2`. Quem perder faz Vigor DT 7 ou fica **Lento** por 2 rodadas.
- **Teia do instante (uma vez por cena):** lança uma teia numa área de 2 por 2 quadrados a até 6 de distância. Quem estiver nela faz Acrobacia DT 7 ou fica **Agarrado** pela teia (Atletismo DT 7 para sair).
- **Emboscada:** se atacar de um lugar escondido, o alvo está **Surpreendido**.
- **Comportamento:** espera no alto. Ataca quem fica para trás e arrasta para a teia.

## Enraizado

categoria: Criatura
resumo: Morte · Chefe · PV 22 · raízes a 6 quadrados, dois alvos
selo: Raro
etiquetas: Morte; Fraqueza: Energia; PV 22

Uma pessoa que ficou parada tempo demais num lugar tomado pela Morte. Raízes negras saíram do corpo e se espalharam pelo chão, pelas paredes, pelos outros. **Fraqueza: Energia.**

**Físico d10 · Mente d8 · Emoção d10 · PV 22 · Proteção 2 · Movimento 0 (não sai do lugar) · Luta d10 · Percepção d10 · Disciplina d8 · Presença DT 10 (d4 de dano mental).**

- **Ataques:** raízes, Físico + Luta, alcance de 6 quadrados, dano `RA+2`. Ataca dois alvos por rodada.
- **Chão vivo:** todo o lugar é terreno difícil. Quem terminar a rodada sem se mover faz Vigor DT 10 ou fica **Agarrado** pelas raízes.
- **Seiva do tempo:** uma vez por rodada, quando sofrer dano, recupera `d4` PV, a menos que o dano seja de Energia ou fogo.
- **Mudança (metade dos PV):** o rosto da pessoa original aparece no tronco e pede ajuda. Quem tentar conversar (Persuasão DT 10) consegue uma rodada sem ataques dele, e uma informação.
- **Fraqueza extra:** o coração, que fica no tronco. Um ataque com −1 passo que cause 6 ou mais de dano o expõe; depois disso, ele não recupera mais PV.
- **Comportamento:** não persegue ninguém. Quer que fiquem.

## Parasita de culpa

categoria: Criatura
resumo: Conhecimento · Tenente · PV 10 · sussurro mental DT 7
selo: Raro
etiquetas: Conhecimento; Fraqueza: Sangue; Confessar; PV 10

Uma coisa disforme, do tamanho de um gato, que se gruda nas costas de quem carrega uma culpa e cresce com ela. Quase ninguém a vê, a não ser quem ela escolheu. Criaturas de Conhecimento atacam a mente antes do corpo; o perigo é o que elas sabem. **Fraqueza: Sangue.**

**Físico d6 · Mente d8 · Emoção d10 · PV 10 · Proteção 0 · Movimento 6 · Furtividade d10 · Intuição d8 · Enganação d8 · Presença DT 7 (2 de dano mental).**

- **Ataque:** sussurro, ataque mental, alcance curto: Disciplina DT 7; quem falhar sofre 2 de dano mental.
- **Alimentar-se:** cada vez que causa dano mental, recupera a mesma quantidade em PV.
- **Invisível aos outros:** só o hospedeiro e quem usar Terceiro olho (ou passar em Percepção DT 10) a enxergam.
- **Fraqueza extra:** confessar. Se o hospedeiro contar sua culpa em voz alta para alguém, o parasita fica **Exposto** até o fim da cena e não recupera PV.
- **Comportamento:** foge de luz forte e de grupos. Volta quando o hospedeiro está sozinho.

## Rastejador sombrio

categoria: Criatura
resumo: Conhecimento · Tenente · PV 14 · garras a 2 quadrados (RA+2)
selo: Raro
etiquetas: Conhecimento; Fraqueza: Sangue; Luz direta; PV 14

Aquela sensação de estar sendo seguido na rua vazia, que um dia ganhou corpo: comprido, magro, rastejando pelas sombras dos postes. **Fraqueza: Sangue.**

**Físico d10 · Mente d8 · Emoção d6 · PV 14 · Proteção 1 · Movimento 8, só pela sombra · Luta d8 · Furtividade d10 · Percepção d8 · Presença DT 7 (2 de dano mental).**

- **Ataque:** garras longas, Físico + Luta, alcance de 2 quadrados, dano `RA+2`.
- **Entre sombras:** se começar a rodada numa sombra, pode reaparecer em qualquer outra sombra a até 12 quadrados, como ação menor.
- **Sempre atrás:** ataca sempre pelas costas: o primeiro ataque dele numa cena deixa o alvo **Surpreendido**, a menos que alguém tenha olhado para trás (Percepção DT 7).
- **Fraqueza extra:** luz direta. Iluminado por uma lanterna ou ritual Luz, fica **Exposto** e não pode usar Entre sombras.
- **Comportamento:** persegue quem anda sozinho. Some quando o grupo junta as costas.

## Silhueta

categoria: Criatura
resumo: Conhecimento · Chefe · PV 20 · toque RA+2 e 1 mental, ou olhar d6 mental
selo: Raro
etiquetas: Conhecimento; Fraqueza: Sangue; Nome verdadeiro; PV 20

Uma pessoa que perdeu a própria identidade e virou só contorno: um recorte negro em forma de gente, onde o rosto deveria estar há símbolos que se rearranjam. Quem olha demais esquece quem é. **Fraqueza: Sangue.**

**Físico d8 · Mente d10 · Emoção d12 · PV 20 · Proteção 2 · Movimento 6 · Luta d8 · Ocultismo d10 · Intimidação d10 · Disciplina d10 · Presença DT 10 (d4 de dano mental).**

- **Ataques:** toque, Físico + Luta, dano `RA+2` e 1 de dano mental. Ou olhar, ataque mental contra um alvo que a veja, até alcance médio: Disciplina DT 10; quem falhar sofre `d6` de dano mental.
- **Esquecimento:** quem chegar a 0 PD perto dela não sofre colapso na hora: esquece o próprio nome e passa a seguir a Silhueta, até alguém chamá-lo pelo nome (ação importante, Persuasão DT 10).
- **Ordem:** uma vez por rodada, dá uma ordem de uma palavra a quem estiver **Perturbado** (Disciplina DT 10 evita).
- **Mudança (metade dos PV):** os símbolos do rosto viram o nome verdadeiro dela. Quem tiver lido esse nome antes (uma pista da investigação) e o disser em voz alta deixa a Silhueta **Paralisada** por 1 rodada.
- **Comportamento:** fala pouco, sempre perguntas. Quer um rosto, e escolhe o de alguém do grupo.

## Regra do caos

categoria: Regra
resumo: toda criatura de Energia rola d6 no começo da rodada: 1 inesperado, 6 age duas vezes
selo: Oficial
etiquetas: Energia; d6 por rodada

Criaturas de Energia nascem do caos, do acaso e da vontade de mudar a qualquer custo. São imprevisíveis; o perigo é nunca saber o que vem. **Fraqueza de todas: Conhecimento.**

No começo de cada rodada, role `d6` para cada criatura de Energia em cena. No **1**, ela faz algo inesperado em vez do plano (troca de alvo, quebra uma luz, explode um aparelho). No **6**, ela age duas vezes.

## Perturbado de energia

categoria: Criatura
resumo: Energia · Capanga · PV 6 · Luta d6 (RA+1) · Regra do caos
selo: Comum
etiquetas: Energia; Fraqueza: Conhecimento; PV 6

Uma pessoa comum atravessada por Energia demais: olhos com cores que pulsam, dentes brilhando, riso que não para. Segue a **Regra do caos**. **Fraqueza: Conhecimento.**

**Físico d8 · Mente d4 · Emoção d8 · PV 6 · Proteção 0 · Movimento 8 · Luta d6 · Acrobacia d6 · Presença DT 5 (1 de dano mental).**

- **Ataque:** golpes descontrolados, Físico + Luta, dano `RA+1`.
- **Descarga final:** quando chega a 0 PV, explode em faíscas: quem estiver ao lado sofre `d6` (Acrobacia DT 5 evita).
- **Comportamento:** pula de alvo em alvo. Atraído por barulho e luz.

## Anárquico

categoria: Criatura
resumo: Energia · Tenente · PV 14 · forma do momento (d4) · Regra do caos
selo: Raro
etiquetas: Energia; Fraqueza: Conhecimento; PV 14

Alguém que morreu num acidente absurdo, cheio de azar, e voltou como uma figura que muda de forma o tempo todo: ora alta, ora encurvada, ora com braços demais. Segue a **Regra do caos**. **Fraqueza: Conhecimento.**

**Físico d10 · Mente d6 · Emoção d8 · PV 14 · Proteção 1 · Movimento 8 · Luta d8 · Acrobacia d8 · Percepção d6 · Presença DT 7 (2 de dano mental).**

- **Ataque:** forma do momento. Role `d4` antes de atacar: **1** garras (`RA+3`); **2** chicote de luz, alcance 3 quadrados (`RA+2`); **3** choque, Vigor DT 7 ou **Paralisado** (`RA+1`); **4** dois ataques de `RA+1`.
- **Má sorte contagiosa:** uma vez por cena, depois que um personagem rolar, transforma um dado dele em 1.
- **Imune a condições mentais:** não fica Abalado, Apavorado nem é afetado por Enfeitiçar ou Perturbação.
- **Comportamento:** não tem plano. Ataca quem acabou de ter sorte.

## Tempestuoso

categoria: Criatura
resumo: Energia · Chefe · PV 24 · raio RA+2 ou turbilhão 2d6 · Regra do caos
selo: Raro
etiquetas: Energia; Fraqueza: Conhecimento; Padrão; PV 24

Uma tempestade que pensa: um turbilhão de vento, raios e destroços do tamanho de uma sala, com um núcleo de luz roxa no centro. Segue a **Regra do caos**. **Fraqueza: Conhecimento.**

**Físico d10 · Mente d8 · Emoção d10 · PV 24 · Proteção 0 · Movimento 8, voando · Luta d10 · Pontaria d10 · Percepção d8 · Presença DT 10 (d4 de dano mental).**

- **Ataques:** raio, Mente + Pontaria, alcance médio, dano `RA+2`. Ou turbilhão, todos a até 2 quadrados: `2d6`, Acrobacia DT 10 para metade.
- **Destroços:** ataques à distância contra ele têm −1 passo.
- **Corpo de tempestade:** golpes corpo a corpo não o ferem de verdade: só causam metade do dano, a menos que acertem o núcleo.
- **Mudança (metade dos PV):** o núcleo fica visível. A partir de agora, quem atacar o núcleo (ataque com −1 passo) causa dano normal, e dano de Conhecimento quadruplica.
- **Fraqueza extra:** padrão. Quem estudar o movimento dele por uma rodada inteira (Aptidão (Exatas) ou Ocultismo DT 10) prevê o próximo raio: na rodada seguinte, os raios dele têm −1 passo.
- **Comportamento:** destrói o lugar mais do que as pessoas. Some quando o núcleo cai, deixando tudo revirado.

## Pessoas e animais

categoria: Pessoa
resumo: cultista, bandido, policial, mercenário, líder de seita, cão de guarda e enxame de ratos
selo: Comum
etiquetas: Pessoa; Animal; Sem presença; Sem fraqueza de elemento

Nem toda ameaça vem do Outro Lado. Pessoas não têm presença perturbadora nem fraqueza de elemento, mas pensam, mentem e chamam ajuda. Todas se rendem ou fogem quando ficam com 2 PV ou menos, a menos que a ficha diga o contrário.

| Ameaça             | Patamar | F · M · E     | PV  | Prot.      | Ataque                                                              | Especial                                                                                                                                   |
| ------------------ | ------- | ------------- | --- | ---------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Cultista           | Capanga | d6 · d6 · d8  | 6   | 0          | Faca, Luta d6, RA+1                                                 | Fanático: não se rende. Um em cada grupo conhece um ritual de 1º círculo (Emoção + Ocultismo d6).                                          |
| Bandido, segurança | Capanga | d8 · d6 · d6  | 8   | 1          | Porrete ou pistola, Luta ou Pontaria d6, RA+2 ou RA+3               | Chama reforços na primeira rodada se puder.                                                                                                |
| Policial           | Capanga | d8 · d6 · d6  | 8   | 2 (colete) | Pistola, Pontaria d8, RA+3                                          | Manda parar antes de atirar. Atirar num policial traz a polícia inteira para a história.                                                   |
| Mercenário         | Tenente | d10 · d6 · d8 | 14  | 2          | Fuzil de assalto, Pontaria d8, RA+3, Automática                     | Tático: usa cobertura (tiros contra ele precisam de DT 10) e flanqueia com aliados.                                                        |
| Líder de seita     | Tenente | d6 · d8 · d10 | 12  | 0          | Adaga ritual, Luta d6, RA+1                                         | Conhece 2 rituais (até 2º círculo), Emoção + Ocultismo d8, 6 PD. Fala muito; todo cultista vivo ganha +1 passo enquanto ele estiver de pé. |
| Cão de guarda      | Capanga | d8 · d4 · d6  | 7   | 0          | Mordida, Luta d8, RA+1                                              | Faro: Percepção d10 para notar quem se esconde. Quem perder a mordida pode ser derrubado (fica Caído).                                     |
| Enxame de ratos    | Capanga | d6 · d4 · d4  | 10  | 0          | Mordidas, sem teste: d4 em todos que começarem a rodada dentro dele | Ocupa 2 por 2 quadrados. Golpes comuns causam metade do dano; fogo e explosões, o dobro.                                                   |

O livro dá **6 PD** ao Líder de seita, mas também diz que NPCs não têm PD: é uma contradição do próprio livro. No Membrana, ameaças não têm PD.

## NPCs sem ficha

categoria: Pessoa
resumo: d6 + d6 comum, d8 + d6 treinado, d8 + d8 especialista; 6 ou 10 PV
selo: Oficial
etiquetas: Improviso; Sem ficha

A maioria dos NPCs não precisa de ficha. Quando um deles precisar rolar, use **d6 + d6** para alguém comum, **d8 + d6** para alguém treinado naquilo e **d8 + d8** para um especialista. Para PV, use **6** para alguém comum e **10** para alguém durão.

## Perigos e armadilhas comuns

categoria: Perigo
resumo: piso falso, arame com sino, porta eletrificada, gás num cômodo fechado, armadilha de urso
selo: Comum
etiquetas: Armadilha; Percepção

Perigos são ameaças sem ficha de criatura: um lugar, um objeto, um fenômeno. Cada um tem como notar, o que faz e como desarmar ou evitar.

| Perigo                 | Notar                        | Efeito                                          | Desarmar ou evitar                                         |
| ---------------------- | ---------------------------- | ----------------------------------------------- | ---------------------------------------------------------- |
| Piso falso             | Percepção DT 8               | Queda de 3 m: d4 de dano e Caído                | Acrobacia DT 7 para se agarrar à beirada                   |
| Arame com sino         | Percepção DT 8               | Alarme: quem está perto vem ver                 | Crime DT 7 para cortar sem tocar o sino                    |
| Porta eletrificada     | Tecnologia ou Percepção DT 8 | 2d6 de dano e Paralisado                        | Máquinas DT 8 para cortar a energia                        |
| Gás num cômodo fechado | Percepção DT 10 (cheiro)     | Vigor DT 10 por rodada; falhou, d4 PV e Exposto | Sair, ou abrir uma janela (Atletismo DT 8 se emperrada)    |
| Armadilha de urso      | Percepção DT 8               | 2d6 de dano e Agarrado                          | Atletismo DT 10 para abrir; Crime DT 7 para desarmar antes |

## Perigos paranormais

categoria: Perigo
resumo: sala que sangra, névoa do tempo, texto que lê você, aparelhos possuídos, lugar onde algo morreu mal
selo: Raro
etiquetas: Paranormal; Ambiente; Pista do elemento

| Perigo                     | Elemento     | Notar           | Efeito                                                                                                                              | Como lidar                                                      |
| -------------------------- | ------------ | --------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Sala que sangra            | Sangue       | Automático      | Quem passar a cena lá dentro fica Abalado e, no fim da cena, sofre d4 de dano mental                                                | Sair; ou queimar o objeto no centro dela                        |
| Névoa do tempo             | Morte        | Ocultismo DT 8  | Dentro dela, todos ficam Lentos; cada rodada lá dentro envelhece um mês                                                             | Atravessar rápido (correr); dano de Energia dissipa 2 quadrados |
| Texto que lê você          | Conhecimento | Ocultismo DT 10 | Quem ler faz Disciplina DT 10; falhou, d6 de dano mental e ganha uma pista verdadeira                                               | Ler com Compreensão paranormal ativa evita o dano               |
| Aparelhos possuídos        | Energia      | Tecnologia DT 8 | Luzes piscam, portas trancam sozinhas, a TV liga com vozes: −1 passo em Percepção e Disciplina                                      | Desligar a energia geral (Máquinas DT 8)                        |
| Lugar onde algo morreu mal | Qualquer     | Intuição DT 7   | Primeiro contato: Disciplina DT 10, d4 de dano mental. Uma criatura do elemento pode surgir ali se houver sangue, medo ou um ritual | Um ritual Dissipar, ou resolver o que aconteceu ali             |

**Dica:** um perigo paranormal é também uma pista. Ele diz qual elemento está em jogo, e portanto qual é a fraqueza do que o grupo vai enfrentar.
