// O Mestre do treino: a conta que conduz a mesa nos treinos de jogador. Ouve o que a jogadora faz
// (os avisos `mesa.entrou` e `mesa.comando` do socket), espera um instante, como um mestre que
// pensa, e manda os comandos do roteiro (roteiro.ts) pela mesa, como qualquer mestre. Um passo
// por vez, cada um decidido pelo estado daquele momento; uma fila por caso, para não atropelar.
//
// A memória (o que já foi narrado, o que a jogadora já fez) fica em memória: se o servidor
// reiniciar no meio de um treino, o mestre recomeça a história do ponto em que a jogadora voltar.
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { migrarFicha } from '@membrana/shared';
import { campaigns, characters } from '../../db/schema.ts';
import { registrarErro } from '../../observabilidade.ts';
import { FICHA_DO_VULTO, ID_DO_VULTO, MESTRE_DO_TREINO, NOME_DO_VULTO } from './caso.ts';
import {
  memoriaNova,
  proximoPasso,
  registrarSinais,
  type ContextoDoRoteiro,
  type MemoriaDoTreino,
} from './roteiro.ts';

/** Quanto o mestre espera antes de cada passo, em ms. */
export const ATRASO_DO_MESTRE_DO_TREINO = 1200;
/** Passos seguidos no máximo, a cada vez que a jogadora age: uma trava contra laço sem fim. */
const PASSOS_POR_VEZ = 12;

export function ligarMestreDoTreino(app: FastifyInstance, atraso = ATRASO_DO_MESTRE_DO_TREINO) {
  const memorias = new Map<string, MemoriaDoTreino>();
  const filas = new Map<string, Promise<void>>();
  const ehDeJogador = new Map<string, boolean>();

  function treinoDeJogador(campanhaId: string): boolean {
    const sabido = ehDeJogador.get(campanhaId);
    if (sabido !== undefined) return sabido;
    const caso = app.db
      .select({ treino: campaigns.treino })
      .from(campaigns)
      .where(eq(campaigns.id, campanhaId))
      .get();
    const resposta = caso?.treino === 'jogador';
    // Caso que não existe (já apagado) não fica guardado.
    if (caso) ehDeJogador.set(campanhaId, resposta);
    return resposta;
  }

  const contexto: ContextoDoRoteiro = {
    mestreId: MESTRE_DO_TREINO,
    fichaDoVulto: FICHA_DO_VULTO,
    nomeDoVulto: NOME_DO_VULTO,
    ameacaId: ID_DO_VULTO,
    sorteio: app.sorteio,
    vida: (personagemId) => {
      const linha = app.db
        .select({ ficha: characters.ficha })
        .from(characters)
        .where(eq(characters.id, personagemId))
        .get();
      if (!linha) return null;
      const ficha = migrarFicha(linha.ficha);
      return { pv: ficha.pv, pvMax: ficha.pvMax };
    },
  };

  const esperar = () => new Promise<void>((pronto) => setTimeout(pronto, atraso));
  /** Ao fechar o servidor, o mestre para no meio: não manda nada depois. */
  const parada = { fechado: false };
  const parou = () => parada.fechado;

  /** Dá os passos do roteiro até chegar a vez da jogadora. */
  async function conduzir(campanhaId: string) {
    for (let i = 0; i < PASSOS_POR_VEZ; i++) {
      const memoria = memorias.get(campanhaId);
      const mesa = app.mesas.existente(campanhaId);
      if (parou() || !memoria || !mesa) return;
      if (!proximoPasso(mesa.estado, memoria, contexto)) return;
      await esperar();
      if (parou()) return;
      // Decide de novo depois da espera: a jogadora pode ter agido nesse meio-tempo.
      const agora = memorias.get(campanhaId);
      const passo = agora && proximoPasso(mesa.estado, agora, contexto);
      if (!agora || !passo) return;
      const resultado = mesa.aplicar({ id: MESTRE_DO_TREINO }, passo.comando);
      if (!resultado.ok) {
        app.log.warn(
          { campanhaId, comando: passo.comando.type, motivo: resultado.motivo },
          'o Mestre do treino não conseguiu dar um passo',
        );
        return;
      }
      memorias.set(campanhaId, {
        ...agora,
        ...passo.lembrar,
        feitos: passo.id ? [...agora.feitos, passo.id] : agora.feitos,
      });
      if (resultado.eventos.length > 0) {
        app.mesa.emitir({
          type: 'mesa.aplicados',
          campanhaId,
          eventos: resultado.eventos,
          antes: resultado.antes,
          depois: resultado.depois,
          cena: resultado.cena,
        });
      }
    }
  }

  function agendar(campanhaId: string) {
    const anterior = filas.get(campanhaId) ?? Promise.resolve();
    const proxima = anterior
      .then(() => conduzir(campanhaId))
      .catch((erro: unknown) => {
        app.log.error({ err: erro, campanhaId }, 'o Mestre do treino falhou');
        registrarErro(erro, { metodo: 'MESA', url: '/mesa/treino' });
      });
    filas.set(campanhaId, proxima);
  }

  const pararDeOuvir = app.mesa.ouvir((evento) => {
    if (evento.type === 'campaign.deleted') {
      memorias.delete(evento.campanhaId);
      filas.delete(evento.campanhaId);
      ehDeJogador.delete(evento.campanhaId);
      return;
    }
    if (evento.type !== 'mesa.entrou' && evento.type !== 'mesa.comando') return;
    if (!treinoDeJogador(evento.campanhaId)) return;
    const memoria = memorias.get(evento.campanhaId) ?? memoriaNova();
    if (evento.type === 'mesa.entrou') {
      if (evento.userId === MESTRE_DO_TREINO) return;
      memorias.set(evento.campanhaId, { ...memoria, entrou: true });
    } else {
      memorias.set(
        evento.campanhaId,
        registrarSinais(memoria, evento.eventos, evento.autorId, MESTRE_DO_TREINO),
      );
    }
    agendar(evento.campanhaId);
  });

  app.addHook('onClose', async () => {
    parada.fechado = true;
    pararDeOuvir();
    await Promise.all(filas.values());
  });
}
