// O caso de treino do tutorial. Registrado com o prefixo /api; as duas rotas exigem login.
//   POST   /api/treino      { papel: 'mestre' | 'jogador' } cria o treino da pessoa (e apaga o
//                           anterior, se houver)
//   DELETE /api/treino/:id  sai do treino: apaga o caso e os investigadores dele
// Um caso que não é treino, ou o treino de outra pessoa, responde 404.
import type { FastifyPluginAsync } from 'fastify';
import { esquemaNovoTreino } from '@membrana/shared';
import { exigirLogin, usuarioLogado } from '../auth/sessao.ts';
import { ErroDaApi, validar } from '../erros.ts';
import { apagarTreino, semearTreinoDeJogador, semearTreinoDeMestre, treinosDe } from './caso.ts';

export const rotas: FastifyPluginAsync = (app) => {
  app.addHook('preHandler', exigirLogin);

  app.post('/treino', async (request, reply) => {
    const usuario = usuarioLogado(request);
    const { papel } = validar(esquemaNovoTreino, request.body ?? {});
    for (const antigo of treinosDe(app, usuario.id)) await apagarTreino(app, antigo);
    const semear = papel === 'jogador' ? semearTreinoDeJogador : semearTreinoDeMestre;
    const campanhaId = app.db.transaction((tx) => semear(tx, usuario.id, new Date()));
    return reply.status(201).send({ campanhaId });
  });

  app.delete<{ Params: { id: string } }>('/treino/:id', async (request, reply) => {
    const usuario = usuarioLogado(request);
    if (!treinosDe(app, usuario.id).includes(request.params.id)) {
      throw new ErroDaApi(404, 'NAO_ENCONTRADO', 'Esse treino não existe.');
    }
    await apagarTreino(app, request.params.id);
    return reply.status(204).send();
  });

  return Promise.resolve();
};
