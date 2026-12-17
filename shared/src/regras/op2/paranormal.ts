// O Outro Lado (Cap. 6, pp. 40–47): elementos, ciclo de oposição, poderes paranormais, rituais
// e itens amaldiçoados de Ordem 2 · Livro de Regras da Mesa v1.2.

export const ELEMENTOS_OP2 = [
  {
    id: 'sangue',
    nome: 'Sangue',
    cor: 'Vermelho',
    temas: 'Dor, paixão, obsessão, fome, o corpo',
    vence: 'conhecimento',
    fracoContra: 'morte',
  },
  {
    id: 'morte',
    nome: 'Morte',
    cor: 'Preto',
    temas: 'Tempo, decadência, fim, o lodo que consome',
    vence: 'sangue',
    fracoContra: 'energia',
  },
  {
    id: 'conhecimento',
    nome: 'Conhecimento',
    cor: 'Dourado',
    temas: 'Mente, símbolos, controle, saber proibido',
    vence: 'energia',
    fracoContra: 'sangue',
  },
  {
    id: 'energia',
    nome: 'Energia',
    cor: 'Roxo',
    temas: 'Caos, acaso, eletricidade, mudança',
    vence: 'morte',
    fracoContra: 'conhecimento',
  },
  {
    id: 'medo',
    nome: 'Medo',
    cor: 'Branco',
    temas: 'O medo puro, origem dos outros quatro',
    vence: null,
    fracoContra: null,
  },
] as const;

export type ElementoOp2 = (typeof ELEMENTOS_OP2)[number]['id'];

export interface PoderParanormalOp2 {
  id: string;
  elemento: Exclude<ElementoOp2, 'medo'>;
  grau: 1 | 2 | 3;
  nome: string;
  custo: string;
  efeito: string;
}

/** Os 12 poderes paranormais (3 por elemento — Cap. 6, pp. 41–42). */
export const PODERES_PARANORMAIS_OP2: readonly PoderParanormalOp2[] = [
  {
    id: 'pele-de-cicatriz',
    elemento: 'sangue',
    grau: 1,
    nome: 'Pele de cicatriz',
    custo: 'Reação + 1 PD',
    efeito: 'Contra um golpe, sua proteção sobe +2.',
  },
  {
    id: 'furia-rubra',
    elemento: 'sangue',
    grau: 2,
    nome: 'Fúria rubra',
    custo: 'Ação + 2 PD',
    efeito: 'Até o fim da cena, seus ataques causam +d6 de dano, mas você não pode esquivar.',
  },
  {
    id: 'banquete',
    elemento: 'sangue',
    grau: 3,
    nome: 'Banquete',
    custo: '3 PD + 1 PV',
    efeito: 'Durante a cena, sempre que derrubar um inimigo, recupera PV igual à RA do ataque.',
  },

  {
    id: 'passo-lento',
    elemento: 'morte',
    grau: 1,
    nome: 'Passo lento',
    custo: 'Ação + 1 PD',
    efeito: 'Um alvo a até 6 quadrados fica com −1 passo em Acrobacia e na esquiva por 1 rodada.',
  },
  {
    id: 'toque-do-tempo',
    elemento: 'morte',
    grau: 2,
    nome: 'Toque do tempo',
    custo: 'Ação + 2 PD',
    efeito:
      'Toque um alvo (Luta contra a esquiva dele): ele sofre 2d6 de dano, ignorando a proteção.',
  },
  {
    id: 'adiar-a-morte',
    elemento: 'morte',
    grau: 3,
    nome: 'Adiar a morte',
    custo: 'Uma vez por sessão',
    efeito: 'Quando morreria, volta com 1 PV. Perde todo o XP anotado e sobe +1 de NEX.',
  },

  {
    id: 'ler-intencoes',
    elemento: 'conhecimento',
    grau: 1,
    nome: 'Ler intenções',
    custo: 'Ação + 1 PD',
    efeito:
      'Pergunte ao mestre o que uma pessoa à vista quer agora. Ela percebe algo estranho com Intuição DT 10.',
  },
  {
    id: 'compreensao-subita',
    elemento: 'conhecimento',
    grau: 2,
    nome: 'Compreensão súbita',
    custo: 'Ação + 2 PD',
    efeito:
      'Num ponto de interesse, receba a informação de menor DT que ainda não tinha, sem teste. Uma vez por cena.',
  },
  {
    id: 'ordem-mental',
    elemento: 'conhecimento',
    grau: 3,
    nome: 'Ordem mental',
    custo: 'Ação + 3 PD',
    efeito:
      'Um alvo que te ouça faz Disciplina DT 13. Se falhar, obedece a uma ordem de até cinco palavras na próxima ação dele. Nada que o machuque.',
  },

  {
    id: 'faisca',
    elemento: 'energia',
    grau: 1,
    nome: 'Faísca',
    custo: 'Ação + 1 PD',
    efeito: 'Liga, desliga ou queima um aparelho à vista, ou causa d4 de dano a até 6 quadrados.',
  },
  {
    id: 'desvio',
    elemento: 'energia',
    grau: 2,
    nome: 'Desvio',
    custo: 'Reação + 2 PD',
    efeito:
      'Quando um ataque à distância te acertaria, ele erra e atinge outro alvo a até 2 quadrados de você, à escolha do mestre.',
  },
  {
    id: 'descarga',
    elemento: 'energia',
    grau: 3,
    nome: 'Descarga',
    custo: 'Ação + 4 PD + 1 PV',
    efeito:
      'Uma área de 3 por 3 quadrados a até 6 de distância sofre 4d6, aliados inclusive. Acrobacia DT 10 reduz à metade. (Regra da casa: o livro diz RA + 2d6.)',
  },
];

export interface RitualOp2 {
  id: string;
  nome: string;
  elemento: ElementoOp2 | 'qualquer';
  circulo: 1 | 2 | 3 | 4;
  custoPd: number;
  uso: string;
  efeito: string;
  ampliado: string;
}

/** Os 28 rituais de Ordem 2 · Livro de Regras da Mesa v1.2 (Cap. 6, pp. 43–46). */
export const RITUAIS_OP2: readonly RitualOp2[] = [
  // Conhecimento (7)
  {
    id: 'compreensao-paranormal',
    nome: 'Compreensão paranormal',
    elemento: 'conhecimento',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · toque · cena',
    efeito:
      'Você entende e se faz entender em qualquer idioma, falado ou escrito, inclusive símbolos do Outro Lado (qualquer teste para lê-los vira DT 4).',
    ampliado: '+1 PD, NEX 3: um aliado tocado também recebe o efeito.',
  },
  {
    id: 'enfeiticar',
    nome: 'Enfeitiçar',
    elemento: 'conhecimento',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · curto · cena · Disciplina',
    efeito:
      'Uma pessoa passa a te tratar como alguém querido e atende pedidos razoáveis. Qualquer ação hostil sua ou dos seus aliados contra ela encerra o efeito. Quando acaba, ela sabe que foi manipulada.',
    ampliado:
      '+2 PD, NEX 3: dê uma sugestão de uma frase; ela a cumpre se não for claramente perigosa para ela.',
  },
  {
    id: 'perturbacao',
    nome: 'Perturbação',
    elemento: 'conhecimento',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · curto · 1 rodada · Disciplina',
    efeito:
      'Dê uma ordem de uma palavra (“fuja”, “solte”, “caia”, “pare”). Na próxima ação, o alvo obedece.',
    ampliado: '+2 PD, NEX 3: até dois alvos, mesma ordem.',
  },
  {
    id: 'terceiro-olho',
    nome: 'Terceiro olho',
    elemento: 'conhecimento',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · pessoal · cena',
    efeito:
      'Você enxerga o paranormal: rastros de rituais, seres invisíveis, itens amaldiçoados e pessoas com NEX brilham na cor do elemento. Em investigação, +1 passo em Percepção e Ocultismo sobre o paranormal.',
    ampliado: '+1 PD: dura até o próximo interlúdio.',
  },
  {
    id: 'localizacao',
    nome: 'Localização',
    elemento: 'conhecimento',
    circulo: 2,
    custoPd: 2,
    uso: '2º · 2 PD · pessoal · sustentada',
    efeito:
      'Pense num objeto ou pessoa que já viu. Você sabe a direção e a distância aproximada até ele, se estiver a até 1 km.',
    ampliado:
      '+2 PD, NEX 4: qualquer distância na mesma cidade, ou algo que só conhece por descrição.',
  },
  {
    id: 'esconder-dos-olhos',
    nome: 'Esconder dos olhos',
    elemento: 'conhecimento',
    circulo: 2,
    custoPd: 2,
    uso: '2º · 2 PD · pessoal · sustentada',
    efeito:
      'Olhos comuns e câmeras não te veem. Barulho e cheiro ainda te denunciam (Furtividade contra Percepção com +1 passo para você). Atacar ou conjurar outro ritual encerra o efeito.',
    ampliado: '+3 PD, NEX 6: atacar não encerra, e você pode levar um aliado tocado junto.',
  },
  {
    id: 'controle-mental',
    nome: 'Controle mental',
    elemento: 'conhecimento',
    circulo: 4,
    custoPd: 4,
    uso: '4º · 4 PD · médio · sustentada · Disciplina',
    efeito:
      'Você decide a ação importante do alvo a cada rodada. Ele repete a Disciplina no fim de cada rodada; uma ordem contra a própria vida dá +1 passo a ele. Quando se liberta, lembra de tudo.',
    ampliado: '+4 PD, NEX 8: até três alvos.',
  },

  // Energia (6)
  {
    id: 'luz',
    nome: 'Luz',
    elemento: 'energia',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · toque · cena',
    efeito:
      'Um objeto brilha como uma lâmpada forte, iluminando até alcance curto, numa cor que você escolhe.',
    ampliado:
      '+1 PD: uma vez, você faz o objeto piscar forte. Quem estiver olhando faz Vigor contra o teste do ritual; se falhar, fica Cego por 1 rodada.',
  },
  {
    id: 'eletrocussao',
    nome: 'Eletrocussão',
    elemento: 'energia',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · curto · instantânea · Vigor',
    efeito:
      'Um raio atinge um alvo: 2d6 de dano de Energia, e ele fica Exposto por 1 rodada. Se passar no Vigor, sofre metade e não fica Exposto.',
    ampliado: '+2 PD, NEX 3: o raio vira uma linha até alcance médio e atinge todos nela.',
  },
  {
    id: 'amaldicoar-tecnologia',
    nome: 'Amaldiçoar tecnologia',
    elemento: 'energia',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · toque · cena',
    efeito:
      'Um aparelho ou arma de fogo recebe uma melhoria: um utensílio vira Aprimorado (+d6), ou uma arma causa +1 de dano e nunca trava nem fica sem munição na cena.',
    ampliado: '+2 PD, NEX 3: duas melhorias, ou o mesmo efeito em dois itens.',
  },
  {
    id: 'coincidencia-forcada',
    nome: 'Coincidência forçada',
    elemento: 'energia',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · curto · até o próximo teste',
    efeito: 'O acaso se dobra: um aliado (ou você) soma +d6 ao próximo teste nesta cena.',
    ampliado: '+2 PD, NEX 3: até três aliados.',
  },
  {
    id: 'chamas-do-caos',
    nome: 'Chamas do caos',
    elemento: 'energia',
    circulo: 2,
    custoPd: 2,
    uso: '2º · 2 PD · médio · veja · Acrobacia',
    efeito:
      'Escolha um fogo que você vê. Explodir: estoura num raio de 2 quadrados, 2d6 de dano (Acrobacia para metade). Moldar: move o fogo até 6 quadrados por rodada (sustentada). Apagar: todo fogo num raio de 4 quadrados se apaga.',
    ampliado: '+2 PD, NEX 5: a explosão causa 3d6 e deixa quem falhar Em chamas.',
  },
  {
    id: 'contencao-fantasmagorica',
    nome: 'Contenção fantasmagórica',
    elemento: 'energia',
    circulo: 2,
    custoPd: 2,
    uso: '2º · 2 PD · médio · sustentada · Acrobacia',
    efeito:
      'Laços de luz brotam do chão e prendem um alvo: ele fica Agarrado. No fim de cada rodada, pode tentar Atletismo contra o teste do ritual para se soltar.',
    ampliado: '+2 PD, NEX 4: até três alvos.',
  },

  // Morte (6)
  {
    id: 'cicatrizacao',
    nome: 'Cicatrização',
    elemento: 'morte',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · toque · instantânea',
    efeito: 'O tempo corre só na ferida: o alvo recupera 2d6 PV e envelhece alguns dias.',
    ampliado: '+2 PD, NEX 3: recupera 3d6 PV.',
  },
  {
    id: 'decadencia',
    nome: 'Decadência',
    elemento: 'morte',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · toque · instantânea · Vigor',
    efeito:
      'Os órgãos do alvo envelhecem num instante: 2d6 de dano de Morte, que ignora proteção. Vigor para metade. Tocar quem não quer ser tocado exige vencer Luta contra a esquiva dele.',
    ampliado: '+2 PD, NEX 3: alcance curto, sem precisar tocar.',
  },
  {
    id: 'consumir-manancial',
    nome: 'Consumir manancial',
    elemento: 'morte',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · pessoal · cena',
    efeito:
      'Plantas murcham e insetos caem mortos à sua volta: você recebe d6 + 2 PV temporários, que são perdidos primeiro e somem no fim da cena.',
    ampliado:
      '+2 PD, NEX 4: também drena d4 PV de cada inimigo ao seu lado e soma aos temporários.',
  },
  {
    id: 'desacelerar-impacto',
    nome: 'Desacelerar impacto',
    elemento: 'morte',
    circulo: 2,
    custoPd: 2,
    uso: '2º · 2 PD · toque · cena',
    efeito:
      'Golpes e tiros chegam ao alvo mais devagar: a proteção dele sobe +2 (não vale contra rituais, fogo ou queda).',
    ampliado: '+1 PD: ele também não sofre dano de queda na cena.',
  },
  {
    id: 'velocidade-mortal',
    nome: 'Velocidade mortal',
    elemento: 'morte',
    circulo: 2,
    custoPd: 2,
    uso: '2º · 2 PD · toque · sustentada (máx. 3 rodadas)',
    efeito:
      'O alvo vive mais rápido que o mundo: faz uma ação importante extra por rodada (não pode conjurar com ela). Quando o efeito acaba, fica Lento por 1 rodada.',
    ampliado: '+3 PD, NEX 5: o alvo não fica Lento no fim.',
  },
  {
    id: 'ancora-temporal',
    nome: 'Âncora temporal',
    elemento: 'morte',
    circulo: 3,
    custoPd: 3,
    uso: '3º · 3 PD · médio · sustentada · Disciplina',
    efeito:
      'O alvo fica preso ao instante: não consegue se afastar mais de 2 quadrados do ponto onde estava, e cada tentativa custa d6 de dano. Repete a Disciplina no fim de cada rodada.',
    ampliado: '+3 PD, NEX 6: também fica Lento enquanto durar.',
  },

  // Sangue (6)
  {
    id: 'arma-atroz',
    nome: 'Arma atroz',
    elemento: 'sangue',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · toque · cena',
    efeito:
      'Veias vermelhas cobrem uma arma de corpo a corpo: ela causa +2 de dano, e um sucesso crítico com ela deixa o alvo Sangrando.',
    ampliado: '+2 PD, NEX 3: o bônus vira +d6.',
  },
  {
    id: 'armadura-de-sangue',
    nome: 'Armadura de sangue',
    elemento: 'sangue',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · pessoal · cena',
    efeito: 'Seu sangue endurece sobre a pele: proteção +1, que se soma a qualquer outra.',
    ampliado: '+2 PD, NEX 3: proteção +2.',
  },
  {
    id: 'odio-incontrolavel',
    nome: 'Ódio incontrolável',
    elemento: 'sangue',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · toque · cena',
    efeito:
      'O alvo (você ou um aliado que aceite) ganha +1 passo em Luta e Atletismo e +2 de dano corpo a corpo, mas sofre −1 passo em todos os testes de Mente e não consegue recuar de uma luta.',
    ampliado: '+2 PD, NEX 4: também +1 passo em Vigor.',
  },
  {
    id: 'transfusao-vital',
    nome: 'Transfusão vital',
    elemento: 'sangue',
    circulo: 2,
    custoPd: 2,
    uso: '2º · 2 PD · toque · instantânea',
    efeito:
      'Você perde até 10 PV, à sua escolha. Os aliados que estiver tocando recuperam esse total, dividido como quiser.',
    ampliado: '+2 PD, NEX 4: alcance curto; você pode perder até 15 PV.',
  },
  {
    id: 'descarnar',
    nome: 'Descarnar',
    elemento: 'sangue',
    circulo: 2,
    custoPd: 2,
    uso: '2º · 2 PD · curto · instantânea · Vigor',
    efeito:
      'Cortes se abrem sozinhos na pele do alvo: 3d6 de dano e Sangrando. Se passar no Vigor, sofre metade e não sangra.',
    ampliado: '+3 PD, NEX 5: 4d6 de dano.',
  },
  {
    id: 'ferver-sangue',
    nome: 'Ferver sangue',
    elemento: 'sangue',
    circulo: 3,
    custoPd: 3,
    uso: '3º · 3 PD · curto · sustentada (máx. 3 rodadas) · Vigor',
    efeito:
      'O sangue do alvo entra em ebulição: no fim de cada rodada, ele sofre 2d6 de dano e fica Exposto. Passando no Vigor, sofre metade e não fica Exposto naquela rodada; passando duas vezes seguidas, o ritual acaba.',
    ampliado: '+3 PD, NEX 6: dois alvos.',
  },

  // Qualquer elemento (1) e Medo (2)
  {
    id: 'amaldicoar-arma',
    nome: 'Amaldiçoar arma',
    elemento: 'qualquer',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · toque · cena',
    efeito:
      'A arma (de corpo a corpo, de disparo ou a munição de uma arma de fogo) causa +d6 de dano do elemento escolhido. Contra uma criatura fraca a esse elemento, o dano todo dobra.',
    ampliado: '+2 PD, NEX 3: dura até o próximo interlúdio.',
  },
  {
    id: 'cineraria',
    nome: 'Cinerária',
    elemento: 'medo',
    circulo: 1,
    custoPd: 1,
    uso: '1º · 1 PD · curto · cena (NEX 5)',
    efeito:
      'Uma névoa cinzenta cobre um raio de 3 quadrados. Rituais conjurados de dentro dela custam 1 PD a menos (mínimo 1), e o teste do ritual recebe +d4.',
    ampliado: '+2 PD: a névoa também dá escuridão parcial a quem está fora olhando para dentro.',
  },
  {
    id: 'dissipar-ritual',
    nome: 'Dissipar ritual',
    elemento: 'medo',
    circulo: 3,
    custoPd: 3,
    uso: '3º · 3 PD · médio · instantânea (NEX 5)',
    efeito:
      'Encerre um ritual ativo num alvo, objeto ou área: role Emoção + Ocultismo contra o total de quem o conjurou (DT 10 se ninguém souber). Contra um item amaldiçoado, ele fica sem efeito até o fim da cena.',
    ampliado: '+3 PD, NEX 7: todos os rituais ativos na área de uma vez.',
  },
];

export interface ItemAmaldicoadoOp2 {
  id: string;
  nome: string;
  elemento: Exclude<ElementoOp2, 'medo'>;
  beneficio: string;
  maldicao: string;
}

/** Os 8 itens amaldiçoados (Cap. 6, pp. 46–47). */
export const ITENS_AMALDICOADOS_OP2: readonly ItemAmaldicoadoOp2[] = [
  {
    id: 'faca-sedenta',
    nome: 'Faca sedenta',
    elemento: 'sangue',
    beneficio: 'Arma leve que causa RA+2 e conta como amaldiçoada com Sangue.',
    maldicao: 'Em cada cena em que ela não ferir ninguém, você perde 1 PD.',
  },
  {
    id: 'coracao-pulsante',
    nome: 'Coração pulsante (amuleto)',
    elemento: 'sangue',
    beneficio: 'Uma vez por cena, como ação menor, recupere d6 PV.',
    maldicao:
      'Fome constante: em todo interlúdio, uma das suas ações precisa ser Comer bem, ou você perde d4 PD.',
  },
  {
    id: 'relogio-parado',
    nome: 'Relógio parado',
    elemento: 'morte',
    beneficio:
      'Uma vez por sessão, depois de ver o resultado de um teste seu, desfaça-o e role de novo.',
    maldicao:
      'A cada uso, você envelhece um ano, e o mestre anota. Com cinco anotados, algo vem cobrar.',
  },
  {
    id: 'ampulheta-de-cinzas',
    nome: 'Ampulheta de cinzas',
    elemento: 'morte',
    beneficio:
      'Ação + 2 PD: todos num raio de 3 quadrados ficam Lentos por 1 rodada (Disciplina DT 10 evita).',
    maldicao: 'Você também fica Lento, sem teste.',
  },
  {
    id: 'lente-da-verdade',
    nome: 'Lente da verdade',
    elemento: 'conhecimento',
    beneficio: 'Utensílio: +d6 em Percepção e Pesquisa ao investigar pontos de interesse.',
    maldicao: 'Cada vez que usar, Disciplina DT 7; se falhar, sofre 1 de dano mental.',
  },
  {
    id: 'diario-que-responde',
    nome: 'Diário que responde',
    elemento: 'conhecimento',
    beneficio:
      'Uma vez por cena, gaste 2 PD e escreva uma pergunta de sim ou não sobre o mistério: a resposta aparece, verdadeira.',
    maldicao:
      'No fim de cada missão, o diário faz um pedido escrito. Recusar custa d6 PD máximos até o pedido ser cumprido.',
  },
  {
    id: 'moeda-viciada',
    nome: 'Moeda viciada',
    elemento: 'energia',
    beneficio:
      'Uma vez por cena, troque o resultado de um dado seu pelo valor máximo daquele dado.',
    maldicao: 'No próximo teste seu na mesma cena, um dos dados vira 1.',
  },
  {
    id: 'radio-de-estatica',
    nome: 'Rádio de estática',
    elemento: 'energia',
    beneficio:
      'Ação + 1 PD: sintonize vozes do Outro Lado e pergunte ao mestre se há perigo paranormal a até 100 m e em que direção.',
    maldicao:
      'Enquanto estiver ligado a ele, aparelhos elétricos ao seu redor falham numa falha crítica de qualquer pessoa do grupo.',
  },
];
