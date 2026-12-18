// Portas internas no mesmo mapa integradas ao Breu (#231): o mestre coloca a porta e vincula
// uma sala e/ou áreas de Breu. Abrir a porta (mestre ou jogador quando destrancada e liberada)
// alterna fechada/aberta e revela automaticamente o Breu vinculado para todos.
import {
  criarEstadoDaTranca,
  podeConduzirMesa,
  sobBreu,
  type ConfigDaTranca,
  type EventoDaMesaSemSeq,
  type FormaDoBreu,
  type PortaNaMesa,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { exigirMapa, Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { arrombar, destrancar, mexerNaTranca, type DonoDaTranca } from './tranca.ts';

const NAO_EXISTE = 'Essa porta não existe nesta cena.';

function exigirMestre(ctx: Contexto) {
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
    throw new Recusa('Só o mestre mexe nas portas.');
  }
}

function dentroDoMapa(ponto: { x: number; y: number }, mapa: { largura: number; altura: number }) {
  return {
    x: Math.min(mapa.largura, Math.max(0, ponto.x)),
    y: Math.min(mapa.altura, Math.max(0, ponto.y)),
  };
}

function listaPortas(ctx: Contexto): PortaNaMesa[] {
  ctx.estado.portas ??= [];
  return ctx.estado.portas;
}

function acharPorta(ctx: Contexto, portaId: string): PortaNaMesa {
  const porta = listaPortas(ctx).find((p) => p.id === portaId);
  if (!porta) throw new Recusa(NAO_EXISTE);
  return porta;
}

function exigirSala(ctx: Contexto, salaId: string) {
  const sala = ctx.estado.salas.find((s) => s.id === salaId);
  if (!sala) throw new Recusa('Essa sala não existe mais nesta cena.');
  return sala;
}

function exigirVisivel(ctx: Contexto, porta: PortaNaMesa) {
  if (porta.oculto || sobBreu(ctx.estado.breu, porta)) throw new Recusa(NAO_EXISTE);
}

function exigirDestrancada(ctx: Contexto, porta: PortaNaMesa) {
  if (!porta.tranca || porta.estadoTranca?.aberta) return;
  throw new Recusa(
    podeConduzirMesa(ctx.quem, ctx.campanha)
      ? 'A porta está trancada: abra com a chave antes de mexer nela.'
      : 'A porta está trancada: destranque ou arrombe antes de abrir.',
  );
}

function trancaDaPorta(ctx: Contexto, portaId: string): DonoDaTranca {
  exigirMapa(ctx);
  const porta = acharPorta(ctx, portaId);
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) exigirVisivel(ctx, porta);
  const config = porta.tranca;
  if (!config) throw new Recusa('Esta porta não tem tranca.');
  return {
    config,
    atual: porta.estadoTranca ?? criarEstadoDaTranca(config, ctx.sorteio),
    guardar: (estado) => {
      porta.estadoTranca = estado;
    },
    mudou: () => ({ type: 'door.changed', portaId: porta.id, porta }),
    registro: (estado, motivo) => ({
      type: 'door.lockChanged',
      portaId: porta.id,
      rotulo: porta.rotulo,
      estado,
      motivo,
      autorId: ctx.quem.id,
      em: new Date().toISOString(),
    }),
  };
}

function trocarTranca(ctx: Contexto, porta: PortaNaMesa, tranca: ConfigDaTranca | null) {
  if (!tranca) {
    porta.tranca = null;
    porta.estadoTranca = null;
    return;
  }
  if (porta.tranca && JSON.stringify(porta.tranca) === JSON.stringify(tranca)) return;
  porta.tranca = tranca;
  porta.estadoTranca = criarEstadoDaTranca(tranca, ctx.sorteio);
}

/**
 * Reúne as formas vinculadas (sala e/ou áreas de cobertura do Breu) e adiciona `revelar` para cada
 * forma que ainda não foi revelada após a última cobertura.
 */
function revelarBreuDaPorta(ctx: Contexto, porta: PortaNaMesa): boolean {
  if (!ctx.estado.breu.some((a) => a.modo === 'cobrir')) return false;
  const formas: FormaDoBreu[] = [];
  if (porta.salaId) {
    const sala = ctx.estado.salas.find((s) => s.id === porta.salaId);
    if (sala && sala.area.length >= 3) {
      formas.push({ tipo: 'poligono', pontos: sala.area });
    }
  }
  for (const breuId of porta.breuIds) {
    const area = ctx.estado.breu.find((a) => a.id === breuId && a.modo === 'cobrir');
    if (area) formas.push(area.forma);
  }
  if (formas.length === 0) return false;

  let ultimoCobrir = -1;
  for (let i = ctx.estado.breu.length - 1; i >= 0; i--) {
    if (ctx.estado.breu[i]?.modo === 'cobrir') {
      ultimoCobrir = i;
      break;
    }
  }
  const reveladasDesdeCobrir = new Set(
    ctx.estado.breu
      .slice(ultimoCobrir + 1)
      .filter((a) => a.modo === 'revelar')
      .map((a) => JSON.stringify(a.forma)),
  );

  let revelou = false;
  for (const forma of formas) {
    const chave = JSON.stringify(forma);
    if (reveladasDesdeCobrir.has(chave)) continue;
    reveladasDesdeCobrir.add(chave);
    ctx.estado.breu.push({ id: novoId('nev'), modo: 'revelar', forma });
    revelou = true;
  }
  return revelou;
}

export const tratadoresDePortas: Tratadores = {
  'door.create'(ctx, { rotulo, x, y, acesso, oculto, aberta, salaId, breuIds, tranca }) {
    exigirMestre(ctx);
    const mapa = exigirMapa(ctx);
    if (salaId) exigirSala(ctx, salaId);
    const ponto = dentroDoMapa({ x, y }, mapa);
    const porta: PortaNaMesa = {
      id: novoId('dor'),
      rotulo,
      ...ponto,
      aberta: aberta ?? false,
      oculto: oculto ?? false,
      acesso: acesso ?? 'livre',
      salaId: salaId ?? null,
      breuIds: breuIds ? [...new Set(breuIds)] : [],
      tranca: null,
      estadoTranca: null,
    };
    if (tranca) trocarTranca(ctx, porta, tranca);
    listaPortas(ctx).push(porta);
    const eventos: EventoDaMesaSemSeq[] = [{ type: 'door.changed', portaId: porta.id, porta }];
    if (porta.aberta && revelarBreuDaPorta(ctx, porta)) {
      eventos.push({ type: 'darkness.changed', breu: ctx.estado.breu });
    }
    return eventos;
  },

  'door.update'(ctx, { portaId, rotulo, x, y, acesso, oculto, salaId, breuIds, tranca }) {
    exigirMestre(ctx);
    const mapa = exigirMapa(ctx);
    const porta = acharPorta(ctx, portaId);
    if (rotulo !== undefined) porta.rotulo = rotulo;
    if (x !== undefined || y !== undefined) {
      Object.assign(porta, dentroDoMapa({ x: x ?? porta.x, y: y ?? porta.y }, mapa));
    }
    if (acesso !== undefined) porta.acesso = acesso;
    if (oculto !== undefined) porta.oculto = oculto;
    if (salaId !== undefined) {
      if (salaId) exigirSala(ctx, salaId);
      porta.salaId = salaId;
    }
    if (breuIds !== undefined) porta.breuIds = [...new Set(breuIds)];
    if (tranca !== undefined) trocarTranca(ctx, porta, tranca);
    return [{ type: 'door.changed', portaId: porta.id, porta }];
  },

  'door.delete'(ctx, { portaId }) {
    exigirMestre(ctx);
    exigirMapa(ctx);
    acharPorta(ctx, portaId);
    ctx.estado.portas = listaPortas(ctx).filter((p) => p.id !== portaId);
    return [{ type: 'door.changed', portaId, porta: null }];
  },

  'door.toggle'(ctx, { portaId, aberta }) {
    exigirMapa(ctx);
    const porta = acharPorta(ctx, portaId);
    const mestre = podeConduzirMesa(ctx.quem, ctx.campanha);
    if (!mestre) {
      exigirVisivel(ctx, porta);
      if (porta.acesso === 'mestre') throw new Recusa('Só o mestre abre esta porta.');
    }
    exigirDestrancada(ctx, porta);
    const proximoEstado = aberta ?? !porta.aberta;
    if (porta.aberta === proximoEstado) return [];
    porta.aberta = proximoEstado;
    const eventos: EventoDaMesaSemSeq[] = [{ type: 'door.changed', portaId: porta.id, porta }];
    if (porta.aberta && revelarBreuDaPorta(ctx, porta)) {
      eventos.push({ type: 'darkness.changed', breu: ctx.estado.breu });
    }
    return eventos;
  },

  'door.lock'(ctx, { portaId, acao }) {
    exigirMestre(ctx);
    return mexerNaTranca(trancaDaPorta(ctx, portaId), acao, ctx.sorteio);
  },

  'door.unlock'(ctx, { portaId, personagemId, palpite }) {
    return destrancar(ctx, trancaDaPorta(ctx, portaId), palpite, personagemId);
  },

  'door.force'(ctx, { portaId, personagemId }) {
    return arrombar(ctx, trancaDaPorta(ctx, portaId), personagemId);
  },
};
