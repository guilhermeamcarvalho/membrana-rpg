// O texto de um uso de item (issue 240), igual na aba Itens e no Registro.
import type { UsoDeItem } from '@membrana/shared';

const NOME_DO_RECURSO = { pv: 'PV', pd: 'PD', acordar: 'acordar' } as const;

const SITUACAO: Record<UsoDeItem['estado'], string | null> = {
  pendente: 'esperando o mestre aplicar',
  aplicado: null,
  anunciado: null,
  desfeito: 'desfeito',
};

/** "Davi usou Curativo (Aplicar) em Eva". */
export function tituloDoUso(uso: UsoDeItem): string {
  const alvo =
    uso.alvoNome && uso.alvoPersonagemId !== uso.personagemId ? ` em ${uso.alvoNome}` : '';
  return `${uso.personagemNome} usou ${uso.itemNome} (${uso.acaoNome})${alvo}`;
}

/** "2d6+2 = 9 PV · com Medicina · esperando o mestre aplicar". */
export function resumoDoUso(uso: UsoDeItem): string {
  const partes: string[] = [];
  if (uso.rolagem) {
    const recurso =
      uso.recurso && uso.recurso !== 'acordar' ? ` ${NOME_DO_RECURSO[uso.recurso]}` : '';
    partes.push(`${uso.rolagem.expressao} = ${String(uso.rolagem.total)}${recurso}`);
  } else if (uso.recurso === 'acordar') {
    partes.push('volta a 1 PV e acorda');
  }
  if (uso.melhorou !== undefined) partes.push(uso.melhorou ? 'teste passou' : 'teste falhou');
  if (uso.gastouCarga) partes.push('gastou 1 carga');
  const situacao = SITUACAO[uso.estado];
  if (situacao) partes.push(situacao);
  return partes.join(' · ');
}
