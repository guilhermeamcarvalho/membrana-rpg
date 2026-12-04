// Capa do caso (RF-04). Registradas pelo plugin de uploads (index.ts), com o prefixo /api e login.
//   POST   /api/campanhas/:id/capa   o mestre envia a capa (multipart, até 5 MB)
//   DELETE /api/campanhas/:id/capa   o mestre tira a capa; o caso volta à capa padrão
// Quem é do caso vê a capa por /api/arquivos (arquivos.ts); quem só tem o convite, pela rota
// pública /api/convites/:codigo/capa (convites/index.ts).
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { LIMITE_DA_IMAGEM, podeEditarCampanha } from '@membrana/shared';
import { campaigns } from '../../db/schema.ts';
import { usuarioLogado } from '../auth/sessao.ts';
import { campanhaVisivel, convitesDoMestre, detalhar } from '../campanhas/dados.ts';
import { ErroDaApi } from '../erros.ts';
import { apagarSeLivre, converterCapa, salvarImagem } from './imagens.ts';
import { lerMultipart } from './multipart.ts';

type PedidoDoCaso = FastifyRequest<{ Params: { id: string } }>;

const IMAGEM_GRANDE = new ErroDaApi(
  413,
  'IMAGEM_GRANDE',
  `A imagem passa de ${String(Math.round(LIMITE_DA_IMAGEM / (1024 * 1024)))} MB. Diminua o tamanho e tente de novo.`,
);

/** O caso, se quem pediu é o mestre dele. */
function doMestre(app: FastifyInstance, request: PedidoDoCaso) {
  const usuario = usuarioLogado(request);
  const { campanha, comMembros } = campanhaVisivel(app.db, request.params.id, usuario);
  if (!podeEditarCampanha(usuario, comMembros)) {
    throw new ErroDaApi(403, 'SO_O_MESTRE', 'Só o mestre deste caso pode trocar a capa.');
  }
  return { usuario, campanhaId: campanha.id };
}

/** Grava a capa nova (ou nenhuma), apaga a antiga se ficou sem uso e devolve o caso como o PATCH. */
async function trocarCapa(
  app: FastifyInstance,
  campanhaId: string,
  usuarioId: string,
  nome: string | null,
) {
  const antiga =
    app.db
      .select({ capa: campaigns.capa })
      .from(campaigns)
      .where(eq(campaigns.id, campanhaId))
      .get()?.capa ?? null;
  app.db.update(campaigns).set({ capa: nome }).where(eq(campaigns.id, campanhaId)).run();
  if (antiga !== nome) {
    await apagarSeLivre(app.db, app.config.UPLOADS_DIR, antiga, (n) => app.mesas.usaArquivo(n));
  }
  return {
    campanha: {
      ...detalhar(app.db, campanhaId, 'mestre', usuarioId, app.presenca),
      convites: convitesDoMestre(app.db, campanhaId),
    },
  };
}

export function rotasDeCapa(app: FastifyInstance) {
  app.post<{ Params: { id: string } }>('/campanhas/:id/capa', async (request) => {
    const { usuario, campanhaId } = doMestre(app, request);
    const { arquivo } = await lerMultipart(request, { grandeDemais: IMAGEM_GRANDE });
    if (!arquivo || arquivo.length === 0) {
      throw new ErroDaApi(400, 'DADOS_INVALIDOS', 'Confira os campos destacados.', {
        arquivo: 'Escolha uma imagem.',
      });
    }
    const nome = await salvarImagem(app.config.UPLOADS_DIR, await converterCapa(arquivo));
    return trocarCapa(app, campanhaId, usuario.id, nome);
  });

  app.delete<{ Params: { id: string } }>('/campanhas/:id/capa', async (request) => {
    const { usuario, campanhaId } = doMestre(app, request);
    return trocarCapa(app, campanhaId, usuario.id, null);
  });
}
