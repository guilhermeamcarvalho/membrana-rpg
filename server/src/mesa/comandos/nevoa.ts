// Névoa da Membrana. Duas formas, as duas só visuais (não escondem token nem prop e não barram
// movimento; isso é o breu), e todos veem igual:
//   - a da cena inteira: o mestre diz o quanto ela está densa, de 0 a 100. Vale sem mapa, como clima;
//   - por área: o mestre desenha onde ela está (retângulo ou polígono, como o breu), cada uma com a
//     própria densidade. É do mapa: gravada nele e trocada junto com ele.
import { podeConduzirMesa, type EventoDaMesaSemSeq } from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { exigirMapa, Recusa, type Contexto, type Tratadores } from './contexto.ts';

function exigirMestre(ctx: Contexto) {
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) throw new Recusa('Só o mestre mexe na névoa.');
}

/** As áreas são do mapa: sem mapa na mesa, não há onde desenhar. */
function exigirMestreComMapa(ctx: Contexto) {
  exigirMestre(ctx);
  exigirMapa(ctx);
}

const areasMudaram = (ctx: Contexto): EventoDaMesaSemSeq[] => [
  { type: 'mist.areasChanged', areas: ctx.estado.nevoaAreas },
];

function exigirArea(ctx: Contexto, areaId: string) {
  const area = ctx.estado.nevoaAreas.find((a) => a.id === areaId);
  if (!area) throw new Recusa('Essa área da névoa não existe mais.');
  return area;
}

export const tratadoresDaNevoa: Tratadores = {
  'mist.set'(ctx, { nivel }) {
    exigirMestre(ctx);
    ctx.estado.nevoa = nivel;
    return [{ type: 'mist.changed', nivel }];
  },

  'mist.addArea'(ctx, { forma, nivel }) {
    exigirMestreComMapa(ctx);
    ctx.estado.nevoaAreas.push({ id: novoId('nva'), forma, nivel });
    return areasMudaram(ctx);
  },

  'mist.updateArea'(ctx, { areaId, nivel }) {
    exigirMestreComMapa(ctx);
    exigirArea(ctx, areaId).nivel = nivel;
    return areasMudaram(ctx);
  },

  'mist.removeArea'(ctx, { areaId }) {
    exigirMestreComMapa(ctx);
    if (areaId === undefined) {
      ctx.estado.nevoaAreas = [];
    } else {
      exigirArea(ctx, areaId);
      ctx.estado.nevoaAreas = ctx.estado.nevoaAreas.filter((a) => a.id !== areaId);
    }
    return areasMudaram(ctx);
  },
};
