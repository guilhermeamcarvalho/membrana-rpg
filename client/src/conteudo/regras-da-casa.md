<!-- Seção do Arquivo. O formato está em client/src/conteudo/index.ts. -->

# Regras da casa

icone: book
ordem: 7

Condições oficiais da v1.2, regras de 0 PV / 0 PD, tabelas de Esgotamento mental e marcas permanentes, regras opcionais do livro e detalhes de implementação do app.

## Condições (as 13 da v1.2)

categoria: Condições
resumo: Abalado, Agarrado, Apavorado, Caído, Cego, Em chamas, Exposto, Inconsciente, Lento, Paralisado, Perturbado, Sangrando e Surpreendido
etiquetas: 13 condições

| Condição     | Efeito                                                                | Como sai                                                       |
| ------------ | --------------------------------------------------------------------- | -------------------------------------------------------------- |
| Abalado      | −1 passo em testes de Emoção e em Disciplina                          | Fim da cena, ou alguém que acalme (Persuasão DT 7)             |
| Agarrado     | −1 passo em tudo; não se move; só ataca com armas leves               | Ação importante: Atletismo ou Acrobacia vs Luta de quem agarra |
| Apavorado    | Ação importante para se afastar da fonte; −1 passo em tudo            | Fim da cena, ou fora da vista da fonte por 1 rodada            |
| Caído        | −1 passo em Luta e na esquiva; tiros contra você −1 passo             | Ação menor para levantar                                       |
| Cego         | Falha no que depende da visão; −2 passos em ataques; não esquiva      | Conforme o efeito                                              |
| Em chamas    | d6 de dano no fim de cada rodada                                      | Ação importante para rolar no chão ou apagar com água/pano     |
| Exposto      | −1 passo em tudo                                                      | Fim da próxima rodada                                          |
| Inconsciente | Não age/reage; corpo a corpo acerta automático (tiro continua DT 7)   | Em PCs, cura de 1 PV ou mais acorda (NPCs a 0 PV não acordam)  |
| Lento        | Só a ação importante ou o movimento por rodada, não os dois           | Conforme o efeito                                              |
| Paralisado   | Perde a próxima ação importante e não pode esquivar                   | Depois dessa ação perdida                                      |
| Perturbado   | PD abaixo da metade: na 1ª vez na cena, role Esgotamento mental (d12) | Recuperar PD acima da metade                                   |
| Sangrando    | Perde 1 PV no fim de cada rodada                                      | Medicina DT 7 (ação importante) ou qualquer cura               |
| Surpreendido | Não esquiva nem revida o primeiro ataque                              | Depois desse ataque, ou no fim da primeira rodada              |

## 0 PV e morrendo

categoria: Limites
resumo: PCs lutam pela vida com Vigor DT 7 (3 sucessos ou 3 falhas); NPCs caem na hora
etiquetas: Vigor DT 7; Medicina DT 10

- **Personagem jogador a 0 PV:** cai **Inconsciente e morrendo**. No turno dele, em vez de agir, faz **Vigor DT 7** e anota sucessos e falhas: **3 sucessos** estabiliza sozinho e fica Inconsciente até o fim da cena; **3 falhas** morre.
- **Dano enquanto morre:** cada dano sofrido conta **1 falha**. Um golpe corpo a corpo ou um tiro à queima-roupa dado de propósito mata na hora; tiro de longe, área ou ambiente contam só 1 falha.
- **Ajuda de um aliado:** ao lado, gasta a ação importante e passa em **Medicina DT 10** para estabilizar na hora (Inconsciente até o fim da cena), ou usa qualquer cura (acorda com os PV recuperados). Ao estabilizar ou acordar, as marcas se apagam.
- **No app:** quem morre não perde a vez; no card dele, na aba Ordem, "Lutar pela vida" rola o Vigor e passa a vez. O card conta os sucessos e as falhas, o dano recebido anota a falha, e o golpe corpo a corpo ou à queima-roupa feito pelo fluxo de ataque mata na hora. O mestre estabiliza (Medicina DT 10) ou anota o Vigor rolado na mão pelo "⋯" do card. A morte fica gravada na ficha (selo **Morto**): o personagem não entra mais em combate, e só o mestre desfaz.
- **NPCs e criaturas a 0 PV:** morrem imediatamente com dano letal; com dano não letal, ficam Inconscientes até o fim da cena (cura não os acorda). No app, marque **Só derrubar (não letal)** no ataque: a arma perde 1 passo (desarmado, não), e quem chega a 0 PV fica **Inconsciente** em vez de morrer. Um NPC desmaiado assim morre se levar dano letal.

## 0 PD, Perturbado (Esgotamento mental — d12) e Colapso

categoria: Limites
resumo: metade dos PD gera d12 mecânico; 0 PD pede Disciplina DT 7 (+3 por teste)
etiquetas: Perturbado; Esgotamento mental; Disciplina DT 7

- **Perturbado:** na primeira vez em cada cena em que os PD caírem abaixo da metade do máximo, role **1d12** na tabela de **Esgotamento mental** (dura até os PD voltarem acima da metade):

| d12 | Esgotamento mental | Efeito na mesa                                                              |
| --- | ------------------ | --------------------------------------------------------------------------- |
| 1   | Mãos trêmulas      | −1 passo em Pontaria e Crime                                                |
| 2   | Branco             | Não pode examinar, só investigar                                            |
| 3   | Gatilho            | −1 passo em todo teste contra o que você enfrentava quando ficou Perturbado |
| 4   | Disperso           | −1 passo em testes que usam kit, ferramenta ou aparelho                     |
| 5   | Esquecido          | Na primeira rodada de cada combate, fica Lento                              |
| 6   | Pavio curto        | −1 passo em Persuasão e Enganação                                           |
| 7   | Exausto            | −1 passo em Atletismo e Vigor                                               |
| 8   | Visão de túnel     | −1 passo em Percepção                                                       |
| 9   | Reflexo lento      | Não pode revidar                                                            |
| 10  | Sobrecarga         | Habilidades e rituais custam +1 PD                                          |
| 11  | Fechado            | Não pode ajudar nem receber ajuda                                           |
| 12  | À beira do colapso | −1 passo em Disciplina                                                      |

- **0 PD:** quem chega a 0 PD, ou sofre dano mental já estando em 0, faz **Disciplina DT 7**, com **+3 por teste já feito**. Quem estava em 0 PD e recupera pelo menos 1 volta ao normal, e a **DT zera** (Cap. 4, Descanso). Se falhar, entra em **colapso mental**: o mestre assume o personagem até o fim da missão e ele retorna com uma **marca permanente (trauma)**. Na **2ª vez**, o personagem não retorna.

## Marcas permanentes (d6)

categoria: Limites
resumo: ferimentos graves ou traumas de colapso
etiquetas: d6 ferimento; d6 trauma

- **Ferimento (1d6):** 1 Cicatriz no rosto (−1 passo em Enganação para passar despercebido), 2 Joelho ruim (correr cobre só 10 quadrados), 3 Mão trêmula (−1 passo em Crime para destrancar), 4 Pulmão fraco (−1 passo em Vigor contra asfixia), 5 Costela mal colada (−1 PV máximo), 6 Marca estranha que não cicatriza (criaturas do mesmo elemento te reconhecem).
- **Trauma (1d6):** 1 Medo do escuro (Abalado em escuridão total), 2 Insônia (descanso recupera 2 PD a menos), 3 Sobressalto (não pode usar a ação preparar), 4 Vozes (−1 passo em Percepção auditiva), 5 Desconfiança (não recebe ajuda de NPCs que acabou de conhecer), 6 Esgotamento permanente (o efeito de esgotamento mental que você tinha vira permanente).

## Regras opcionais do livro

categoria: Mesa
resumo: investigação generosa, trocas na criação e ficha em branco
etiquetas: Criação; Opcionais

- **Investigação generosa:** o **primeiro examinar** em cada ponto de interesse não custa PD (vale o primeiro de qualquer personagem; o Faro fica guardado para os seguintes). O cartão do ponto mostra "1º examinar do ponto: 0 PD" enquanto ele estiver disponível.
- **Troca 1-por-1 na criação:** um personagem pode trocar 1 passo de atributo por 1 passo de perícia (ou vice-versa) uma única vez na criação.
- **Ajuste PV/PD (±2):** pode deslocar até 2 pontos entre PV e PD mantendo a soma (28 no nível 1; 30 no nível 2).
- **Ficha em branco:** permite editar atributos e perícias livremente (d4 a d12), mostrando avisos dourados sem bloquear o salvamento.

## Detalhes do motor do app

categoria: Motor
resumo: empate no dado descartado, limites d4–d12, Perda, Descarga e Fim da cena
etiquetas: Motor; Dados físicos

- **Com 4 dados, sai o menor:** se dois empatam no menor valor, sai o que veio por último (um bônus antes do atributo). O total não muda.
- **Limites no teste:** somando modificadores, passos de cena e ajuda, nenhum dado passa de `d12` nem cai abaixo de `d4`.
- **Perda (falha crítica 7):** quem perde escolhe qual item riscar na aba Itens da ficha.
- **Dados físicos (só resultado):** sem a soma, sucesso conta como a DT exata e falha como DT − 1.
- **Descarga (Energia III):** a área sofre **4d6** (Acrobacia DT 10 reduz à metade, aliados inclusive). O livro diz "RA + 2d6", mas o poder não tem teste de onde tirar a RA; a mesa usa 4d6 no lugar.
- **Fim da cena:** o botão **Fim da cena** da ficha remove modificadores de cena (Machucado, Desatenção, Irritação, atributo subido por Ímpeto) e reativa habilidades de 1×/cena.
