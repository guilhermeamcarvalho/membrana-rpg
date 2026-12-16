<!-- Seção do Arquivo. O formato está em client/src/conteudo/index.ts. -->

# Testes e dados

icone: dice
ordem: 1

Como o Livro de Regras v1.2 de Ordem Paranormal II resolve testes, combate, investigação, desafios de acesso, descanso e perseguições.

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
resumo: d4 → d6 → d8 → d10 → d12 (atributo vs perícia)
etiquetas: d4 a d12; d20 só paranormal raro

Subir ou descer um passo troca o dado pelo vizinho na escada `d4 < d6 < d8 < d10 < d12` (o `d20` só existe em casos paranormais raros). Some todos os passos antes de rolar e limite entre `d4` e `d12`.

- **Em qual dado entra o passo:** um passo que cita um **atributo** (`−1 passo em Físico`) entra no dado do atributo; todos os outros (`em Luta`, `em ataques`, `em tudo`, `no teste`) entram no dado da perícia.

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
- **Reação:** 1 por rodada (Esquivar, Revidar ou Bloquear com escudo).
- **Movimento:** 6 quadrados (9 m) com 1 ação menor; correr percorre 12 quadrados (2 ações menores).

## Ataques, dano e manobras

categoria: Combate
resumo: Luta (corpo a corpo), Pontaria (tiro), Bloquear e ordem do dano
etiquetas: DT 7; Bloquear (escudo −3); Ordem do dano

- **Corpo a corpo:** atacante rola **Luta**. O alvo pode gastar sua reação para **Revidar** (Luta; quem vencer causa dano), **Esquivar** (Acrobacia; evita o dano) ou **Bloquear** (só com escudo: o defensor não rola, o ataque é contra **DT 7** e, se acertar, o escudo reduz **3** em vez de 1, somado à outra proteção; não vale contra rituais, fogo e explosões). Sem reação, ataque contra **DT 7**.
- **À distância:** **Pontaria** contra **DT 7** (DT 10 com cobertura parcial; cobertura total impede o tiro). Não há esquiva nem revide contra tiros, mas o alvo pode **Bloquear** com escudo (se o tiro acertar, o escudo reduz **3**). Atirar adjacente ou em corpo a corpo sofre **−1 passo**.
- **Situações comuns (Cap. 4):** **flanquear** (você e um aliado em lados opostos do alvo): **+1 passo em Luta**; **escuridão parcial** (pouca luz, fumaça leve, neblina): **−1 passo** em ataques e Percepção visual; **escuridão total**: **−2 passos**, e ataques à distância só contra quem fez barulho; **posição elevada** (escada, mesa, cavalo): **+1 passo em Luta** contra quem está embaixo. No app, o mestre combina esses passos na hora: eles não entram sozinhos no ataque.
- **Alvo indefeso** (dormindo, amarrado, desmaiado): corpo a corpo ou **tiro à queima-roupa** (alvo ao seu lado) acerta automaticamente, com dano igual à soma dos dois dados do teste + bônus da arma; **um tiro de mais longe continua contra DT 7**.
- **Ordem do cálculo de dano:** 1) some a `RA` (ou `RB` desarmado), o bônus da arma e os bônus de dano; 2) se algo corta o dano à metade (ex.: arma Dispersa longe), divida; 3) subtraia a **Proteção** (nunca fica abaixo de 0); 4) se o alvo é fraco ao elemento, dobre. Arredonde sempre para baixo. Se o alvo resistiu e sofreria metade, mas é fraco ao elemento, **metade e dobro se cancelam**: o dano fica normal (Cap. 8).
- **Dano não letal:** **−1 passo** com armas (sem penalidade desarmado). A 0 PV o alvo cai **Inconsciente** até o fim da cena, sem testes de Vigor; o dano não letal nunca deixa os PV abaixo de 0. No app: **Só derrubar (não letal)** no modal de ataque.
- **Manobras:** Agarrar (Luta vs Atletismo/Acrobacia), Derrubar (Luta/Atletismo vs Atletismo/Acrobacia → Caído), Desarmar (Luta vs Luta), Empurrar (Atletismo vs Atletismo), Fintar (Enganação vs Intuição → Exposto).

## Investigar

categoria: Investigação
resumo: rola atributo + perícia de graça (não perde PD)
etiquetas: 1 ação; Rola grátis; Crítico: +1 info

Escolha uma perícia da tabela do ponto de interesse e role **atributo + perícia**. Você recebe todas as informações dessa perícia com `DT ≤ total` (**+1 informação extra** em sucesso crítico). Se não alcançar nenhuma, não acha nada, mas **não perde PD** — a descrição básica sempre chega, e na rodada seguinte você pode usar a mesma perícia para tentar de novo.

## Examinar

categoria: Investigação
resumo: perícia d6+ gasta 1 PD e recebe até a face do dado sem rolar
etiquetas: Exige d6+; −1 PD; Sem rolagem

- **Examinar:** no lugar do teste, quem tem a perícia em **d6 ou mais** pode gastar **1 PD** e receber **sem rolar** todas as informações dessa perícia com `DT ≤ face do dado` (ex.: `d8` alcança até `8`). Investigar é uma aposta grátis; examinar é a certeza de quem estudou.
- **Interagir (ação simples):** depois de investigar ou examinar, tenha achado algo ou não, descreva no chat o que faz no ponto (abrir gaveta destrancada, ler bilhete…); o mestre resolve pela cena.

## Recapitular e Compartilhar

categoria: Investigação
resumo: Intuição DT 10 (recapitular); Pesquisa ou Intuição DT 10 (compartilhar)
etiquetas: 1×/cena em sucesso; DT 10

- **Recapitular:** teste de **Intuição DT 10** para conectar pistas e receber uma orientação do mestre (1 vez por cena em sucesso).
- **Compartilhar:** ao trocar ideias, um aliado rola **Pesquisa ou Intuição DT 10** (usa o melhor) sem gastar ação (1 vez por cena em sucesso).

## Destrancar

categoria: Desafio
resumo: Crime d6+ e gazuas; adivinhar dados secretos do cadeado
etiquetas: Crime d6+; Gazuas; d6=2 até d12=5 por rodada

Só quem tem **Crime d6 ou mais e gazuas** (kit de perícia) pode destrancar — sem treino, a saída é arrombar ou achar a chave. O mestre rola em segredo os dados da fechadura (2d4 a 4d8); a cada tentativa, o jogador propõe os valores e ouve **baixo**, **alto** ou **exato** (_tic / toc / click_). Tentativas por rodada: `d6 = 2`, `d8 = 3`, `d10 = 4`, `d12 = 5`; **sem gazuas** (grampo, clipe, ponta de faca) faz **−1 tentativa** (mínimo 1); cada `+d4` ou `+1 passo` em Crime dá `+1` tentativa e cada `−1 passo` tira `1` (mínimo 1). Passar do limite máximo emperra a fechadura.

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
  - **Revisar o caso** (teste como se **investigasse** um ponto de interesse), **Manutenção** (Máquinas/Tecnologia DT 7) ou **Preparar-se** (+d4 no primeiro teste seguindo o plano).

## Perseguição e ambiente

categoria: Cena
resumo: trilha 0–6 (5 rodadas) e perigos ambientais
etiquetas: Perseguição; Queda; Fogo; Fumaça

- **Perseguição:** trilha de **0 a 6** (começa em 2 ou 3) e relógio de **5 rodadas**. Em cada rodada, teste oposto superando obstáculos: vencer move **1 casa** (**2** em crítico). Chegar a **6** escapa; chegar a **0** é alcançado.
- **Ambiente:** queda `d4` por 3 m (Acrobacia DT 7 reduz 3 m); fogo `d6`/rodada + Em chamas; fumaça Vigor DT 7 (+3/rodada) → `d4` PV; afogamento segura fôlego por rodadas = face de Vigor, depois Vigor DT 7 (+3) → 0 PV; frio/calor Vigor DT 7/hora → `d4` PV + Exposto; eletricidade `2d6` + Paralisado (Acrobacia DT 10); dano em área Acrobacia DT 10 reduz à metade. Impactos: leve `d6`, médio `2d6`, pesado `4d6`, letal `0 PV`.
