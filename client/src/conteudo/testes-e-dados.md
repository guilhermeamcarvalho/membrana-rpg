<!-- Seção do Arquivo. O formato está em client/src/conteudo/index.ts. -->

# Testes e dados

icone: dice
ordem: 1

Como o Livro de Regras v1.1 de Ordem Paranormal II resolve testes, combate, investigação, desafios de acesso, descanso e perseguições.

## Como funciona um teste

categoria: Teste
resumo: atributo + perícia contra a DT (padrão 7)
etiquetas: DT padrão 7; Escala 4–16

Um teste soma o dado do **atributo** e o dado da **perícia**. Se o total for igual ou maior que a DT, deu certo. A DT padrão é **7**.

| DT  | Dificuldade      |
| --- | ---------------- |
| 4   | Trivial          |
| 6   | Fácil            |
| 7   | Padrão           |
| 8   | Exige atenção    |
| 10  | Difícil          |
| 13  | Muito difícil    |
| 16  | Quase impossível |

## Teste oposto

categoria: Teste
resumo: vence quem tirar mais; empate fica com quem defende
etiquetas: Empate para o defensor; Crítico vence

Quando dois personagens disputam diretamente, ambos rolam e vence o maior total. Em empate, vence quem defende ou resiste (se ninguém defende, rolem de novo). Um **sucesso crítico** vence o teste oposto independentemente do total; se ambos tirarem crítico, vence quem defende.

## Dados extras

categoria: Teste
resumo: bônus somam dados; com 4, contam os 3 maiores
etiquetas: Máximo de 4 dados

Barra de perfil, habilidades e efeitos somam dados ao teste (no máximo 4 dados rolados). Com 4 dados, só os **3 maiores** contam: sai o menor. Se dois empatam no menor valor, sai o que veio por último.

## Sucesso crítico

categoria: Teste
resumo: dois dados iguais com valor 6 ou mais
etiquetas: Passa sempre; +1 informação; +d6 com Precisa

Dois dados iguais com valor **6 ou mais**, entre os que contaram, fazem um sucesso crítico: o teste passa sempre, mesmo abaixo da DT. Em investigação, revela uma informação extra. Com arma **Precisa**, soma **+d6** no dano. Um 6 descartado não forma par.

## Falha crítica

categoria: Teste
resumo: todos os dados em 1; rola 1d8 na tabela
etiquetas: Inclui o dado descartado

Quando **todos** os dados saem 1, inclusive o descartado, o teste falha automaticamente e você rola **1d8** na tabela de falha crítica (seção **Falha crítica** do Arquivo).

## RA e RB

categoria: Dados
resumo: rolagem alta e rolagem baixa
etiquetas: Usadas em dano e desafios

A **RA** (rolagem alta) é o maior dado que contou no teste; a **RB** (rolagem baixa), o menor. Armas, curas, Arrombar e Alcançar usam RA ou RB.

## Passos de dado

categoria: Dados
resumo: d4 → d6 → d8 → d10 → d12
etiquetas: d4 a d12; d20 só paranormal raro

Subir ou descer um passo troca o dado pelo vizinho na escada `d4 < d6 < d8 < d10 < d12` (o `d20` só existe em casos paranormais raros). Some todos os passos antes de rolar e limite entre `d4` e `d12`.

## Ajuda

categoria: Dados
resumo: aliado com d6+ sobe a perícia em +1 ou +2 passos
etiquetas: +1 passo (d6–d8); +2 passos (d10–d12)

Um aliado gasta a ação para ajudar usando uma perícia em pelo menos **d6**. Quem recebe ajuda sobe a perícia em **+1 passo** (se o ajudante tiver d6 ou d8) ou **+2 passos** (se tiver d10 ou d12). Múltiplas ajudas não acumulam: vale a melhor.

## Dados físicos

categoria: Dados
resumo: você rola na mão e o app confere
etiquetas: As regras não mudam

Marque **Dados físicos** na criação, na ficha ou na mesa. O app mostra os dados a rolar, já com Ajuda, barra de perfil e habilidades, e você informa o que saiu na mão. O app aplica críticos, falha crítica (d8 e d4) e efeitos automaticamente.

## Combate e iniciativa

categoria: Combate
resumo: Físico + Percepção; 1 importante + 1 menor + 1 reação
etiquetas: Físico + Percepção; Empate: jogador primeiro

A **iniciativa** é um teste de **Físico + Percepção**. Criaturas idênticas rolam uma vez pelo grupo. Em empate, personagens de jogadores agem antes de NPCs (entre jogadores, o grupo escolhe).

- **Turno:** 1 ação importante + 1 ação menor (ou 2 ações menores) + ações livres.
- **Reação:** 1 por rodada (Esquivar ou Revidar).
- **Movimento:** 6 quadrados (9 m) com 1 ação menor; correr percorre 12 quadrados (2 ações menores).

## Ataques, dano e manobras

categoria: Combate
resumo: Luta (corpo a corpo), Pontaria (à distância) e dano RA + arma
etiquetas: DT 7; Cobertura DT 10; Dano RA + arma

- **Corpo a corpo:** atacante rola **Luta**. O alvo pode gastar sua reação para **Revidar** (Luta; quem vencer causa dano) ou **Esquivar** (Acrobacia; evita o dano). Sem reação, ataque contra **DT 7**.
- **À distância:** **Pontaria** contra **DT 7** (DT 10 com cobertura parcial; cobertura total impede o tiro). Não há esquiva nem revide contra tiros. Atirar adjacente ou em corpo a corpo sofre **−1 passo**.
- **Dano:** `RA + bônus da arma` (desarmado causa `RB`), menos a **Proteção** do alvo.
- **Dano não letal:** **−1 passo** com armas (sem penalidade desarmado). A 0 PV o alvo cai **Inconsciente** até o fim da cena.
- **Manobras:** Agarrar (Luta vs Atletismo/Acrobacia), Derrubar (Luta/Atletismo vs Atletismo/Acrobacia → Caído), Desarmar (Luta vs Luta), Empurrar (Atletismo vs Atletismo), Fintar (Enganação vs Intuição → Exposto).

## Investigar

categoria: Investigação
resumo: recebe as informações que o dado alcança, sem rolar
etiquetas: 1 ação; Sem rolagem

Escolha uma perícia da tabela do ponto de interesse. Você recebe imediatamente todas as informações cuja DT seja **menor ou igual ao valor máximo do dado** dessa perícia, **sem rolar dados**. Depois pode escolher **Examinar** ou **Interagir**.

## Examinar e Interagir

categoria: Investigação
resumo: Examinar rola (perde 1 PD sem novidade); Interagir é narrativo
etiquetas: −1 PD sem novidade; Crítico: +1 info

- **Examinar:** role a perícia escolhida e receba todas as informações com `DT ≤ total`. Em **sucesso crítico**, revela 1 informação extra. Se não revelar nenhuma informação nova, perde **1 PD**.
- **Interagir:** descreva uma ação simples no ponto; o mestre resolve pela cena, sem precisar de teste.

## Recapitular e Compartilhar

categoria: Investigação
resumo: Intuição DT 10 (recapitular); Pesquisa ou Intuição DT 10 (compartilhar)
etiquetas: 1×/cena em sucesso; DT 10

- **Recapitular:** teste de **Intuição DT 10** para conectar pistas e receber uma orientação do mestre (1 vez por cena em sucesso).
- **Compartilhar:** ao trocar ideias, um aliado rola **Pesquisa ou Intuição DT 10** (usa o melhor) sem gastar ação (1 vez por cena em sucesso).

## Destrancar

categoria: Desafio
resumo: Crime; adivinhar dados secretos do cadeado
etiquetas: Crime; d4=1 até d12=5 por rodada

O mestre rola em segredo os dados da fechadura (2d4 a 4d8). A cada tentativa o jogador propõe os valores e ouve **baixo**, **alto** ou **exato** (ou _tic / toc / click_). Tentativas por rodada pelo dado de Crime: `d4 = 1`, `d6 = 2`, `d8 = 3`, `d10 = 4`, `d12 = 5`. Passar do limite máximo trava a fechadura.

## Arrombar

categoria: Desafio
resumo: Atletismo; −1 PV por tentativa; soma a RA até atingir os PA
etiquetas: Atletismo; −1 PV; Soma RA

Cada tentativa custa **1 PV** (Trabalhador braçal não paga). Role Atletismo contra a DT; a cada sucesso, some a **RA** até atingir os **Pontos de Arrombamento (PA)**.

| Obstáculo              | Fechadura | Máx. tent. | Arrombar      |
| ---------------------- | --------- | ---------- | ------------- |
| Gaveta / caixa simples | 2d4       | 6          | DT 6 · PA 6   |
| Porta comum            | 2d6       | 6          | DT 7 · PA 10  |
| Porta reforçada        | 3d6       | 8          | DT 8 · PA 16  |
| Cofre                  | 3d8       | 10         | DT 10 · PA 25 |
| Cofre de banco         | 4d8       | 12         | DT 13 · PA 40 |

## Hack técnico e Hack social

categoria: Desafio
resumo: Tecnologia com conta em 10s (técnico) ou Intuição (social)
etiquetas: Tecnologia; Intuição

- **Hack técnico:** teste de **Tecnologia** somado a uma conta rápida em **10 segundos** (Técnico ganha **+5 segundos**).
- **Hack social:** teste de **Intuição** contra a DT; ao passar, tenta descobrir a senha por perguntas sobre quem a criou, ganhando **+1 erro permitido** a cada 3 pontos acima da DT.

## Alcançar e Sustentar

categoria: Desafio
resumo: Acrobacia (alcançar) e Atletismo (sustentar)
etiquetas: Acrobacia; Atletismo

- **Alcançar (Acrobacia):** **Seguro** gasta 2 ações importantes contra a DT (falha causa dano **RB**); **Arriscado** gasta 1 ação com **DT +3** (falha causa dano **RA**).
- **Sustentar (Atletismo):** gaste **1 PV** e teste contra **DT 7** (ou DT do objeto). Ao fim de cada rodada mantendo o peso, sofre **−1 passo cumulativo**.

## Descanso (Pausa e Interlúdio)

categoria: Descanso
resumo: Pausa rápida (1 ação) ou Interlúdio completo (2 ações diferentes)
etiquetas: Recuperação de PV e PD

- **Pausa** (entre cenas tensas, escolha 1): **Curativo** (d4+1 PV; d6+2 com kit médico), **Respirar fundo** (d4+1 PD) ou **Conversar em particular** (+1 PD para ambos).
- **Interlúdio** (local seguro, escolha 2 ações diferentes):
  - **Dormir:** precário `d4`, normal `d6`, confortável `d6+2`, luxuoso `2d6` em PV e PD.
  - **Relaxar:** `d6` PD (+1 por aliado que relaxar junto).
  - **Cuidar de alguém:** Medicina DT 7 → `2d6` PV.
  - **Comer bem:** favorito (+2 PD com Relaxar), nutritivo (+2 PV com Dormir), energético (+2 PD com Dormir), rápido (+1 passo com Revisar).
  - **Revisar o caso**, **Manutenção** (Máquinas/Tecnologia DT 7) ou **Preparar-se** (+d4 no primeiro teste seguindo o plano).

## Perseguição e ambiente

categoria: Cena
resumo: trilha 0–6 (5 rodadas) e perigos ambientais
etiquetas: Perseguição; Queda; Fogo; Fumaça

- **Perseguição:** trilha de **0 a 6** (começa em 2 ou 3) e relógio de **5 rodadas**. Em cada rodada, teste oposto superando obstáculos: vencer move **1 casa** (**2** em crítico). Chegar a **6** escapa; chegar a **0** é alcançado.
- **Ambiente:** queda `d4` por 3 m (Acrobacia DT 7 reduz 3 m); fogo `d6`/rodada + Em chamas; fumaça Vigor DT 7 (+3/rodada) → `d4` PV; afogamento segura fôlego por rodadas = face de Vigor, depois Vigor DT 7 (+3) → 0 PV; frio/calor Vigor DT 7/hora → `d4` PV + Exposto; eletricidade `2d6` + Paralisado (Acrobacia DT 10); dano em área Acrobacia DT 10 reduz à metade. Impactos: leve `d6`, médio `2d6`, pesado `4d6`, letal `0 PV`.
