// Consultas de personagem. As rotas decidem permissão com shared/permissoes.ts; aqui se lê, grava,
// valida a ficha e limpa os arquivos.
import { and, eq, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import {
  daVersao1,
  lerPreferencias,
  esquemaFichaOp2,
  VERSAO_DA_FICHA_OP2,
  versaoDaFicha,
  MAX_VESTIDOS,
  vestidosEquipados,
  migrarFicha,
  podeConduzirMesa,
  podeEditarFicha,
  podeVerFicha,
  type CampanhaComMembros,
  type FichaOp2,
  type Personagem,
  type PersonagemNaLista,
  type Quem,
} from '@membrana/shared';
import type { Banco } from '../../db/index.ts';
import { campaigns, characters, gameSystems, memberships, users } from '../../db/schema.ts';
import { membrosDe } from '../campanhas/dados.ts';
import { ErroDaApi, type ErrosPorCampo } from '../erros.ts';
import { apagarSeLivre } from '../uploads/imagens.ts';

/** 404, e não 403, para quem não tem nada com o personagem: nem fica sabendo que ele existe. */
export const PERSONAGEM_NAO_ENCONTRADO = new ErroDaApi(
  404,
  'PERSONAGEM_NAO_ENCONTRADO',
  'Não encontramos este personagem.',
);

/**
 * Valida a ficha com o schema de Ordem Paranormal II. Ficha errada é 422, com cada campo como
 * `ficha.pv`, para a tela marcar o lugar certo. A ficha da versão 1 (uma aba aberta antes da
 * versão 2) passa pela mesma conversão da leitura, em vez de ser recusada.
 */
export function validarFicha(ficha: unknown): FichaOp2 {
  const daV1 = versaoDaFicha(ficha) === 1 && typeof ficha === 'object';
  const resultado = esquemaFichaOp2.safeParse(
    daV1 ? { ...ficha, versao: VERSAO_DA_FICHA_OP2 } : ficha,
  );
  if (resultado.success) {
    const valida = daV1 ? daVersao1(resultado.data) : resultado.data;
    // Só 4 itens vestidos ao mesmo tempo (Cap. 3).
    if (vestidosEquipados(valida.itens) > MAX_VESTIDOS) {
      throw new ErroDaApi(422, 'FICHA_INVALIDA', 'A ficha tem campos inválidos.', {
        'ficha.itens': `No máximo ${String(MAX_VESTIDOS)} itens vestidos ao mesmo tempo.`,
      });
    }
    return valida;
  }
  const campos: ErrosPorCampo = {};
  for (const problema of resultado.error.issues) {
    const campo = ['ficha', ...problema.path].join('.');
    campos[campo] ??= problema.message;
  }
  throw new ErroDaApi(422, 'FICHA_INVALIDA', 'A ficha tem campos inválidos.', campos);
}

/** O personagem com o tipo do sistema, ou 404. */
export function carregar(db: Banco, id: string) {
  const linha = db
    .select({ personagem: characters, tipo: gameSystems.tipo })
    .from(characters)
    .innerJoin(gameSystems, eq(gameSystems.id, characters.systemId))
    .where(eq(characters.id, id))
    .get();
  if (!linha) throw PERSONAGEM_NAO_ENCONTRADO;
  return linha;
}

export type LinhaDePersonagem = ReturnType<typeof carregar>;

/** Para a resposta: a ficha guardada passa de novo pelo schema (validada também na saída). */
export function paraApi({ personagem: p }: LinhaDePersonagem): Personagem {
  return {
    id: p.id,
    donoId: p.ownerId,
    campanhaId: p.campaignId,
    sistemaId: p.systemId,
    ficha: migrarFicha(p.ficha),
    foto: p.foto,
    tokenImg: p.tokenImg,
    criadoEm: p.criadoEm.toISOString(),
    atualizadoEm: p.atualizadoEm.toISOString(),
  };
}

/** Os personagens do dono, com o caso, o sistema e se cada um está em uso no seu caso. */
export function listarDoDono(db: Banco, donoId: string): PersonagemNaLista[] {
  return (
    db
      .select({
        personagem: characters,
        tipo: gameSystems.tipo,
        sistema: { id: gameSystems.id, nome: gameSystems.nome, tipo: gameSystems.tipo },
        campanha: { id: campaigns.id, nome: campaigns.nome, encerradoEm: campaigns.encerradoEm },
        emUsoNoCaso: memberships.characterId,
      })
      .from(characters)
      .innerJoin(gameSystems, eq(gameSystems.id, characters.systemId))
      .leftJoin(campaigns, eq(campaigns.id, characters.campaignId))
      .leftJoin(
        memberships,
        and(eq(memberships.campaignId, characters.campaignId), eq(memberships.userId, donoId)),
      )
      // Os investigadores do caso de treino somem com ele: não entram na lista.
      .where(and(eq(characters.ownerId, donoId), isNull(campaigns.treino)))
      .orderBy(characters.criadoEm)
      .all()
      .map((linha) => ({
        ...paraApi(linha),
        sistema: linha.sistema,
        campanha: linha.campanha
          ? {
              id: linha.campanha.id,
              nome: linha.campanha.nome,
              encerrado: linha.campanha.encerradoEm !== null,
            }
          : null,
        emUso: linha.emUsoNoCaso === linha.personagem.id,
      }))
  );
}

/** Põe o personagem como o de `userId` no caso (memberships.character_id). */
export function usarNoCaso(
  db: Pick<Banco, 'update'>,
  campaignId: string,
  userId: string,
  personagemId: string | null,
) {
  db.update(memberships)
    .set({ characterId: personagemId })
    .where(and(eq(memberships.campaignId, campaignId), eq(memberships.userId, userId)))
    .run();
}

/**
 * O que quem pediu pode fazer com o personagem. `conhece` diz se ele pode saber que o personagem
 * existe: o dono e quem está no mesmo caso. Sem caso, só o dono.
 */
export function acessoAo(db: Banco, quem: Quem, { personagem }: LinhaDePersonagem) {
  const ehDono = quem?.id === personagem.ownerId;
  if (ehDono) return { conhece: true, podeVer: true, podeEditar: true, ehDono };
  if (!personagem.campaignId) {
    return { conhece: false, podeVer: false, podeEditar: false, ehDono };
  }

  const campanha = db
    .select({ fichasVisiveis: campaigns.fichasVisiveis })
    .from(campaigns)
    .where(eq(campaigns.id, personagem.campaignId))
    .get();
  const comMembros: CampanhaComMembros = {
    id: personagem.campaignId,
    membros: membrosDe(db, personagem.campaignId),
    fichasVisiveis: campanha?.fichasVisiveis ?? false,
  };
  const minimo = { donoId: personagem.ownerId, campanhaId: personagem.campaignId };
  // O dono pode esconder as fichas dele dos outros jogadores (Perfil, 4.18); o mestre sempre vê.
  const dono = db
    .select({ preferencias: users.preferencias })
    .from(users)
    .where(eq(users.id, personagem.ownerId))
    .get();
  const donoMostra = lerPreferencias(dono?.preferencias).fichasVisiveis;
  const podeEditar = podeEditarFicha(quem, minimo, comMembros);
  return {
    conhece: comMembros.membros.some((m) => m.userId === quem?.id),
    podeVer: podeEditar || (donoMostra && podeVerFicha(quem, minimo, comMembros)),
    podeEditar,
    ehDono,
  };
}

/**
 * Se quem pediu conduz o caso do personagem (o mestre). Sem caso, não há mestre: o dono decide.
 */
export function ehMestreDoPersonagem(db: Banco, quem: Quem, { personagem }: LinhaDePersonagem) {
  if (!personagem.campaignId) return quem?.id === personagem.ownerId;
  return podeConduzirMesa(quem, {
    id: personagem.campaignId,
    membros: membrosDe(db, personagem.campaignId),
  });
}

/** Se o caso do personagem permite dados físicos. Sem caso, permite. */
export function casoPermiteFisico(db: Pick<Banco, 'select'>, campaignId: string | null): boolean {
  if (!campaignId) return true;
  const caso = db
    .select({ dadosFisicos: campaigns.dadosFisicos })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .get();
  return caso?.dadosFisicos ?? true;
}

/** Avisa a sala de cada caso que a ficha mudou (ou foi removida). */
export function avisarMesa(
  app: Pick<FastifyInstance, 'mesa'>,
  campanhas: string[],
  personagemId: string,
  removido = false,
) {
  for (const campanhaId of campanhas) {
    app.mesa.emitir({ type: 'character.changed', campanhaId, personagemId, removido });
  }
}

/** Os casos onde o personagem aparece: o dele e onde alguém o escolheu para jogar. */
export function campanhasDo(
  db: Pick<Banco, 'select'>,
  personagem: LinhaDePersonagem['personagem'],
) {
  const ids = new Set<string>();
  if (personagem.campaignId) ids.add(personagem.campaignId);
  const emUso = db
    .select({ campaignId: memberships.campaignId })
    .from(memberships)
    .where(eq(memberships.characterId, personagem.id))
    .all();
  for (const { campaignId } of emUso) ids.add(campaignId);
  return [...ids];
}

/**
 * Apaga do disco a foto e o token de um personagem já removido do banco. O nome é o hash do
 * conteúdo, então a mesma imagem pode servir a outro personagem, a um token, prop, mapa ou pista,
 * ou estar na mesa em memória (`naMesa`): essa fica. A conferência é a mesma de `apagarSeLivre`.
 */
export async function apagarArquivos(
  db: Banco,
  pasta: string,
  removido: Pick<LinhaDePersonagem['personagem'], 'foto' | 'tokenImg'>,
  naMesa: (nome: string) => boolean,
) {
  for (const nome of new Set([removido.foto, removido.tokenImg])) {
    await apagarSeLivre(db, pasta, nome, naMesa);
  }
}
