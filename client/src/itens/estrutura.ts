// A estrutura dos itens (issue 239) fora do formulário: limpar o rascunho antes de salvar, ler os
// erros do schema por campo e resumir o item em etiquetas curtas para as listas.
import {
  CONDICOES_OP2,
  jeitoDeCarregar,
  NOMES_DOS_ALCANCES,
  nomeDaPericia,
  type AcaoDoItem,
  type EstruturaDoItem,
  type PassivoDoItem,
} from '@membrana/shared';

/** O passivo sem os campos vazios (proteção 0, sem penalidades); nada sobrando vira `undefined`. */
function passivoLimpo(passivo: PassivoDoItem | undefined): PassivoDoItem | undefined {
  if (!passivo) return undefined;
  const limpo: PassivoDoItem = {
    ...(passivo.protecao ? { protecao: passivo.protecao } : {}),
    ...(passivo.escudo ? { escudo: true } : {}),
    ...(passivo.bonusPericia && { bonusPericia: passivo.bonusPericia }),
    ...(passivo.penalidades?.length ? { penalidades: passivo.penalidades } : {}),
    ...(passivo.luzQuadrados ? { luzQuadrados: passivo.luzQuadrados } : {}),
  };
  return Object.keys(limpo).length > 0 ? limpo : undefined;
}

/** O que vai para o servidor: só o que o item tem de fato. */
export function estruturaLimpa(e: EstruturaDoItem): EstruturaDoItem {
  const passivo = passivoLimpo(e.passivo);
  return {
    ...(e.vestido !== undefined && { vestido: e.vestido }),
    ...(e.cargas && { cargas: e.cargas }),
    ...(passivo && { passivo }),
    ...(e.acoes?.length ? { acoes: e.acoes } : {}),
    ...(e.maldicao && { maldicao: e.maldicao }),
    ...(e.componentes && { componentes: e.componentes }),
  };
}

/** Os erros de um `safeParse` por campo ("acoes.0.dano"), o primeiro de cada. */
export function errosPorCampo(erro: {
  issues: readonly { path: readonly PropertyKey[]; message: string }[];
}): Record<string, string> {
  const erros: Record<string, string> = {};
  for (const issue of erro.issues) {
    const campo = issue.path.map(String).join('.') || '_';
    erros[campo] ??= issue.message;
  }
  return erros;
}

const nomeDaCondicao = (id: string) => CONDICOES_OP2.find((c) => c.id === id)?.nome ?? id;

/** Uma ação numa linha: "Tiro · RA+3, curto", "Socorrer · d6+2 PV". */
export function textoDaAcao(acao: AcaoDoItem): string {
  switch (acao.tipo) {
    case 'atacar':
      return `${acao.nome} · ${acao.dano ?? 'sem dano'}, ${NOMES_DOS_ALCANCES[acao.alcance].toLowerCase()}`;
    case 'curar':
      return acao.recurso === 'acordar'
        ? `${acao.nome} · acorda com 1 PV`
        : `${acao.nome} · ${acao.formula ?? ''} ${acao.recurso.toUpperCase()}`;
    case 'efeito': {
      const partes = [
        acao.dano,
        acao.resistencia &&
          `${nomeDaPericia(acao.resistencia.periciaId)} DT ${String(acao.resistencia.dt)}`,
        acao.condicao && nomeDaCondicao(acao.condicao.condicaoId),
      ].filter(Boolean);
      return partes.length > 0 ? `${acao.nome} · ${partes.join(', ')}` : acao.nome;
    }
    case 'rolar':
      return `${acao.nome} · ${acao.expressao}`;
    case 'alternar':
      return acao.ligado ? `${acao.nome} · ligado` : acao.nome;
  }
}

/** Só os efeitos passivos, em etiquetas: "Proteção 2", "−1 em Furtividade", "Luz 6 quadrados". */
export function etiquetasDoPassivo(passivo: PassivoDoItem | undefined): string[] {
  const p = passivo;
  const etiquetas: string[] = [];
  if (p?.protecao) etiquetas.push(`Proteção ${String(p.protecao)}`);
  if (p?.escudo) etiquetas.push('Escudo');
  if (p?.luzQuadrados) etiquetas.push(`Luz ${String(p.luzQuadrados)} quadrados`);
  if (p?.bonusPericia) {
    etiquetas.push(`+${p.bonusPericia.dado} em ${nomeDaPericia(p.bonusPericia.periciaId)}`);
  }
  for (const pen of p?.penalidades ?? []) {
    etiquetas.push(`−${String(pen.passos)} em ${nomeDaPericia(pen.periciaId)}`);
  }
  return etiquetas;
}

/**
 * Uma ação como botão da mesa (issue 240): o rótulo com a rolagem ("Tiro · RA+4") e um subtexto
 * curto com o resto (alcance, alvo, teste, carga).
 */
export function botaoDaAcao(acao: AcaoDoItem): { rotulo: string; detalhe: string } {
  const carga = 'consomeCarga' in acao && acao.consomeCarga ? '1 carga' : '';
  const juntar = (...partes: (string | false | undefined)[]) =>
    partes.filter((x): x is string => Boolean(x)).join(' · ');
  switch (acao.tipo) {
    case 'atacar':
      return {
        rotulo: acao.dano ? `${acao.nome} · ${acao.dano}` : acao.nome,
        detalhe: juntar(
          NOMES_DOS_ALCANCES[acao.alcance],
          acao.propriedades?.includes('sonifero') && 'Sonífero',
          acao.rajada && 'rajada +d6',
          carga,
        ),
      };
    case 'curar':
      return {
        rotulo:
          acao.recurso === 'acordar'
            ? acao.nome
            : `${acao.nome} · ${acao.formula ?? ''} ${acao.recurso.toUpperCase()}`,
        detalhe: juntar(
          acao.recurso === 'acordar' && 'acorda com 1 PV',
          acao.melhoria &&
            `${nomeDaPericia(acao.melhoria.periciaId)} DT ${String(acao.melhoria.dt)}: ${acao.melhoria.formula}`,
          carga,
        ),
      };
    case 'efeito':
      return {
        rotulo: acao.dano ? `${acao.nome} · ${acao.dano}` : acao.nome,
        detalhe: juntar(
          acao.resistencia &&
            `${nomeDaPericia(acao.resistencia.periciaId)} DT ${String(acao.resistencia.dt)}`,
          acao.condicao && nomeDaCondicao(acao.condicao.condicaoId),
          carga,
        ),
      };
    case 'rolar':
      return { rotulo: `${acao.nome} · ${acao.expressao}`, detalhe: '' };
    case 'alternar':
      return { rotulo: acao.nome, detalhe: acao.ligado ? 'ligado' : '' };
  }
}

/**
 * As etiquetas do item nas listas: onde ele está (nas mãos, vestido ou de vestir), ações, cargas,
 * passivo e maldição.
 */
export function etiquetasDaEstrutura(
  item: EstruturaDoItem & {
    nome?: string | undefined;
    equipado?: boolean | undefined;
    ligado?: boolean | undefined;
  },
) {
  const etiquetas: string[] = [];
  const jeito = jeitoDeCarregar(item);
  if (jeito === 'empunhar' && item.equipado) etiquetas.push('Nas mãos');
  if (jeito === 'vestir') etiquetas.push(item.equipado ? 'Vestido' : 'De vestir');
  for (const acao of item.acoes ?? []) etiquetas.push(textoDaAcao(acao));
  if (item.cargas) {
    etiquetas.push(`Cargas ${String(item.cargas.atual)}/${String(item.cargas.maxima)}`);
  }
  etiquetas.push(...etiquetasDoPassivo(item.passivo));
  if (item.maldicao) etiquetas.push(item.ligado ? 'Amaldiçoado · ligado' : 'Amaldiçoado');
  return etiquetas;
}
