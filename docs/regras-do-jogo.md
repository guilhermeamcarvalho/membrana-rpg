# Regras e sistemas de jogo

Esta documentação descreve as regras que o motor do Membrana implementa, alinhadas ao **Ordem Paranormal 2 · Livro de Regras da Mesa — Versão 1.1 (Dezembro de 2026)**.

## Como funciona um teste

Um teste soma o dado do **atributo** e o dado da **perícia** contra uma **DT** (Dificuldade do Teste). Se `total ≥ DT`, o teste passa. A DT padrão é **7**.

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
| Passos de dado | `d4 < d6 < d8 < d10 < d12` (d20 só em casos paranormais raros). Modificadores somam passos antes de rolar, limitados a `d4..d12` |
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

## Criação de personagem, atributos e perícias

- **Nível 1 (campanha):** 5 passos de atributo (partindo de `d4`, máx. `d10`), 7 passos de perícia (partindo de `d4`, máx. `d8`), `PV + PD = 28`.
- **Nível 2 (one-shot / playtest):** 5 passos de atributo, 8 passos de perícia, `PV + PD = 30`.
- **Troca 1-por-1 opcional:** pode trocar 1 passo de atributo por 1 passo de perícia (ou vice-versa) uma vez na criação.
- **Vida (PV) e Sanidade (PD):**
  - `PV = 8 + faces(Físico)` (±2 ajuste opcional)
  - `PD = 28 − PV` no nível 1 (`+2` pontos entre PV/PD a cada nível acima do 1; no motor padrão `+1 PV / +1 PD` por nível extra)
  - **Ocultista** começa com NEX 1, um ritual de 1º círculo e **−2 PD máximos**.
- **Carga:** `5 + faces(Físico)` espaços. Passar do limite sobrecarrega; passar do dobro imobiliza.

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
| Hacker | Motor de busca | 1×/cena usa Tecnologia ao examinar POI | Acesso remoto (2×/cena, sem toque) |
| Herdeiro | Patrocínio | +2 itens comuns + 1×/sessão resolve com dinheiro | Portas abertas (2×/sessão, +d4 Persuasão) |
| Investigador | Faro | 1×/cena +d4 ao examinar (sem perder PD) | Fonte segura (2×/cena) |
| Líder | Comando | Ajuda à distância com Aptidão (Tática) | Leitura de batalha (Mente+Tática DT 7) |
| Ocultista | Iniciado | NEX 1 + ritual 1º círculo (−2 PD) | Estudo dirigido (+1 ritual mesmo elemento) |
| Policial | Patrulha | +d4 Percepção (emboscada); tiros contra você DT 8 | Treinamento tático (+d4 esquiva) |
| Religioso | Palavra de conforto | 1×/cena ação → aliado recupera d4 PD | Fé que sustenta (d6 PD, inclusive em si) |
| Soldado | Em posição | 1ª rodada move/saca grátis + d4 no 1º ataque | Veterano (+d4 todos ataques 1ª rd, sem Abalado) |
| Técnico | Gambiarra | +d4 Máquinas/Tecnologia + 5s hack técnico | Tudo tem um jeito (+d4 destrancar, +1 tent.) |
| Trabalhador braçal | Força bruta | +d4 sustentar/arrombar sem gastar PV | Braço de ferro (+agarrar/empurrar/soltar) |

## Combate, limites e descanso

- **Iniciativa:** **Físico + Percepção**. Em empate, personagem jogador age antes de NPC.
- **Turno:** 1 ação importante + 1 ação menor (ou 2 menores) + livres; 1 reação/rodada; movimento 6 quadrados (9 m), correr 12 quadrados.
- **Corpo a corpo:** Luta vs reação do alvo (Esquivar com Acrobacia ou Revidar com Luta), ou vs DT 7 sem reação.
- **À distância:** Pontaria vs DT 7 (DT 10 cobertura parcial); sem esquiva/revide; −1 passo em corpo a corpo.
- **Dano:** `RA + bônus da arma` (desarmado `RB`) − Proteção.
- **0 PV (PCs):** Inconsciente e morrendo; morre se levar dano ou não estabilizar em **3 rodadas** (Medicina DT 10 ou qualquer cura). NPCs morrem a 0 PV (letal).
- **Perturbado / 0 PD:** abaixo da metade dos PD rola 1d12; a 0 PD rola **Disciplina DT 7** (+3 por teste) ou entra em colapso mental (volta com trauma; na 2ª vez não volta).
- **Descanso:** **Pausa** (1 ação: Curativo d4+1/d6+2 PV, Respirar fundo d4+1 PD, Conversar +1 PD cada) ou **Interlúdio** (2 ações diferentes: Dormir d4..2d6, Relaxar d6 PD, Cuidar Medicina DT 7 → 2d6 PV, Comer bem, Revisar, Manutenção, Preparar-se).

## Investigação e desafios de acesso

- **Investigar:** sem rolagem — revela todas as informações do ponto com `DT ≤ valor máximo do dado da perícia`.
- **Examinar:** rola a perícia; revela `DT ≤ total` (+1 informação extra em crítico). Sem novidade, perde **1 PD**.
- **Interagir:** ação livre descrita pelo jogador, resolvida narrativamente pelo mestre.
- **Recapitular / Compartilhar:** Intuição DT 10 / Pesquisa ou Intuição DT 10 (1×/cena em sucesso).
- **Desafios:** Destrancar (Crime, d4=1..d12=5/rodada, 6 tentativas padrão), Arrombar (Atletismo, −1 PV, soma **RA** até PA), Hack técnico (Tecnologia + conta em 10s), Hack social (Intuição), Alcançar (Acrobacia seguro/arriscado), Sustentar (Atletismo, 1 PV, −1 passo/rodada).

## Evolução, O Outro Lado e Ameaças

- **Níveis 1–10:** definidos em `shared/src/regras/op2/evolucao.ts` (9 caminhos de perfil, 5 caminhos paranormais, especializações).
- **O Outro Lado:** definido em `shared/src/regras/op2/paranormal.ts` (5 elementos e ciclo de fraqueza, 12 poderes paranormais, 28 rituais de 1º a 4º círculo, 8 itens amaldiçoados).
- **Ameaças:** 3 patamares (`Capanga`, `Tenente`, `Chefe` — sem PD nem barra de perfil), 12 criaturas, pessoas/animais e perigos comuns e paranormais disponíveis no Arquivo do app e no Escudo do Mestre.
