// Itens na mesa (issue 240): equipar e guardar, usar (curar, efeito, rolar, ligar e desligar),
// recarregar e desfazer um uso. O jogador mexe só nos itens do próprio personagem; o mestre, em
// qualquer ficha do caso. Atacar com o item é pelo fluxo de ataque do combate (ataque.ts), que
// gasta a carga das armas que pedem (Rajada).
//
// O modo de automação (#235) vale também aqui; fora do combate, a mesa fica no assistido:
//   - automático: rola, aplica a cura e gasta a carga na hora;
//   - assistido: rola e gasta a carga; a cura espera o mestre aplicar;
//   - manual: só gasta a carga e avisa a mesa; dados e cura são à mão.
// Todo uso fica em `estado.usosDeItens` e vai para o registro; desfazer devolve a carga e tira a
// cura que entrou. A ficha é gravada por último, quando nada mais pode recusar.
import {
  acaoGastaCarga,
  acoesUsaveis,
  ajustarVida,
  alcanceDoAtaque,
  alternarLigado,
  alvosNaArea,
  armaDoAlcanceDoItem,
  beneficioDoItem,
  DESARMADO,
  devolverCarga,
  ErroDeRegra,
  espacosDeItens,
  espacosOcupados,
  estadoDaCarga,
  gastarCarga,
  itemEquipado,
  luzAcesaDosItens,
  MAX_ITENS_NO_CHAO,
  MOLDES_NO_MAPA,
  migrarFicha,
  nomeDaPericia,
  podeConduzirMesa,
  prontoParaUsar,
  recarregar,
  recusaParaEquipar,
  recarregarItensDaCena,
  rolarExpressao,
  sobBreu,
  temCargaPara,
  testarPericia,
  textoDaCarga,
  USOS_DE_ITENS_GUARDADOS,
  type AcaoDoItem,
  type EventoDaMesaSemSeq,
  type FichaOp2,
  type ItemDaFicha,
  type ItemNoChao,
  type MaldicaoPendenteDoUso,
  type ModoDeAutomacao,
  type MoldeDeArea,
  type Ponto,
  type UsoDeItem,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { abrirArea } from './area.ts';
import { participante } from './ataque.ts';
import { aplicarNaVida, comVidaDaFicha, desfazerAjuste, exigirCombateAtivo } from './combate.ts';
import { exigirMapa, Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { resolverPersonagemId } from './investigar.ts';
import { gastarAcaoImportante } from './turno.ts';

/** A arma tem a propriedade Automática em algum ataque (Cap. 3). */
const ehAutomatica = (item: Pick<ItemDaFicha, 'acoes'>) =>
  (item.acoes ?? []).some(
    (a) => a.tipo === 'atacar' && (a.propriedades?.includes('automatica') ?? false),
  );

type AcaoDe<T extends AcaoDoItem['tipo']> = Extract<AcaoDoItem, { tipo: T }>;

const mestre = (ctx: Contexto) => podeConduzirMesa(ctx.quem, ctx.campanha);

function fichaDe(ctx: Contexto, personagemId: string): FichaOp2 {
  const alvo = ctx.fichaNoCaso(personagemId);
  if (!alvo) throw new Recusa('Esse personagem não está neste caso.');
  return migrarFicha(alvo.ficha);
}

function lerItem(ctx: Contexto, personagemId: string, itemId: string) {
  const ficha = fichaDe(ctx, personagemId);
  const item = ficha.itens.find((i) => i.id === itemId);
  if (!item) throw new Recusa('Esse item não está na ficha.');
  return { ficha, item };
}

/** Grava a mudança num item da ficha. Chame por último. */
function trocarItem(
  ctx: Contexto,
  personagemId: string,
  itemId: string,
  mudar: (item: ItemDaFicha) => ItemDaFicha,
) {
  ctx.mudarFicha?.(personagemId, (f) => ({
    ...f,
    itens: f.itens.map((i) => (i.id === itemId ? mudar(i) : i)),
  }));
}

const fichaMudou = (ctx: Contexto, personagemId: string): EventoDaMesaSemSeq => ({
  type: 'character.changed',
  campanhaId: ctx.campanha.id,
  personagemId,
  removido: false,
});

/** Atualiza o raio de luz acesa do token no palco quando muda na ficha (issue 241). */
function sincronizarLuzDoToken(ctx: Contexto, personagemId: string): EventoDaMesaSemSeq[] {
  const luz = luzAcesaDosItens(fichaDe(ctx, personagemId).itens);
  const eventos: EventoDaMesaSemSeq[] = [];
  for (const token of ctx.estado.tokens) {
    if (token.personagemId !== personagemId) continue;
    if ((token.luzQuadrados ?? 0) === luz) continue;
    if (luz > 0) token.luzQuadrados = luz;
    else delete token.luzQuadrados;
    eventos.push({ type: 'token.changed', tokenId: token.id, token });
  }
  return eventos;
}

/** O modo do combate ativo; fora dele, assistido. */
function modoDaMesa(ctx: Contexto): ModoDeAutomacao {
  const c = ctx.estado.combate;
  return c?.ativo ? (c.modoAutomacao ?? 'assistido') : 'assistido';
}

/** Guarda o uso (novo ou atualizado) e avisa a mesa. */
function guardarUso(ctx: Contexto, uso: UsoDeItem): EventoDaMesaSemSeq {
  const lista = ctx.estado.usosDeItens ?? [];
  ctx.estado.usosDeItens = lista.some((u) => u.id === uso.id)
    ? lista.map((u) => (u.id === uso.id ? uso : u))
    : [...lista, uso].slice(-USOS_DE_ITENS_GUARDADOS);
  return { type: 'item.used', uso };
}

function rolar(expressao: string, sorteio: Contexto['sorteio']): NonNullable<UsoDeItem['rolagem']> {
  try {
    const r = rolarExpressao(expressao, sorteio);
    return { expressao: r.expressao, dados: r.dados, total: r.total };
  } catch (erro) {
    if (erro instanceof ErroDeRegra) throw new Recusa(erro.message);
    throw erro;
  }
}

/** O aviso da maldição que pega ao usar o item. */
function maldicaoAoUsar(item: ItemDaFicha): string[] {
  const m = item.maldicao;
  if (m?.gatilho !== 'ao-usar') return [];
  const teste = m.periciaId && m.dt ? ` ${nomeDaPericia(m.periciaId)} DT ${String(m.dt)}.` : '';
  const pd = m.danoPd ? ` −${String(m.danoPd)} PD.` : '';
  return [`Maldição: ${m.descricao}${teste}${pd}`];
}

function novoUso(
  ctx: Contexto,
  personagemId: string,
  ficha: FichaOp2,
  item: ItemDaFicha,
  acao: AcaoDoItem,
): UsoDeItem {
  const m = item.maldicao;
  const maldicao: MaldicaoPendenteDoUso | undefined =
    m?.gatilho === 'ao-usar'
      ? {
          gatilho: 'ao-usar',
          descricao: m.descricao,
          ...(m.periciaId && { periciaId: m.periciaId }),
          ...(m.dt !== undefined && { dt: m.dt }),
          ...(m.danoPd !== undefined && { danoPd: m.danoPd }),
          estado: 'pendente',
        }
      : undefined;
  return {
    id: novoId('uso'),
    em: new Date().toISOString(),
    autorId: ctx.quem.id,
    personagemId,
    personagemNome: ficha.nome,
    itemId: item.id,
    itemNome: item.nome,
    acaoNome: acao.nome,
    tipo: acao.tipo,
    alvoPersonagemId: null,
    alvoNome: null,
    rolagem: null,
    valor: null,
    detalhes: maldicaoAoUsar(item),
    gastouCarga: acaoGastaCarga(acao) && item.cargas !== undefined,
    estado: 'anunciado',
    ...(maldicao && { maldicao }),
  };
}

/** O campo e o quanto a cura mexe na vida: acordar é +1 PV em quem está caído. */
function ajusteDaCura(uso: UsoDeItem): { campo: 'pv' | 'pd'; delta: number } {
  if (uso.recurso === 'acordar') return { campo: 'pv', delta: 1 };
  return { campo: uso.recurso === 'pd' ? 'pd' : 'pv', delta: uso.valor ?? 0 };
}

/** Recusa a cura que não faria nada: PV cheio, ou acordar quem não está caído. */
function exigirQueCure(ficha: FichaOp2, recurso: 'pv' | 'pd' | 'acordar') {
  if (recurso === 'acordar') {
    if (ficha.pv > 0) throw new Recusa(`${ficha.nome} não está caído.`);
    return;
  }
  const maximo = recurso === 'pv' ? ficha.pvMax : ficha.pdMax;
  if (ficha[recurso] >= maximo) {
    throw new Recusa(`${ficha.nome} já está com o ${recurso.toUpperCase()} máximo.`);
  }
}

/** O participante do combate ativo que é este personagem, se houver. */
function participanteDo(ctx: Contexto, personagemId: string) {
  const c = ctx.estado.combate;
  if (!c?.ativo) return null;
  return c.participantes.find((p) => p.personagemId === personagemId) ?? null;
}

/**
 * Aplica a cura do uso no alvo: no combate, pelo mesmo ajuste do mestre (#234), que dá para
 * desfazer; fora dele, direto na ficha, guardando como estava. Devolve o uso aplicado e os eventos.
 */
function aplicarCura(
  ctx: Contexto,
  uso: UsoDeItem,
): { uso: UsoDeItem; eventos: EventoDaMesaSemSeq[] } {
  const alvoId = uso.alvoPersonagemId ?? uso.personagemId;
  const ficha = fichaDe(ctx, alvoId);
  exigirQueCure(ficha, uso.recurso ?? 'pv');
  const { campo, delta } = ajusteDaCura(uso);
  const participante = participanteDo(ctx, alvoId);
  if (participante) {
    const eventos = aplicarNaVida(ctx, participante.id, campo, delta, uso.itemNome);
    const ajuste = eventos.find((e) => e.type === 'combat.vitalsChanged');
    return {
      uso: {
        ...uso,
        estado: 'aplicado',
        ...(ajuste?.type === 'combat.vitalsChanged' && { registroId: ajuste.registroId }),
      },
      eventos,
    };
  }
  const antes = { pv: ficha.pv, pd: ficha.pd, condicoes: ficha.condicoes };
  ctx.mudarFicha?.(alvoId, (f) => {
    const r = ajustarVida(
      {
        tipo: 'jogador',
        pv: f.pv,
        pvMax: f.pvMax,
        pd: f.pd,
        pdMax: f.pdMax,
        incapacitado: f.pv === 0,
        condicoes: f.condicoes,
      },
      campo,
      delta,
    );
    return { ...f, pv: r.vida.pv, pd: r.vida.pd, condicoes: r.vida.condicoes };
  });
  return { uso: { ...uso, estado: 'aplicado', antes }, eventos: [fichaMudou(ctx, alvoId)] };
}

function usarCura(
  ctx: Contexto,
  personagemId: string,
  ficha: FichaOp2,
  item: ItemDaFicha,
  acao: AcaoDe<'curar'>,
  cmd: { alvoId?: string | undefined; comMelhoria?: boolean | undefined },
): EventoDaMesaSemSeq[] {
  const alvoId = cmd.alvoId ?? personagemId;
  if (acao.alvo === 'si' && alvoId !== personagemId) {
    throw new Recusa(`${item.nome} só cura quem usa.`);
  }
  if (!ctx.personagem(alvoId)) throw new Recusa('Esse personagem não está neste caso.');
  const alvo = alvoId === personagemId ? ficha : fichaDe(ctx, alvoId);
  exigirQueCure(alvo, acao.recurso);
  if (cmd.comMelhoria && !acao.melhoria) {
    throw new Recusa(`${item.nome} não tem teste para melhorar a cura.`);
  }

  const modo = modoDaMesa(ctx);
  const eventos = [...gastarAcaoImportante(ctx, personagemId)];
  let uso: UsoDeItem = {
    ...novoUso(ctx, personagemId, ficha, item, acao),
    recurso: acao.recurso,
    alvoPersonagemId: alvoId,
    alvoNome: alvo.nome,
  };

  if (modo === 'manual') {
    uso.detalhes.push('Modo manual: role e aplique a cura à mão.');
  } else {
    let formula = acao.formula;
    if (cmd.comMelhoria && acao.melhoria) {
      const { periciaId, dt } = acao.melhoria;
      const teste = testarPericia(ficha, { periciaId, dt }, ctx.sorteio);
      const registro = ctx.gravarTeste({
        personagemId,
        autorId: ctx.quem.id,
        origem: 'virtual',
        periciaId,
        teste,
      });
      eventos.push({ type: 'test.resolved', registro }, fichaMudou(ctx, personagemId));
      const { veredito } = teste.resultado;
      const passou = veredito === 'sucesso' || veredito === 'critico';
      uso = { ...uso, melhorou: passou };
      if (passou) formula = acao.melhoria.formula;
    }
    if (formula) {
      const rolagem = rolar(formula, ctx.sorteio);
      uso = { ...uso, rolagem, valor: rolagem.total };
    }
    if (modo === 'automatico') {
      const aplicado = aplicarCura(ctx, uso);
      uso = aplicado.uso;
      eventos.push(...aplicado.eventos);
    } else {
      uso = { ...uso, estado: 'pendente' };
    }
  }

  eventos.push(guardarUso(ctx, uso));
  return [...eventos, ...gastarCargaNoFim(ctx, personagemId, item, acao)];
}

const RODADAS_NO_TEXTO = /(\d+)\s*rodadas?/i;

function usarEfeito(
  ctx: Contexto,
  personagemId: string,
  ficha: FichaOp2,
  item: ItemDaFicha,
  acao: AcaoDe<'efeito'>,
  cmd: { alvoParticipanteId?: string | undefined; ponto?: Ponto | undefined },
): EventoDaMesaSemSeq[] {
  if (acao.alvo === 'area' && cmd.ponto) {
    const mapa = exigirMapa(ctx);
    const celula = mapa.grade.celula;
    const participanteAtivo = participanteDo(ctx, personagemId);
    const tokenOrigem = participanteAtivo
      ? ctx.estado.tokens.find((t) => t.id === participanteAtivo.tokenId)
      : ctx.estado.tokens.find((t) => t.personagemId === personagemId);
    if (tokenOrigem && celula > 0 && acao.alcance) {
      const distancia =
        Math.hypot(cmd.ponto.x - tokenOrigem.x, cmd.ponto.y - tokenOrigem.y) / celula;
      const alcance = alcanceDoAtaque(armaDoAlcanceDoItem(item.nome, acao.alcance), distancia);
      if (!alcance.dentro) {
        throw new Recusa('Esse ponto está fora do alcance do arremesso.');
      }
    }
    const moldesAtuais = ctx.estado.moldes ?? [];
    if (moldesAtuais.length >= MOLDES_NO_MAPA) {
      throw new Recusa(
        `O mapa já tem ${String(MOLDES_NO_MAPA)} moldes: tire algum antes de pôr outro.`,
      );
    }

    const raio = acao.raioQuadrados ?? 3;
    const molde: MoldeDeArea = { forma: 'circulo', centro: cmd.ponto, raio };
    const ehFumaca = !acao.dano && !acao.resistencia;

    if (!ehFumaca) {
      const combate = ctx.estado.combate?.ativo ? ctx.estado.combate : null;
      const automatico = combate !== null && modoDaMesa(ctx) !== 'manual';
      if (automatico && combate.area) {
        throw new Recusa('Já há uma área em andamento: encerre-a antes.');
      }
      const eventos = [...gastarAcaoImportante(ctx, personagemId)];
      const moldeId = novoId('mld');
      ctx.estado.moldes = [
        ...moldesAtuais,
        { id: moldeId, autorId: ctx.quem.id, molde, nome: item.nome },
      ];
      eventos.push({ type: 'template.changed', moldes: ctx.estado.moldes });

      const uso = novoUso(ctx, personagemId, ficha, item, acao);
      const atingidos = new Set(alvosNaArea(molde, ctx.estado.tokens, celula));
      const alvos = combate
        ? combate.participantes.filter((p) => p.tokenId !== null && atingidos.has(p.tokenId))
        : [];
      if (automatico && alvos.length > 0) {
        const daArea = abrirArea(ctx, {
          nome: `${item.nome} · ${acao.nome}`,
          moldeId,
          alvos: alvos.map((p) => ({ participanteId: p.id })),
          periciaId: acao.resistencia?.periciaId ?? null,
          dt: acao.resistencia?.dt ?? 10,
          sucesso: acao.resistencia?.metade ? 'metade' : 'nada',
          protecao: false,
          ...(acao.dano && { dano: acao.dano }),
          ...(acao.condicao && {
            condicaoNaFalha: acao.condicao.condicaoId,
            ...(acao.condicao.duracao && { duracaoCondicao: acao.condicao.duracao }),
          }),
        });
        eventos.push(...daArea);
        uso.detalhes.push(
          `Área de ${String(raio)} quadrados · ${String(alvos.length)} ${alvos.length === 1 ? 'alvo' : 'alvos'} na área.`,
        );
      } else {
        uso.detalhes.push(
          `Área de ${String(raio)} quadrados${automatico ? ' · nenhum alvo na área' : ''}.`,
        );
        if (acao.resistencia) {
          const { periciaId, dt, metade } = acao.resistencia;
          uso.detalhes.push(
            `Resistência: ${nomeDaPericia(periciaId)} DT ${String(dt)} (${metade ? 'passou, metade do dano' : 'passou, sem efeito'}).`,
          );
        }
        if (acao.dano && modoDaMesa(ctx) !== 'manual') {
          const rolagem = rolar(acao.dano, ctx.sorteio);
          uso.rolagem = rolagem;
          uso.valor = rolagem.total;
        }
      }
      eventos.push(guardarUso(ctx, uso));
      return [...eventos, ...gastarCargaNoFim(ctx, personagemId, item, acao)];
    }

    const eventos = [...gastarAcaoImportante(ctx, personagemId)];
    const achado = RODADAS_NO_TEXTO.exec(item.descricao);
    const rodadas = achado?.[1] ? Math.max(1, Number(achado[1])) : 3;
    const combate = ctx.estado.combate?.ativo ? ctx.estado.combate : null;
    const ateRodada = combate ? combate.rodada + rodadas - 1 : undefined;
    ctx.estado.moldes = [
      ...moldesAtuais,
      {
        id: novoId('mld'),
        autorId: ctx.quem.id,
        molde,
        nome: item.nome,
        tipo: 'fumaca',
        ...(ateRodada !== undefined && { ateRodada }),
      },
    ];
    eventos.push({ type: 'template.changed', moldes: ctx.estado.moldes });
    const uso = novoUso(ctx, personagemId, ficha, item, acao);
    uso.detalhes.push(
      `Fumaça de ${String(raio)} quadrados por ${String(rodadas)} rodadas: obscurece a visão dentro e através.`,
    );
    eventos.push(guardarUso(ctx, uso));
    return [...eventos, ...gastarCargaNoFim(ctx, personagemId, item, acao)];
  }

  if (acao.alvo === 'unico' && cmd.alvoParticipanteId) {
    const combate = exigirCombateAtivo(ctx);
    const alvo = participante(combate, cmd.alvoParticipanteId);
    const atacante = participanteDo(ctx, personagemId);
    if (atacante && alvo.id === atacante.id) {
      throw new Recusa('Escolha outro alvo para este efeito.');
    }
    if (atacante && acao.alcance) {
      const celula = ctx.estado.mapa?.grade.celula ?? 0;
      const ta = ctx.estado.tokens.find((t) => t.id === atacante.tokenId);
      const tb = ctx.estado.tokens.find((t) => t.id === alvo.tokenId);
      if (ta && tb && celula > 0) {
        const distancia = Math.hypot(tb.x - ta.x, tb.y - ta.y) / celula;
        const alcance = alcanceDoAtaque(armaDoAlcanceDoItem(item.nome, acao.alcance), distancia);
        if (!alcance.dentro) {
          throw new Recusa(`${alvo.nome} está fora do alcance de ${item.nome}.`);
        }
      }
    }
    if (acao.resistencia && modoDaMesa(ctx) !== 'manual') {
      if (combate.area) throw new Recusa('Já há uma área em andamento: encerre-a antes.');
      const eventos = [...gastarAcaoImportante(ctx, personagemId)];
      const daArea = abrirArea(ctx, {
        nome: `${item.nome} · ${acao.nome}`,
        alvos: [{ participanteId: alvo.id }],
        periciaId: acao.resistencia.periciaId,
        dt: acao.resistencia.dt,
        sucesso: acao.resistencia.metade ? 'metade' : 'nada',
        protecao: false,
        ...(acao.dano && { dano: acao.dano }),
        ...(acao.condicao && {
          condicaoNaFalha: acao.condicao.condicaoId,
          ...(acao.condicao.duracao && { duracaoCondicao: acao.condicao.duracao }),
        }),
      });
      const uso: UsoDeItem = {
        ...novoUso(ctx, personagemId, ficha, item, acao),
        alvoPersonagemId: alvo.personagemId,
        alvoNome: alvo.nome,
      };
      if (acao.condicao) {
        const { condicaoId, duracao } = acao.condicao;
        uso.detalhes.push(`Condição: ${condicaoId}${duracao ? ` (${duracao})` : ''}.`);
      }
      eventos.push(...daArea, guardarUso(ctx, uso));
      return [...eventos, ...gastarCargaNoFim(ctx, personagemId, item, acao)];
    }
  }

  const eventos = [...gastarAcaoImportante(ctx, personagemId)];
  const uso = novoUso(ctx, personagemId, ficha, item, acao);
  if (acao.alvo === 'area') {
    uso.detalhes.push(
      acao.raioQuadrados ? `Área de ${String(acao.raioQuadrados)} quadrados.` : 'Em área.',
    );
  }
  if (acao.resistencia) {
    const { periciaId, dt, metade } = acao.resistencia;
    uso.detalhes.push(
      `Resistência: ${nomeDaPericia(periciaId)} DT ${String(dt)} (${metade ? 'passou, metade do dano' : 'passou, sem efeito'}).`,
    );
  }
  if (acao.condicao) {
    const { condicaoId, duracao } = acao.condicao;
    uso.detalhes.push(`Condição: ${condicaoId}${duracao ? ` (${duracao})` : ''}.`);
  }
  if (acao.dano && modoDaMesa(ctx) !== 'manual') {
    const rolagem = rolar(acao.dano, ctx.sorteio);
    uso.rolagem = rolagem;
    uso.valor = rolagem.total;
  }
  eventos.push(guardarUso(ctx, uso));
  return [...eventos, ...gastarCargaNoFim(ctx, personagemId, item, acao)];
}

/** Gasta a carga, se a ação pede: a última coisa do tratador. */
function gastarCargaNoFim(
  ctx: Contexto,
  personagemId: string,
  item: ItemDaFicha,
  acao: AcaoDoItem,
): EventoDaMesaSemSeq[] {
  if (!acaoGastaCarga(acao) || !item.cargas) return [];
  trocarItem(ctx, personagemId, item.id, gastarCarga);
  return [fichaMudou(ctx, personagemId)];
}

/** Gasta a carga da arma que pede (Rajada): chamado pelo fluxo de ataque, por último. */
export function gastarCargaDaArma(
  ctx: Contexto,
  personagemId: string,
  itemId: string,
): EventoDaMesaSemSeq[] {
  trocarItem(ctx, personagemId, itemId, gastarCarga);
  return [fichaMudou(ctx, personagemId)];
}

/** Recusa a arma que gasta carga quando o item está sem. */
export function exigirCargaDaArma(ctx: Contexto, personagemId: string, itemId: string) {
  const { item } = lerItem(ctx, personagemId, itemId);
  if (item.cargas && item.cargas.atual <= 0) {
    throw new Recusa(`${item.nome} está sem carga: recarregue antes.`);
  }
}

/** Marca que um item causou dano na cena atual para evitar a cobrança de fim de cena (#241). */
export function registrarDanoDeItemNaCena(
  ctx: Contexto,
  personagemId: string | null,
  itemId: string | undefined,
) {
  if (!personagemId || !itemId) return;
  const chave = `${personagemId}:${itemId}`;
  const atual = ctx.estado.itensQueFeriramNaCena ?? [];
  if (!atual.includes(chave)) ctx.estado.itensQueFeriramNaCena = [...atual, chave];
}

/**
 * Fim de combate ou de cena: verifica itens amaldiçoados com gatilho `fim-da-cena` (ex.: Faca
 * sedenta) que não cumpriram a condição ainda e gera o lembrete com botão rápido de −PD.
 */
export function cobrarMaldicoesDeFimDeCena(ctx: Contexto, limpar = false): EventoDaMesaSemSeq[] {
  const jaResolvidos = new Set(ctx.estado.itensQueFeriramNaCena ?? []);
  const pendentesJaAbertos = new Set(
    (ctx.estado.usosDeItens ?? [])
      .filter((u) => u.maldicao?.gatilho === 'fim-da-cena' && u.maldicao.estado === 'pendente')
      .map((u) => `${u.personagemId}:${u.itemId}`),
  );
  const eventos: EventoDaMesaSemSeq[] = [];
  const marcados = [...jaResolvidos];

  for (const { personagemId } of ctx.grupo()) {
    const alvo = ctx.fichaNoCaso(personagemId);
    if (!alvo) continue;
    const ficha = migrarFicha(alvo.ficha);
    for (const item of ficha.itens) {
      const m = item.maldicao;
      if (m?.gatilho !== 'fim-da-cena' || !beneficioDoItem(item)) continue;
      const chave = `${personagemId}:${item.id}`;
      if (jaResolvidos.has(chave) || pendentesJaAbertos.has(chave)) continue;
      const pdTexto = m.danoPd ? ` −${String(m.danoPd)} PD.` : '';
      const uso: UsoDeItem = {
        id: novoId('uso'),
        em: new Date().toISOString(),
        autorId: ctx.quem.id,
        personagemId,
        personagemNome: ficha.nome,
        itemId: item.id,
        itemNome: item.nome,
        acaoNome: 'Maldição · fim da cena',
        tipo: 'rolar',
        alvoPersonagemId: null,
        alvoNome: null,
        rolagem: null,
        valor: null,
        detalhes: [`Maldição: ${m.descricao}${pdTexto}`],
        gastouCarga: false,
        estado: 'anunciado',
        maldicao: {
          gatilho: 'fim-da-cena',
          descricao: m.descricao,
          ...(m.periciaId && { periciaId: m.periciaId }),
          ...(m.dt !== undefined && { dt: m.dt }),
          ...(m.danoPd !== undefined && { danoPd: m.danoPd }),
          estado: 'pendente',
        },
      };
      eventos.push(guardarUso(ctx, uso));
      marcados.push(chave);
    }
  }
  ctx.estado.itensQueFeriramNaCena = limpar ? [] : marcados;
  return eventos;
}

/** Cobra dano mental (PD) na ficha ou no participante do combate, sem travar caso já esteja em 0 PD. */
function cobrarPdDaMaldicao(
  ctx: Contexto,
  personagemId: string,
  dano: number,
  origem: string,
): EventoDaMesaSemSeq[] {
  const ficha = fichaDe(ctx, personagemId);
  if (dano <= 0 || ficha.pd <= 0) return [];
  const participante = participanteDo(ctx, personagemId);
  if (participante) return aplicarNaVida(ctx, participante.id, 'pd', -dano, origem);
  ctx.mudarFicha?.(personagemId, (f) => {
    const r = ajustarVida(
      {
        tipo: 'jogador',
        pv: f.pv,
        pvMax: f.pvMax,
        pd: f.pd,
        pdMax: f.pdMax,
        incapacitado: f.pv === 0,
        condicoes: f.condicoes,
      },
      'pd',
      -dano,
    );
    return { ...f, pv: r.vida.pv, pd: r.vida.pd, condicoes: r.vida.condicoes };
  });
  return [fichaMudou(ctx, personagemId)];
}

/** Nova cena: os itens do grupo que voltam a cada cena recarregam e maldições de fim de cena fecham. */
export function recarregarItensNaCena(ctx: Contexto): EventoDaMesaSemSeq[] {
  const eventos: EventoDaMesaSemSeq[] = [];
  for (const { personagemId } of ctx.grupo()) {
    const alvo = ctx.fichaNoCaso(personagemId);
    if (!alvo) continue;
    const { recarregados } = recarregarItensDaCena(migrarFicha(alvo.ficha).itens);
    if (recarregados.length === 0) continue;
    ctx.mudarFicha?.(personagemId, (f) => ({ ...f, itens: recarregarItensDaCena(f.itens).itens }));
    eventos.push(fichaMudou(ctx, personagemId));
  }
  return eventos;
}

function exigirUso(ctx: Contexto, usoId: string): UsoDeItem {
  const uso = ctx.estado.usosDeItens?.find((u) => u.id === usoId);
  if (!uso) throw new Recusa('Esse uso de item não pode mais ser mudado.');
  return uso;
}

export const tratadoresDeItens: Tratadores = {
  'item.toggleEquip'(ctx, cmd) {
    const personagemId = resolverPersonagemId(ctx, cmd.personagemId);
    const { item } = lerItem(ctx, personagemId, cmd.itemId);
    const equipado = !itemEquipado(item);
    // Duas mãos e 4 vestidos (Cap. 3); o que só vai na mochila não se equipa. Guardar sempre dá.
    const recusa = recusaParaEquipar(fichaDe(ctx, personagemId).itens, item);
    if (recusa) throw new Recusa(recusa);
    trocarItem(ctx, personagemId, item.id, (i) => ({ ...i, equipado }));
    const eventos: EventoDaMesaSemSeq[] = [
      fichaMudou(ctx, personagemId),
      ...sincronizarLuzDoToken(ctx, personagemId),
    ];
    // No combate, a proteção e as armas do participante seguem a ficha.
    const c = ctx.estado.combate;
    if (participanteDo(ctx, personagemId) && c) {
      const combate = {
        ...c,
        participantes: c.participantes.map((p) =>
          p.personagemId === personagemId ? comVidaDaFicha(ctx, p) : p,
        ),
      };
      ctx.estado.combate = combate;
      eventos.unshift({ type: 'combat.updated', combate });
    }
    return eventos;
  },

  'item.use'(ctx, cmd) {
    const personagemId = resolverPersonagemId(ctx, cmd.personagemId);
    const { ficha, item } = lerItem(ctx, personagemId, cmd.itemId);
    const acao = acoesUsaveis(item)[cmd.acaoIndex];
    if (!acao) throw new Recusa(`${item.nome} não tem essa ação.`);
    // Item amaldiçoado só dá o benefício a quem se ligou a ele (Cap. 6).
    if (!beneficioDoItem(item)) {
      throw new Recusa(`${item.nome} é amaldiçoado: ligue-se a ele na ficha antes de usar.`);
    }
    // "Armas e ferramentas precisam estar empunhadas para serem usadas" (Cap. 3).
    if (!prontoParaUsar(item)) throw new Recusa(`Saque ${item.nome} antes de usar.`);
    if (!temCargaPara(item, acao)) throw new Recusa(`${item.nome} está sem carga.`);

    switch (acao.tipo) {
      case 'atacar':
        throw new Recusa('Ataque com o item pelo botão Atacar do combate.');
      case 'alternar':
        trocarItem(ctx, personagemId, item.id, (i) => alternarLigado(i, cmd.acaoIndex));
        return [fichaMudou(ctx, personagemId), ...sincronizarLuzDoToken(ctx, personagemId)];
      case 'rolar': {
        const rolagem = rolar(acao.expressao, ctx.sorteio);
        const uso = { ...novoUso(ctx, personagemId, ficha, item, acao), rolagem };
        return [guardarUso(ctx, { ...uso, valor: rolagem.total })];
      }
      case 'curar':
        return usarCura(ctx, personagemId, ficha, item, acao, cmd);
      case 'efeito':
        return usarEfeito(ctx, personagemId, ficha, item, acao, cmd);
    }
  },

  'item.recharge'(ctx, cmd) {
    const personagemId = resolverPersonagemId(ctx, cmd.personagemId);
    const { item } = lerItem(ctx, personagemId, cmd.itemId);
    if (!item.cargas) throw new Recusa(`${item.nome} não tem cargas.`);
    if (item.cargas.recarga === 'consumivel' && !mestre(ctx)) {
      throw new Recusa(`${item.nome} acaba quando usado: só o mestre repõe.`);
    }
    if (item.cargas.atual >= item.cargas.maxima) {
      throw new Recusa(`${item.nome} já está com todas as cargas.`);
    }
    // Arma Automática (Cap. 3): depois da rajada, só volta a ter munição quando alguém gasta uma
    // ação importante recarregando. No combate, é a ação importante da vez; fora dele, é livre. A
    // Recarga (besta) é ação menor, que o app não conta.
    const eventos = ehAutomatica(item) ? gastarAcaoImportante(ctx, personagemId) : [];
    trocarItem(ctx, personagemId, item.id, (i) => recarregar(i, cmd.quantidade));
    return [...eventos, fichaMudou(ctx, personagemId)];
  },

  'item.applyUse'(ctx, cmd) {
    if (!mestre(ctx)) throw new Recusa('Só o mestre aplica a cura que está esperando.');
    const uso = exigirUso(ctx, cmd.usoId);
    if (uso.estado !== 'pendente') throw new Recusa('Esse uso não está esperando para aplicar.');
    const aplicado = aplicarCura(ctx, uso);
    return [...aplicado.eventos, guardarUso(ctx, aplicado.uso)];
  },

  'item.undoUse'(ctx, cmd) {
    const uso = exigirUso(ctx, cmd.usoId);
    if (!mestre(ctx) && ctx.personagem(uso.personagemId)?.donoId !== ctx.quem.id) {
      throw new Recusa('Só quem usou o item, ou o mestre, desfaz o uso.');
    }
    if (uso.estado === 'desfeito') throw new Recusa('Esse uso já foi desfeito.');

    const eventos: EventoDaMesaSemSeq[] = [];
    if (uso.estado === 'aplicado' && uso.registroId) {
      if (!ctx.estado.combate?.ativo) {
        throw new Recusa('O combate acabou: ajuste a ficha à mão.');
      }
      eventos.push(...desfazerAjuste(ctx, uso.registroId));
    }
    eventos.push(guardarUso(ctx, { ...uso, estado: 'desfeito' }));
    // Por último, as fichas: a cura fora do combate volta, e a carga também.
    const alvoId = uso.alvoPersonagemId ?? uso.personagemId;
    const { antes } = uso;
    if (uso.estado === 'aplicado' && antes) {
      ctx.mudarFicha?.(alvoId, (f) => ({ ...f, ...antes }));
      eventos.push(fichaMudou(ctx, alvoId));
    }
    const ficha = ctx.fichaNoCaso(uso.personagemId);
    const aindaTem = ficha && migrarFicha(ficha.ficha).itens.some((i) => i.id === uso.itemId);
    if (uso.gastouCarga && aindaTem) {
      trocarItem(ctx, uso.personagemId, uso.itemId, devolverCarga);
      eventos.push(fichaMudou(ctx, uso.personagemId));
    }
    return eventos;
  },

  'item.resolveCurse'(ctx, cmd) {
    const uso = exigirUso(ctx, cmd.usoId);
    const maldicao = uso.maldicao;
    if (!maldicao || maldicao.estado !== 'pendente') {
      throw new Recusa('Essa maldição já foi resolvida.');
    }
    const dono = ctx.personagem(uso.personagemId)?.donoId === ctx.quem.id;
    if (!mestre(ctx) && !dono) {
      throw new Recusa('Só quem joga com este personagem, ou o mestre, resolve a maldição.');
    }
    if (cmd.acao === 'dispensar') {
      if (!mestre(ctx)) throw new Recusa('Só o mestre dispensa a maldição.');
      const atualizado: UsoDeItem = {
        ...uso,
        detalhes: [...uso.detalhes, 'Maldição dispensada pelo mestre.'],
        maldicao: { ...maldicao, estado: 'dispensada' },
      };
      return [guardarUso(ctx, atualizado)];
    }

    const dano = maldicao.danoPd ?? 1;
    if (cmd.acao === 'aplicar') {
      const eventosPd = cobrarPdDaMaldicao(
        ctx,
        uso.personagemId,
        dano,
        `Maldição · ${uso.itemNome}`,
      );
      const atualizado: UsoDeItem = {
        ...uso,
        detalhes: [...uso.detalhes, `Maldição cobrada: −${String(dano)} PD.`],
        maldicao: { ...maldicao, estado: 'aplicada' },
      };
      return [...eventosPd, guardarUso(ctx, atualizado)];
    }

    if (!maldicao.periciaId || maldicao.dt === undefined) {
      throw new Recusa('Esta maldição não pede teste de resistência.');
    }
    const ficha = fichaDe(ctx, uso.personagemId);
    const teste = testarPericia(
      ficha,
      { periciaId: maldicao.periciaId, dt: maldicao.dt },
      ctx.sorteio,
    );
    const registro = ctx.gravarTeste({
      personagemId: uso.personagemId,
      autorId: ctx.quem.id,
      origem: 'virtual',
      periciaId: maldicao.periciaId,
      teste,
    });
    const eventos: EventoDaMesaSemSeq[] = [
      { type: 'test.resolved', registro },
      fichaMudou(ctx, uso.personagemId),
    ];
    const passou = teste.resultado.veredito === 'sucesso' || teste.resultado.veredito === 'critico';
    if (passou) {
      const atualizado: UsoDeItem = {
        ...uso,
        detalhes: [
          ...uso.detalhes,
          `Resistiu à maldição (${nomeDaPericia(maldicao.periciaId)} = ${String(teste.resultado.total)}).`,
        ],
        maldicao: { ...maldicao, estado: 'resistiu', totalTeste: teste.resultado.total },
      };
      return [...eventos, guardarUso(ctx, atualizado)];
    }
    const eventosPd = cobrarPdDaMaldicao(ctx, uso.personagemId, dano, `Maldição · ${uso.itemNome}`);
    const atualizado: UsoDeItem = {
      ...uso,
      detalhes: [
        ...uso.detalhes,
        `Falhou na maldição (${nomeDaPericia(maldicao.periciaId)} = ${String(teste.resultado.total)}): −${String(dano)} PD.`,
      ],
      maldicao: { ...maldicao, estado: 'aplicada', totalTeste: teste.resultado.total },
    };
    return [...eventos, ...eventosPd, guardarUso(ctx, atualizado)];
  },

  'item.share'(ctx, cmd) {
    const personagemId = resolverPersonagemId(ctx, cmd.personagemId);
    const { ficha, item } = lerItem(ctx, personagemId, cmd.itemId);
    return [
      {
        type: 'item.shared',
        autorId: ctx.quem.id,
        em: new Date().toISOString(),
        personagemId,
        personagemNome: ficha.nome,
        item,
      },
    ];
  },

  'item.transfer'(ctx, cmd) {
    const origemId = resolverPersonagemId(ctx, cmd.personagemId);
    const destinoId = cmd.destinoPersonagemId;
    if (destinoId === origemId) {
      throw new Recusa('Escolha outro personagem para passar o item.');
    }
    if (!ctx.personagem(destinoId)) {
      throw new Recusa('Esse personagem não está neste caso.');
    }
    lerItem(ctx, origemId, cmd.itemId);
    fichaDe(ctx, destinoId);

    const combateAtivo = ctx.estado.combate?.ativo ? ctx.estado.combate : null;
    if (combateAtivo && !mestre(ctx) && ctx.estado.mapa && ctx.estado.mapa.grade.celula > 0) {
      const tokenOrigem = ctx.estado.tokens.find((t) => t.personagemId === origemId);
      const tokenDestino = ctx.estado.tokens.find((t) => t.personagemId === destinoId);
      if (!tokenDestino && tokenOrigem) {
        throw new Recusa(
          'Em combate, o aliado precisa estar na cena ao seu lado (ou peça ao mestre).',
        );
      }
      if (tokenOrigem && tokenDestino) {
        const distancia =
          Math.hypot(tokenDestino.x - tokenOrigem.x, tokenDestino.y - tokenOrigem.y) /
          ctx.estado.mapa.grade.celula;
        if (!alcanceDoAtaque(DESARMADO, distancia).dentro) {
          throw new Recusa(
            'Em combate, aproxime-se do aliado para passar o item (ou peça ao mestre).',
          );
        }
      }
    }

    if (!ctx.transferirItem) {
      throw new Recusa('Não foi possível transferir o item agora.');
    }
    const resultado = ctx.transferirItem(origemId, destinoId, cmd.itemId);
    if (!resultado.ok) {
      throw new Recusa(resultado.motivo);
    }

    const ocupados = espacosOcupados(resultado.destino.itens);
    const maximo = espacosDeItens(resultado.destino.atributos);
    const sobrecargaDestino = textoDaCarga(estadoDaCarga(resultado.destino)) ?? undefined;

    const eventos: EventoDaMesaSemSeq[] = [
      fichaMudou(ctx, origemId),
      fichaMudou(ctx, destinoId),
      ...sincronizarLuzDoToken(ctx, origemId),
      ...sincronizarLuzDoToken(ctx, destinoId),
    ];

    if (combateAtivo) {
      const combate = {
        ...combateAtivo,
        participantes: combateAtivo.participantes.map((p) =>
          p.personagemId === origemId || p.personagemId === destinoId ? comVidaDaFicha(ctx, p) : p,
        ),
      };
      ctx.estado.combate = combate;
      eventos.push({ type: 'combat.updated', combate });
    }

    eventos.push({
      type: 'item.transferred',
      autorId: ctx.quem.id,
      em: new Date().toISOString(),
      origemPersonagemId: origemId,
      origemNome: resultado.origem.nome,
      destinoPersonagemId: destinoId,
      destinoNome: resultado.destino.nome,
      itemId: resultado.item.id,
      itemNome: resultado.item.nome,
      ...(sobrecargaDestino && { sobrecargaDestino }),
      espacosDestino: { ocupados, maximo },
    });

    return eventos;
  },

  'item.drop'(ctx, cmd) {
    const mapa = exigirMapa(ctx);
    const personagemId = resolverPersonagemId(ctx, cmd.personagemId);
    lerItem(ctx, personagemId, cmd.itemId);
    const atuais = ctx.estado.itensNoChao ?? [];
    if (atuais.length >= MAX_ITENS_NO_CHAO) {
      throw new Recusa(`O mapa já tem ${String(MAX_ITENS_NO_CHAO)} itens largados no chão.`);
    }
    if (!ctx.largarItem) throw new Recusa('Não foi possível largar o item agora.');

    let x: number;
    let y: number;
    if (cmd.x !== undefined && cmd.y !== undefined) {
      x = Math.min(mapa.largura, Math.max(0, cmd.x));
      y = Math.min(mapa.altura, Math.max(0, cmd.y));
    } else {
      const token = ctx.estado.tokens.find((t) => t.personagemId === personagemId);
      if (token) {
        const desloc =
          mapa.grade.celula > 0 ? Math.min(36, Math.round(mapa.grade.celula * 0.4)) : 28;
        x = Math.min(mapa.largura, Math.max(0, token.x + desloc));
        y = Math.min(mapa.altura, Math.max(0, token.y + Math.round(desloc * 0.75)));
      } else {
        x = Math.round(mapa.largura / 2);
        y = Math.round(mapa.altura / 2);
      }
    }

    const res = ctx.largarItem(personagemId, cmd.itemId);
    if (!res.ok) throw new Recusa(res.motivo);

    const itemNoChao: ItemNoChao = {
      id: novoId('drp'),
      x,
      y,
      item: res.item,
      largadoPorNome: res.ficha.nome,
      em: new Date().toISOString(),
    };
    ctx.estado.itensNoChao = [...atuais, itemNoChao];

    const eventos: EventoDaMesaSemSeq[] = [
      fichaMudou(ctx, personagemId),
      ...sincronizarLuzDoToken(ctx, personagemId),
    ];
    if (ctx.estado.combate?.ativo) {
      const combate = {
        ...ctx.estado.combate,
        participantes: ctx.estado.combate.participantes.map((p) =>
          p.personagemId === personagemId ? comVidaDaFicha(ctx, p) : p,
        ),
      };
      ctx.estado.combate = combate;
      eventos.push({ type: 'combat.updated', combate });
    }
    eventos.push(
      { type: 'item.groundChanged', itemChaoId: itemNoChao.id, itemNoChao },
      {
        type: 'item.dropped',
        autorId: ctx.quem.id,
        em: itemNoChao.em,
        personagemId,
        personagemNome: res.ficha.nome,
        itemChaoId: itemNoChao.id,
        itemNome: itemNoChao.item.nome,
      },
    );
    return eventos;
  },

  'item.pickup'(ctx, cmd) {
    exigirMapa(ctx);
    const personagemId = resolverPersonagemId(ctx, cmd.personagemId);
    const atuais = ctx.estado.itensNoChao ?? [];
    const itemNoChao = atuais.find((i) => i.id === cmd.itemChaoId);
    if (!itemNoChao) throw new Recusa('Esse item não está mais no chão.');
    if (!mestre(ctx) && sobBreu(ctx.estado.breu, itemNoChao)) {
      throw new Recusa('Você não enxerga esse item no breu.');
    }
    if (!ctx.pegarItem) throw new Recusa('Não foi possível pegar o item agora.');

    const res = ctx.pegarItem(personagemId, itemNoChao.item);
    if (!res.ok) throw new Recusa(res.motivo);

    ctx.estado.itensNoChao = atuais.filter((i) => i.id !== itemNoChao.id);
    const ocupados = espacosOcupados(res.ficha.itens);
    const maximo = espacosDeItens(res.ficha.atributos);
    const sobrecarga = textoDaCarga(estadoDaCarga(res.ficha)) ?? undefined;

    const eventos: EventoDaMesaSemSeq[] = [
      fichaMudou(ctx, personagemId),
      ...sincronizarLuzDoToken(ctx, personagemId),
    ];
    if (ctx.estado.combate?.ativo) {
      const combate = {
        ...ctx.estado.combate,
        participantes: ctx.estado.combate.participantes.map((p) =>
          p.personagemId === personagemId ? comVidaDaFicha(ctx, p) : p,
        ),
      };
      ctx.estado.combate = combate;
      eventos.push({ type: 'combat.updated', combate });
    }
    eventos.push(
      { type: 'item.groundChanged', itemChaoId: itemNoChao.id, itemNoChao: null },
      {
        type: 'item.pickedUp',
        autorId: ctx.quem.id,
        em: new Date().toISOString(),
        personagemId,
        personagemNome: res.ficha.nome,
        itemChaoId: itemNoChao.id,
        itemId: res.item.id,
        itemNome: res.item.nome,
        ...(sobrecarga && { sobrecarga }),
        espacos: { ocupados, maximo },
      },
    );
    return eventos;
  },
};
