// Os caminhos até cada segredo (Cap. 7, "A regra das três pistas"): o que mostrar no card dos
// segredos e as opções da janela "Ligar caminho". Quem diz se um caminho foi achado é o servidor
// (GET /escudo/caminhos); aqui só se junta o que ele devolveu com o que o mestre acabou de mudar.
import {
  CAMINHOS_POR_SEGREDO,
  mesmoCaminho,
  PERICIAS_OP2,
  type BlocoDoEscudo,
  type CaminhoDoSegredo,
  type CaminhoResolvido,
  type PistaDoCaso,
} from '@membrana/shared';
import { normalizar } from '../../mesa/paleta.ts';
import type { CenaNaBusca } from './busca.ts';

export const rotuloPericia = (id: string) => PERICIAS_OP2.find((p) => p.id === id)?.nome ?? id;

/**
 * Cada caminho do segredo com o estado que o servidor resolveu. O que acabou de ser ligado (o
 * servidor ainda não respondeu) aparece pendente, com o rótulo.
 */
export function caminhosParaMostrar(
  caminhos: readonly CaminhoDoSegredo[],
  resolvidos: readonly CaminhoResolvido[] = [],
): CaminhoResolvido[] {
  return caminhos.map(
    (caminho) =>
      resolvidos.find((r) => mesmoCaminho(r.caminho, caminho)) ?? {
        caminho,
        estado: 'pendente',
        origem: '',
        texto: caminho.rotulo,
      },
  );
}

/** Quantos caminhos valem (o que sumiu não conta), quantos já foram achados e quantos faltam. */
export function resumoDosCaminhos(lista: readonly CaminhoResolvido[]) {
  const validos = lista.filter((c) => c.estado !== 'sumiu').length;
  return {
    validos,
    achados: lista.filter((c) => c.estado === 'achado').length,
    faltam: Math.max(0, CAMINHOS_POR_SEGREDO - validos),
  };
}

export interface OpcaoDeCaminho {
  caminho: CaminhoDoSegredo;
  titulo: string;
  /** Perícia e DT, para uma informação. */
  detalhe: string;
}

export interface GrupoDeCaminhos {
  titulo: string;
  opcoes: OpcaoDeCaminho[];
}

const rotulo = (...partes: string[]) => partes.filter(Boolean).join(' · ').slice(0, 300);
const detalheDaInformacao = (i: { periciaId: string; nivel: number }) =>
  `${rotuloPericia(i.periciaId)} · DT ${String(i.nivel)}`;

/**
 * As opções da janela "Ligar caminho": cada ponto de cada cena (com as informações dele), as pistas
 * de cada cena, cada NPC investigável e as pistas do caso. O ponto preso a um token é do NPC: as
 * informações dele entram pelo NPC, que vale em qualquer token.
 */
export function gruposDeCaminhos({
  cenas,
  npcs,
  pistasDoCaso,
}: {
  cenas: readonly CenaNaBusca[];
  npcs: readonly BlocoDoEscudo[];
  pistasDoCaso: readonly PistaDoCaso[];
}): GrupoDeCaminhos[] {
  const grupos: GrupoDeCaminhos[] = [];
  for (const cena of cenas) {
    for (const poi of cena.pois) {
      if (poi.tokenId) continue;
      const informacoes = poi.informacoes ?? [];
      if (informacoes.length === 0) continue;
      grupos.push({
        titulo: `${cena.nome} · ${poi.nome}`,
        opcoes: informacoes.map((info) => ({
          caminho: {
            tipo: 'poi',
            mapaId: cena.mapaId,
            poiId: poi.id,
            infoId: info.id,
            rotulo: rotulo(cena.nome, poi.nome, info.texto),
          },
          titulo: info.texto,
          detalhe: detalheDaInformacao(info),
        })),
      });
    }
    if (cena.pistas.length > 0) {
      grupos.push({
        titulo: `${cena.nome} · Pistas`,
        opcoes: cena.pistas.map((p) => ({
          caminho: { tipo: 'pista', pistaId: p.id, rotulo: rotulo(p.titulo) },
          titulo: p.titulo,
          detalhe: '',
        })),
      });
    }
  }
  for (const npc of npcs) {
    const informacoes = npc.investigacao?.informacoes ?? [];
    if (informacoes.length === 0) continue;
    grupos.push({
      titulo: `NPC · ${npc.titulo}`,
      opcoes: informacoes.map((info) => ({
        caminho: {
          tipo: 'npc',
          npcId: npc.id,
          infoId: info.id,
          rotulo: rotulo(npc.titulo, info.texto),
        },
        titulo: info.texto,
        detalhe: detalheDaInformacao(info),
      })),
    });
  }
  if (pistasDoCaso.length > 0) {
    grupos.push({
      titulo: 'Pistas do caso',
      opcoes: pistasDoCaso.map((p) => ({
        caminho: { tipo: 'pista', pistaId: p.id, rotulo: rotulo(p.titulo) },
        titulo: p.titulo,
        detalhe: '',
      })),
    });
  }
  return grupos;
}

/** Os grupos com as opções que batem com a busca (sem acento e sem caixa); vazia, todos. */
export function filtrarGrupos(grupos: GrupoDeCaminhos[], busca: string): GrupoDeCaminhos[] {
  const termo = normalizar(busca);
  if (!termo) return grupos;
  return grupos
    .map((g) => ({
      ...g,
      opcoes: g.opcoes.filter((o) =>
        normalizar(`${g.titulo} ${o.titulo} ${o.detalhe}`).includes(termo),
      ),
    }))
    .filter((g) => g.opcoes.length > 0);
}
