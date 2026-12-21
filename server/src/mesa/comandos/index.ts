// Todos os tratadores, por tipo de comando. Comando do contrato sem tratador é recusado com aviso.
import type { ComandoValidado, EventoDaMesaSemSeq, TipoDeComando } from '@membrana/shared';
import { tratadoresDeArea } from './area.ts';
import { tratadoresDeAtaque } from './ataque.ts';
import { tratadoresDaCena } from './cena.ts';
import { tratadoresDoChat } from './chat.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { tratadoresDeDados } from './dados.ts';
import { tratadoresDeIniciativa } from './iniciativa.ts';
import { tratadoresDeInvestigacao } from './investigar.ts';
import { tratadoresDeItens } from './itens.ts';
import { tratadoresDoMapa } from './mapa.ts';
import { tratadoresDoBreu } from './breu.ts';
import { tratadoresDaNevoa } from './nevoa.ts';
import { tratadoresDosMoldes } from './moldes.ts';
import { tratadoresDePistas } from './pistas.ts';
import { tratadoresDeProps } from './props.ts';
import { tratadoresDeRituais } from './rituais.ts';
import { tratadoresDePoderes } from './poderes.ts';
import { tratadoresDeRituaisAtivos } from './rituais-ativos.ts';
import { tratadoresDeCombate } from './combate.ts';
import { tratadoresDeCondicoes } from './condicoes.ts';
import { tratadoresDeGrupo } from './grupo.ts';
import { tratadoresDoGrupoDividido } from './grupo-dividido.ts';
import { tratadoresDePassagens } from './passagens.ts';
import { tratadoresDePortas } from './portas.ts';
import { tratadoresDeSalas } from './salas.ts';
import { tratadoresDaSessao } from './sessao.ts';
import { tratadoresDeTestes } from './testes.ts';
import { tratadoresDeTokens } from './tokens.ts';
import { tratadoresDeTranca } from './tranca.ts';
import { tratadoresDaTrilha } from './trilha.ts';

const TRATADORES: Tratadores = {
  ...tratadoresDeTokens,
  ...tratadoresDeProps,
  ...tratadoresDoBreu,
  ...tratadoresDaNevoa,
  ...tratadoresDosMoldes,
  ...tratadoresDeCombate,
  ...tratadoresDeCondicoes,
  ...tratadoresDeIniciativa,
  ...tratadoresDeAtaque,
  ...tratadoresDeArea,
  ...tratadoresDeGrupo,
  ...tratadoresDoGrupoDividido,
  ...tratadoresDeInvestigacao,
  ...tratadoresDeTranca,
  ...tratadoresDeSalas,
  ...tratadoresDePassagens,
  ...tratadoresDePortas,
  ...tratadoresDePistas,
  ...tratadoresDoMapa,
  ...tratadoresDeDados,
  ...tratadoresDeTestes,
  ...tratadoresDoChat,
  ...tratadoresDaTrilha,
  ...tratadoresDaSessao,
  ...tratadoresDaCena,
  ...tratadoresDeItens,
  ...tratadoresDeRituais,
  ...tratadoresDePoderes,
  ...tratadoresDeRituaisAtivos,
};

/** Se o comando já tem tratador (os testes conferem que todos do contrato têm). */
export const temTratador = (tipo: TipoDeComando) => TRATADORES[tipo] !== undefined;

export function tratar(ctx: Contexto, comando: ComandoValidado): EventoDaMesaSemSeq[] {
  const tratador = TRATADORES[comando.type];
  if (!tratador) throw new Recusa('Este comando ainda não está disponível na mesa.');
  // O TypeScript não liga o tipo do comando ao do tratador num acesso por chave: o mapa
  // `Tratadores` garante que cada tratador recebe o comando do próprio tipo.
  return tratador(ctx, comando as never);
}

export { Recusa, type Contexto } from './contexto.ts';
