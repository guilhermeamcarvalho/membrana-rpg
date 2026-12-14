// O roteiro do Mestre do treino (treino de jogador): decide, pelo estado da mesa e pelo que a
// pessoa já fez, o próximo comando do mestre. Puro: quem executa, espera entre um passo e outro e
// guarda a memória é mestre-automatico.ts.
//
// A história, em ordem: a chegada na casa (narração), a sala depois que a jogadora fala no chat, o
// pedido de Percepção perto da mancha, o bilhete que aparece, o barulho depois que ela apresenta o
// bilhete ao grupo, o vulto que chega e o combate. O vulto é um capanga fraco: ataca na vez dele e
// foge quando fica com metade do PV ou deixa a Rita com metade (ninguém morre no treino). Se a Rita
// ainda não atacou, ele não foge nem bate mais: hesita e passa a vez, para ela praticar o ataque.
import {
  armaDoGolpe,
  dadosDoTeste,
  ID_DA_RITA_NO_COMBATE,
  ID_DO_VULTO_NO_COMBATE,
  periciaDaReacao,
  rolar,
  testeDeAmeaca,
  type ComandoDaMesa,
  type EstadoDaMesa,
  type EventoDaMesa,
  type FichaDeAmeaca,
  type ParticipanteDoCombate,
  type PericiaOp2,
  type Ponto,
  type Rng,
  type TokenNaMesa,
} from '@membrana/shared';

/** Onde fica a mancha de sangue (o ponto 1) e quão perto a Rita precisa chegar dela. */
export const MANCHA: Ponto = { x: 400, y: 690 };
export const PERTO_DA_MANCHA = 160;
const CELULA = 80;

export interface MemoriaDoTreino {
  /** Os passos únicos já dados, pelo id. */
  feitos: string[];
  /** A jogadora abriu a mesa. */
  entrou: boolean;
  /** A jogadora escreveu no chat (fora a narração). */
  falou: boolean;
  /** O resultado do teste de Percepção pedido pelo mestre; nulo antes dele. */
  teste: 'sucesso' | 'falha' | null;
  /** A jogadora apresentou o bilhete ao grupo. */
  apresentou: boolean;
  /** A vez em que o vulto já atacou (`rodada:turno`): na mesma vez, ele só passa o turno. */
  agiuEm: string | null;
  /** A Rita já atacou o vulto (acertando ou não). */
  ritaAtacou: boolean;
}

export const memoriaNova = (): MemoriaDoTreino => ({
  feitos: [],
  entrou: false,
  falou: false,
  teste: null,
  apresentou: false,
  agiuEm: null,
  ritaAtacou: false,
});

/** O que o roteiro precisa saber de fora do estado da mesa. */
export interface ContextoDoRoteiro {
  /** A conta do Mestre do treino: o que ela manda não conta como ação da jogadora. */
  mestreId: string;
  /** A ficha do vulto (do Escudo), para rolar os ataques e reações dele. */
  fichaDoVulto: FichaDeAmeaca;
  nomeDoVulto: string;
  ameacaId: string;
  /** PV atual e máximo de um personagem, pela ficha (o combate lê a vida do jogador de lá). */
  vida: (personagemId: string) => { pv: number; pvMax: number } | null;
  sorteio: Rng;
}

/** Um passo do mestre: o comando e, se for único, o id que vai para `feitos`. */
export interface PassoDoMestre {
  id: string | null;
  comando: ComandoDaMesa;
  /** O que lembrar quando o comando der certo. */
  lembrar?: Partial<MemoriaDoTreino>;
}

/** Anota na memória o que a jogadora fez (os eventos de um comando dela). */
export function registrarSinais(
  memoria: MemoriaDoTreino,
  eventos: readonly EventoDaMesa[],
  autorId: string,
  mestreId: string,
): MemoriaDoTreino {
  let nova = memoria;
  // O ataque da Rita se resolve no comando de quem reage (o mestre): conta venha de quem vier.
  if (
    eventos.some(
      (e) => e.type === 'combat.attackResolved' && e.atacanteId === ID_DA_RITA_NO_COMBATE,
    )
  ) {
    nova = { ...nova, ritaAtacou: true };
  }
  if (autorId === mestreId) return nova;
  for (const evento of eventos) {
    if (evento.type === 'chat.message' && !evento.narracao) nova = { ...nova, falou: true };
    if (
      evento.type === 'test.resolved' &&
      !evento.doAtaque &&
      evento.registro.periciaId === 'percepcao' &&
      nova.feitos.includes('pedir-teste') &&
      nova.teste === null
    ) {
      const veredito = evento.registro.resultado.veredito;
      const passou = veredito === 'sucesso' || veredito === 'critico';
      nova = { ...nova, teste: passou ? 'sucesso' : 'falha' };
    }
    if (evento.type === 'clue.presented') nova = { ...nova, apresentou: true };
  }
  return nova;
}

const narrar = (id: string, texto: string): PassoDoMestre => ({
  id,
  comando: { type: 'chat.send', texto, narracao: true },
});

const distancia = (a: Ponto, b: Ponto) => Math.hypot(a.x - b.x, a.y - b.y);

/** A casa vizinha livre da Rita (sem diagonal: o golpe de corpo a corpo alcança 1 quadrado). */
function aoLado(estado: EstadoDaMesa, alvo: TokenNaMesa): Ponto {
  const largura = estado.mapa?.largura ?? Infinity;
  const altura = estado.mapa?.altura ?? Infinity;
  const candidatos: Ponto[] = [
    { x: alvo.x + CELULA, y: alvo.y },
    { x: alvo.x - CELULA, y: alvo.y },
    { x: alvo.x, y: alvo.y + CELULA },
    { x: alvo.x, y: alvo.y - CELULA },
  ];
  return (
    candidatos.find(
      (p) =>
        p.x > 0 &&
        p.y > 0 &&
        p.x < largura &&
        p.y < altura &&
        !estado.tokens.some((t) => t.id !== alvo.id && t.x === p.x && t.y === p.y),
    ) ?? { x: alvo.x + CELULA, y: alvo.y }
  );
}

const colados = (a: Ponto, b: Ponto) => distancia(a, b) <= CELULA + 1;

/** Os dados de um teste do vulto, rolados pelo mestre (no app). */
function dadosDoVulto(ctx: ContextoDoRoteiro, periciaId: PericiaOp2) {
  const valores = dadosDoTeste(testeDeAmeaca(ctx.fichaDoVulto, periciaId, null)).map((d) =>
    rolar(d.tipo, ctx.sorteio),
  );
  return { valores, origem: 'app' as const };
}

const TEXTOS = {
  abertura:
    'Chove forte na Rua das Acácias. A porta da casa está entreaberta e a luz da sala pisca. Lá dentro, cheiro de ferrugem. Você é a Rita Paiva, investigadora da Ordem. Para dizer o que a Rita faz, escreva no chat, aqui embaixo.',
  sala: 'A sala está revirada: almofadas no chão, um porta-retratos quebrado. Perto do sofá, uma mancha escura no tapete, o ponto 1 do mapa. Arraste o token da Rita até perto da mancha para olhar de perto.',
  perto:
    'Rita se agacha ao lado da mancha. Tem alguma coisa estranha neste tapete... Vou pedir um teste de Percepção: clique em Rolar na janela que abrir.',
  sucesso:
    'Rita repara que o tapete está levantado num canto. Debaixo dele, um papel dobrado: um bilhete rasgado.',
  falha:
    'Rita não acha nada de cara, mas tropeça no tapete, que se levanta num canto. Debaixo dele, um papel dobrado: um bilhete rasgado.',
  dicaDaPista:
    'O bilhete apareceu no mapa. Leve a Rita até ele e clique em Guardar pista. Aproveite para investigar a mancha: clique no ponto 1. Quando o bilhete estiver com você, apresente-o ao grupo na aba Pistas.',
  barulho:
    'Mal você mostra o bilhete, um baque vem do fundo da casa. As luzes do corredor acendem sozinhas... e algo se arrasta na sua direção.',
  combate:
    'Combate! Role a iniciativa da Rita na janela que abriu. Na sua vez, ataque o vulto e depois encerre o turno.',
  hesita:
    'O vulto recua um passo e ronda a Rita, sem atacar. É a sua chance: na sua vez, toque em Atacar com a pistola e clique nele.',
  fuga: 'O vulto solta um guincho, recua para o escuro do corredor e some pela janela do quarto do casal.',
  queda: 'O vulto cai, desfaz-se em fumaça escura e deixa só um cheiro de ferrugem no ar.',
  fim: 'A casa fica em silêncio. Fim da cena: você completou o treino de jogador! Pode sair do treino pelo menu do topo, ou continuar explorando a casa.',
};

/** O próximo passo do mestre, ou nulo se agora é a vez da jogadora. */
export function proximoPasso(
  estado: EstadoDaMesa,
  memoria: MemoriaDoTreino,
  ctx: ContextoDoRoteiro,
): PassoDoMestre | null {
  const feito = (id: string) => memoria.feitos.includes(id);
  const rita = estado.tokens.find((t) => t.personagemId !== null);
  const vulto = estado.tokens.find((t) => t.personagemId === null && t.nome === ctx.nomeDoVulto);
  if (!rita) return null;

  // A investigação, um passo por vez.
  if (!memoria.entrou) return null;
  if (!feito('abertura')) return narrar('abertura', TEXTOS.abertura);
  if (!memoria.falou) return null;
  if (!feito('sala')) return narrar('sala', TEXTOS.sala);
  if (!feito('perto')) {
    return distancia(rita, MANCHA) <= PERTO_DA_MANCHA ? narrar('perto', TEXTOS.perto) : null;
  }
  if (!feito('pedir-teste')) {
    return {
      id: 'pedir-teste',
      comando: { type: 'group.requestTest', periciaId: 'percepcao', dt: 6 },
    };
  }
  if (!memoria.teste) return null;
  if (!feito('resultado')) return narrar('resultado', TEXTOS[memoria.teste]);
  if (!feito('bilhete')) {
    const bilhete = estado.pistas[0];
    if (!bilhete) return null;
    return { id: 'bilhete', comando: { type: 'clue.update', pistaId: bilhete.id, visivel: true } };
  }
  if (!feito('dica-pista')) return narrar('dica-pista', TEXTOS.dicaDaPista);
  if (!memoria.apresentou) return null;

  // O vulto aparece e o combate começa.
  if (!vulto) return null;
  if (!feito('barulho')) return narrar('barulho', TEXTOS.barulho);
  if (!feito('luz')) return { id: 'luz', comando: { type: 'darkness.remove', tudo: true } };
  if (!feito('vulto-aparece')) {
    return {
      id: 'vulto-aparece',
      comando: { type: 'token.update', tokenId: vulto.id, oculto: false },
    };
  }
  if (!feito('vulto-chega')) {
    const destino = aoLado(estado, rita);
    return {
      id: 'vulto-chega',
      comando: { type: 'token.move', tokenId: vulto.id, ...destino },
    };
  }
  if (!feito('preparar')) {
    return {
      id: 'preparar',
      comando: {
        type: 'combat.prepare',
        modo: 'automatico',
        participantes: [
          {
            id: ID_DA_RITA_NO_COMBATE,
            tipo: 'jogador',
            nome: rita.nome,
            tokenId: rita.id,
            donoId: rita.donoId,
            personagemId: rita.personagemId,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
          {
            id: ID_DO_VULTO_NO_COMBATE,
            tipo: 'npc',
            nome: vulto.nome,
            tokenId: vulto.id,
            donoId: null,
            personagemId: null,
            oculto: false,
            incapacitado: false,
            condicoes: [],
            ameacaId: ctx.ameacaId,
            pv: ctx.fichaDoVulto.pvMax,
            pvMax: ctx.fichaDoVulto.pvMax,
            pd: ctx.fichaDoVulto.pdMax,
            pdMax: ctx.fichaDoVulto.pdMax,
            ficha: ctx.fichaDoVulto,
          },
        ],
      },
    };
  }
  if (!feito('convite-combate')) return narrar('convite-combate', TEXTOS.combate);
  if (!feito('iniciativa-vulto')) {
    if (!estado.iniciativa) return null;
    return {
      id: 'iniciativa-vulto',
      comando: { type: 'combat.rollInitiative', participanteId: ID_DO_VULTO_NO_COMBATE },
    };
  }

  // O desfecho: o combate acaba, o vulto some e a cena fecha.
  if (feito('fuga') || feito('queda')) {
    if (estado.combate?.ativo) return { id: null, comando: { type: 'combat.end' } };
    // Fugiu pela janela ou virou fumaça: nos dois casos, o vulto sai do mapa.
    if (!feito('vulto-some')) {
      return {
        id: 'vulto-some',
        comando: { type: 'token.update', tokenId: vulto.id, oculto: true },
      };
    }
    if (!feito('fim')) return narrar('fim', TEXTOS.fim);
    return null;
  }

  return vezDoVulto(estado, memoria, ctx, rita, vulto);
}

/** No combate: o vulto reage, ataca na vez dele, passa o turno ou foge. */
function vezDoVulto(
  estado: EstadoDaMesa,
  memoria: MemoriaDoTreino,
  ctx: ContextoDoRoteiro,
  rita: TokenNaMesa,
  vulto: TokenNaMesa,
): PassoDoMestre | null {
  const combate = estado.combate;
  if (!combate?.ativo) return null;
  const doVulto = combate.participantes.find((p) => p.id === ID_DO_VULTO_NO_COMBATE);
  const daRita = combate.participantes.find((p) => p.id === ID_DA_RITA_NO_COMBATE);
  if (!doVulto || !daRita) return null;

  const ataque = combate.ataque;
  if (ataque?.fase === 'reacao') {
    // A Rita decide a reação dela; o vulto se esquiva se puder.
    if (ataque.alvoId !== doVulto.id) return null;
    const reacao = ataque.reacoes.includes('esquivar') ? 'esquivar' : 'nenhuma';
    const pericia = periciaDaReacao(reacao);
    return {
      id: null,
      comando: {
        type: 'combat.attackReact',
        ataqueId: ataque.id,
        reacao,
        ...(pericia && { dados: dadosDoVulto(ctx, pericia) }),
      },
    };
  }

  if (caiu(doVulto)) return narrar('queda', TEXTOS.queda);
  const ritaFerida = ritaNaMetade(daRita, ctx);
  if (metadeOuMenos(doVulto.pv, doVulto.pvMax) || (ritaFerida && memoria.ritaAtacou)) {
    return narrar('fuga', TEXTOS.fuga);
  }

  const daVez = combate.participantes[combate.turnoIndex];
  if (daVez?.id !== doVulto.id) return null;
  const vez = `${String(combate.rodada)}:${String(combate.turnoIndex)}`;
  if (memoria.agiuEm === vez) return { id: null, comando: { type: 'combat.nextTurn' } };
  if (ritaFerida) {
    // Ferida e sem ter atacado ainda: o vulto ronda e deixa a vez para ela.
    if (!memoria.feitos.includes('hesita')) return narrar('hesita', TEXTOS.hesita);
    return { id: null, comando: { type: 'combat.nextTurn' }, lembrar: { agiuEm: vez } };
  }
  if (!colados(vulto, rita)) {
    return {
      id: null,
      comando: { type: 'token.move', tokenId: vulto.id, ...aoLado(estado, rita) },
    };
  }
  const golpe = ctx.fichaDoVulto.golpes?.[0];
  if (!golpe) return { id: null, comando: { type: 'combat.nextTurn' }, lembrar: { agiuEm: vez } };
  return {
    id: null,
    comando: {
      type: 'combat.attackDeclare',
      atacanteId: doVulto.id,
      alvoId: daRita.id,
      arma: armaDoGolpe(golpe),
      dados: dadosDoVulto(ctx, 'luta'),
    },
    lembrar: { agiuEm: vez },
  };
}

const caiu = (p: ParticipanteDoCombate) =>
  p.morto === true || p.incapacitado || (p.pv !== undefined && p.pv <= 0);

const metadeOuMenos = (pv: number | undefined, pvMax: number | undefined) =>
  pv !== undefined && pvMax !== undefined && pv <= pvMax / 2;

function ritaNaMetade(p: ParticipanteDoCombate, ctx: ContextoDoRoteiro): boolean {
  const vida = p.personagemId ? ctx.vida(p.personagemId) : null;
  return vida !== null && metadeOuMenos(vida.pv, vida.pvMax);
}
