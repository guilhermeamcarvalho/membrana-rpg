// Os caminhos até cada segredo do Escudo (Cap. 7, "A regra das três pistas") e as pistas dos passos
// dos relógios, como estão agora no caso: achados, pendentes ou que sumiram. Só calcula: quem chama
// junta as cenas (abertas da mesa, fechadas do banco) e a posse das pistas.
import type {
  CaminhoDoSegredo,
  CaminhoResolvido,
  CaminhosDosSegredos,
  InformacaoDoPoi,
  NotasDoEscudo,
  PistaDoCaso,
  PistaDoPasso,
  PistasDosPassos,
  PistaNaMesa,
  PoiNaMesa,
  TokenNaMesa,
} from '@membrana/shared';

export interface CenaParaCaminhos {
  mapaId: string;
  nome: string;
  pois: readonly PoiNaMesa[];
  pistas: readonly PistaNaMesa[];
  tokens: readonly Pick<TokenNaMesa, 'id' | 'nome' | 'personagemId'>[];
  /** Aberta na mesa (a de cima ou a de um grupo dividido): dá para mostrar e entregar o que há nela. */
  aberta: boolean;
}

/**
 * Onde a pista está agora (numa cena ou guardada no caso) e se alguém já tem. Apagada, mas com
 * alguém: segue achada, com o rótulo guardado.
 */
function resolverPista(
  pistaId: string,
  rotulo: string,
  cenas: readonly CenaParaCaminhos[],
  pistasDoCaso: readonly PistaDoCaso[],
  comPosse: ReadonlySet<string>,
): PistaDoPasso {
  const estado = comPosse.has(pistaId) ? 'achado' : 'pendente';
  for (const cena of cenas) {
    const noMapa = cena.pistas.find((p) => p.id === pistaId);
    if (noMapa) {
      return {
        estado,
        origem: `${cena.nome} · Pista`,
        texto: noMapa.titulo,
        mapaId: cena.mapaId,
        cena: cena.nome,
        aberta: cena.aberta,
      };
    }
  }
  const guardada = pistasDoCaso.find((p) => p.id === pistaId);
  if (guardada) {
    return { estado, origem: 'Pista do caso', texto: guardada.titulo, mapaId: null, aberta: true };
  }
  return estado === 'achado'
    ? { estado, origem: 'Pista entregue', texto: rotulo, mapaId: null, aberta: false }
    : { estado: 'sumiu', origem: '', texto: rotulo, mapaId: null, aberta: false };
}

/** Como a mesa junta um token ao NPC do Escudo: sem diferença de maiúsculas e espaços. */
const nomeDeNpc = (nome: string) => nome.trim().toLowerCase();

const sumiu = (caminho: CaminhoDoSegredo): CaminhoResolvido => ({
  caminho,
  estado: 'sumiu',
  origem: '',
  texto: caminho.rotulo,
});

const daInformacao = (
  caminho: CaminhoDoSegredo,
  info: InformacaoDoPoi,
  origem: string,
  achado: boolean,
): CaminhoResolvido => ({
  caminho,
  estado: achado ? 'achado' : 'pendente',
  origem,
  texto: info.texto,
  periciaId: info.periciaId,
  nivel: info.nivel,
});

export function resolverCaminhos(
  notas: NotasDoEscudo,
  cenas: readonly CenaParaCaminhos[],
  pistasDoCaso: readonly PistaDoCaso[],
  comAlguem: readonly { pistaId: string }[],
): CaminhosDosSegredos {
  const comPosse = new Set(comAlguem.map((p) => p.pistaId));

  function resolver(caminho: CaminhoDoSegredo): CaminhoResolvido {
    if (caminho.tipo === 'poi') {
      // A cena guardada primeiro; se o ponto não está mais nela, em qualquer cena do caso.
      const ordem = [...cenas].sort(
        (a, b) => Number(b.mapaId === caminho.mapaId) - Number(a.mapaId === caminho.mapaId),
      );
      for (const cena of ordem) {
        const ponto = cena.pois.find((p) => p.id === caminho.poiId);
        if (!ponto) continue;
        const info = ponto.informacoes.find((i) => i.id === caminho.infoId);
        if (!info) return sumiu(caminho);
        return daInformacao(
          caminho,
          info,
          `${cena.nome} · ${ponto.nome}`,
          info.descoberta === true,
        );
      }
      return sumiu(caminho);
    }

    if (caminho.tipo === 'npc') {
      const npc = notas.ameacas.find((a) => a.id === caminho.npcId);
      const info = npc?.investigacao?.informacoes.find((i) => i.id === caminho.infoId);
      if (!npc || !info) return sumiu(caminho);
      const nome = nomeDeNpc(npc.titulo);
      // Cada token do NPC tem o seu ponto, com a cópia da investigação (os mesmos ids).
      const achado = cenas.some((cena) =>
        cena.pois.some((ponto) => {
          if (ponto.tokenId === null || ponto.tokenId === undefined) return false;
          const token = cena.tokens.find((t) => t.id === ponto.tokenId);
          if (token?.personagemId) return false;
          if (nomeDeNpc(token?.nome ?? ponto.nome) !== nome) return false;
          return ponto.informacoes.some((i) => i.id === caminho.infoId && i.descoberta === true);
        }),
      );
      return daInformacao(caminho, info, npc.titulo, achado);
    }

    const { estado, origem, texto } = resolverPista(
      caminho.pistaId,
      caminho.rotulo,
      cenas,
      pistasDoCaso,
      comPosse,
    );
    return { caminho, estado, origem, texto };
  }

  const resultado: CaminhosDosSegredos = {};
  for (const segredo of notas.segredos) {
    if (segredo.caminhos && segredo.caminhos.length > 0) {
      resultado[segredo.id] = segredo.caminhos.map(resolver);
    }
  }
  return resultado;
}

/** As pistas que os passos dos relógios deixam, pelo id da pista. Sem nenhuma, um objeto vazio. */
export function resolverPistasDosPassos(
  notas: NotasDoEscudo,
  cenas: readonly CenaParaCaminhos[],
  pistasDoCaso: readonly PistaDoCaso[],
  comAlguem: readonly { pistaId: string }[],
): PistasDosPassos {
  const comPosse = new Set(comAlguem.map((p) => p.pistaId));
  const resultado: PistasDosPassos = {};
  for (const relogio of notas.relogios) {
    for (const passo of relogio.passos ?? []) {
      if (!passo.pista || passo.pista.pistaId in resultado) continue;
      const { pistaId, rotulo } = passo.pista;
      resultado[pistaId] = resolverPista(pistaId, rotulo, cenas, pistasDoCaso, comPosse);
    }
  }
  return resultado;
}
