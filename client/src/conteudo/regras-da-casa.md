<!-- Seção do Arquivo. O formato está em client/src/conteudo/index.ts. -->

# Regras da casa

icone: book
ordem: 7

Condições oficiais da v1.1, regras de 0 PV / 0 PD, tabelas de insanidade e marcas permanentes, regras opcionais do livro e detalhes de implementação do app.

## Condições (as 13 da v1.1)

categoria: Condições
resumo: Abalado, Agarrado, Apavorado, Atordoado, Caído, Cego, Em chamas, Envenenado, Exposto, Inconsciente, Lento, Perturbado e Sangrando
etiquetas: 13 condições

| Condição     | Efeito                                                                   | Como sai                                               |
| ------------ | ------------------------------------------------------------------------ | ------------------------------------------------------ |
| Abalado      | −1 passo em Mente e Emoção                                               | Fim da cena ou ajuda (Persuasão/Disciplina DT 7)       |
| Agarrado     | Movimento 0; −1 passo em ataques                                         | Ação importante: Atletismo ou Acrobacia vs quem agarra |
| Apavorado    | −1 passo em tudo; não se aproxima da fonte                               | Disciplina DT 10 no início do turno ou fim da cena     |
| Atordoado    | Perde a ação importante do próximo turno                                 | Passa após perder a ação                               |
| Caído        | Corpo a corpo +1 passo contra você; tiro −1 passo; seus ataques −1 passo | Ação menor para levantar                               |
| Cego         | −2 passos em testes que dependem de visão                                | Quando o efeito acabar ou limpar os olhos              |
| Em chamas    | d6 de dano no início de cada turno                                       | Ação importante para apagar (ou cair e rolar)          |
| Envenenado   | −1 passo em Físico; dano se o veneno disser                              | Medicina DT 7, antídoto ou fim da cena                 |
| Exposto      | Ataques contra você ganham +1 passo                                      | Fim do próximo turno                                   |
| Inconsciente | Caído e sem ações; ataques acertam automático                            | Recebe cura ou termina a cena                          |
| Lento        | Metade do movimento; sem reação                                          | Quando o efeito acabar                                 |
| Perturbado   | PD abaixo da metade: rola 1d12 de insanidade                             | Recuperar PD até metade ou mais                        |
| Sangrando    | 1 PV de dano no início de cada turno                                     | Medicina DT 7 ou qualquer cura                         |

## 0 PV e morrendo

categoria: Limites
resumo: PCs têm 3 rodadas (Medicina DT 10 ou cura); NPCs caem na hora
etiquetas: 3 rodadas; Medicina DT 10

- **Personagem jogador a 0 PV:** cai **Inconsciente e morrendo**. Morre se sofrer qualquer dano adicional ou se não for estabilizado em **3 rodadas** (por **Medicina DT 10** ou qualquer cura de PV). Não há teste de Vigor.
- **NPCs e criaturas a 0 PV:** morrem imediatamente com dano letal; com dano não letal, ficam Inconscientes até o fim da cena (cura não os acorda).

## 0 PD, Perturbado (d12) e Colapso

categoria: Limites
resumo: metade dos PD gera d12; 0 PD pede Disciplina DT 7 (+3 por teste)
etiquetas: Perturbado; d12; Disciplina DT 7

- **Perturbado:** ao ficar com menos da metade dos PD máximos, role **1d12**: 1 Paralisia, 2 Fuga, 3 Fúria, 4 Desconfiança, 5 Alucinação, 6 Negação, 7 Compulsão, 8 Choro/riso, 9 Desligamento, 10 Sussurros, 11 Fixação, 12 Silêncio absoluto.
- **0 PD:** teste de **Disciplina DT 7** (+3 a cada teste anterior no mesmo caso). Se falhar, entra em **colapso mental**: o mestre assume o personagem até o fim da missão e ele retorna com uma **marca permanente (trauma)**. Na **2ª vez**, o personagem não retorna.

## Marcas permanentes (d6)

categoria: Limites
resumo: ferimentos graves ou traumas de colapso
etiquetas: d6 ferimento; d6 trauma

- **Ferimento (1d6):** 1 Cicatriz profunda, 2 Mão trêmula, 3 Perna manca, 4 Olho lesionado, 5 Respiração curta, 6 Dor crônica.
- **Trauma (1d6):** 1 Insônia, 2 Fobia específica, 3 Vozes persistentes, 4 Desconfiança permanente, 5 Memória fragmentada, 6 Olhar vazio.

## Regras opcionais do livro

categoria: Mesa
resumo: trocas de passos na criação, modo imersivo e ficha em branco
etiquetas: Criação; Opcionais

- **Troca 1-por-1 na criação:** um personagem pode trocar 1 passo de atributo por 1 passo de perícia (ou vice-versa) uma única vez na criação.
- **Ajuste PV/PD (±2):** pode deslocar até 2 pontos entre PV e PD mantendo a soma (28 no nível 1; 30 no nível 2).
- **Ficha em branco:** permite editar atributos e perícias livremente (d4 a d12), mostrando avisos dourados sem bloquear o salvamento.

## Detalhes do motor do app

categoria: Motor
resumo: empate no dado descartado, limites d4–d12, Perda e Fim da cena
etiquetas: Motor; Dados físicos

- **Com 4 dados, sai o menor:** se dois empatam no menor valor, sai o que veio por último (um bônus antes do atributo). O total não muda.
- **Limites no teste:** somando modificadores, passos de cena e ajuda, nenhum dado passa de `d12` nem cai abaixo de `d4`.
- **Perda (falha crítica 7):** quem perde escolhe qual item riscar na aba Itens da ficha.
- **Dados físicos (só resultado):** sem a soma, sucesso conta como a DT exata e falha como DT − 1.
- **Fim da cena:** o botão **Fim da cena** da ficha remove modificadores de cena (Machucado, Desatenção, Irritação, atributo subido por Ímpeto) e reativa habilidades de 1×/cena.
