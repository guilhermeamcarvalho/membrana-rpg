// "Ver como jogador" (#97): permite ao mestre alternar a mesa para a projeção exata de um
// jogador escolhido usando a mesma `projetarEstado` do servidor, com faixa visível "Vendo como …".
import {
  projetarEstado,
  type EstadoDaMesa,
  type Membro,
  type PersonagemNaMesa,
  type PistaNaMesa,
  type PassagemNaMesa,
  type PoiNaMesa,
  type VisaoDaMesa,
} from '@membrana/shared';
import { primeiroNome } from '../personagens/formatos.ts';
import { Button, Icon } from '../ui/index.ts';
import { MenuSuspenso, type ItemDoMenuSuspenso } from './MenuSuspenso.tsx';

export interface AlvoVerComo {
  donoId: string;
  personagemId: string | null;
  nome: string;
}

/** Opções de jogadores que o mestre pode escolher para simular a visão da mesa. */
export function alvosParaVerComo(
  membros: readonly Membro[],
  personagens: readonly PersonagemNaMesa[],
): AlvoVerComo[] {
  const jogadores = membros.filter((m) => m.papel === 'jogador');
  const lista: AlvoVerComo[] = [];
  const vistos = new Set<string>();

  for (const p of personagens) {
    vistos.add(p.donoId);
    lista.push({
      donoId: p.donoId,
      personagemId: p.id,
      nome: primeiroNome(p.nome),
    });
  }

  for (const j of jogadores) {
    if (vistos.has(j.id)) continue;
    lista.push({
      donoId: j.id,
      personagemId: null,
      nome: primeiroNome(j.nome),
    });
  }

  return lista;
}

/**
 * Converte a visão completa do mestre na projeção exata que o jogador escolhido receberia do
 * servidor, usando a mesma função `projetarEstado` de `@membrana/shared`.
 */
export function projetarVisaoComoJogador(visaoMestre: VisaoDaMesa, alvo: AlvoVerComo): VisaoDaMesa {
  if (visaoMestre.papel !== 'mestre') return visaoMestre;
  const estado: EstadoDaMesa = {
    mapa: visaoMestre.mapa,
    tokens: visaoMestre.tokens,
    props: visaoMestre.props,
    breu: visaoMestre.breu,
    nevoa: visaoMestre.nevoa,
    nevoaAreas: visaoMestre.nevoaAreas,
    salas: visaoMestre.salas ?? [],
    pois: visaoMestre.pois.filter((p): p is PoiNaMesa => 'contextoMestre' in p),
    passagens: visaoMestre.passagens.filter((p): p is PassagemNaMesa => 'destinoMapaId' in p),
    itensNoChao: visaoMestre.itensNoChao ?? [],
    pistas: visaoMestre.pistas.filter((p): p is PistaNaMesa => 'notaMestre' in p),
    comAlguem: visaoMestre.inventario,
    trilha: visaoMestre.trilha,
    combate: visaoMestre.combate ?? null,
    guia: visaoMestre.guia ?? '',
    escudo: visaoMestre.escudo ?? '',
  };
  return projetarEstado(
    { id: alvo.donoId, papel: 'jogador', personagemId: alvo.personagemId },
    estado,
  );
}

/**
 * "Visão: Mestre ▾" no topo da mesa: o mestre escolhe ver como um jogador (#97) e liga o Modo Foco
 * (issue 246); o jogador, que não troca de visão, só tem o Modo Foco aqui.
 */
export function MenuDaVisao({
  mestre,
  alvos,
  atual,
  aoEscolher,
  foco,
}: {
  mestre: boolean;
  alvos: readonly AlvoVerComo[];
  atual: AlvoVerComo | null;
  aoEscolher: (alvo: AlvoVerComo | null) => void;
  /** Sem ele (no celular), o menu não oferece o Modo Foco. */
  foco?: { ligado: boolean; aoAlternar: () => void };
}) {
  const itens: ItemDoMenuSuspenso[] = mestre
    ? [
        {
          tipo: 'radio',
          rotulo: 'Mestre',
          marcado: atual === null,
          aoEscolher: () => {
            aoEscolher(null);
          },
        },
        ...alvos.map((a): ItemDoMenuSuspenso => ({
          tipo: 'radio',
          rotulo: a.nome,
          marcado: atual?.donoId === a.donoId,
          aoEscolher: () => {
            aoEscolher(a);
          },
        })),
      ]
    : [];
  if (foco) {
    if (itens.length > 0) itens.push({ tipo: 'separador' });
    itens.push({
      tipo: 'checkbox',
      rotulo: 'Modo Foco',
      tecla: 'H',
      marcado: foco.ligado,
      aoEscolher: foco.aoAlternar,
    });
  }
  if (itens.length === 0) return null;
  const nome = mestre ? `Visão: ${atual?.nome ?? 'Mestre'}` : 'Visão';

  return (
    <MenuSuspenso
      rotulo="Visão da mesa"
      className="ghost mesa-visao"
      title={mestre ? 'Ver como um jogador e o Modo Foco (tecla H)' : 'Modo Foco (tecla H)'}
      {...(mestre && { titulo: 'Ver a mesa como' })}
      conteudo={
        <>
          {nome}
          <Icon name="down" size="sm" />
        </>
      }
      itens={itens}
    />
  );
}

export function FaixaVerComo({ nome, aoSair }: { nome: string; aoSair: () => void }) {
  return (
    <div
      className="row between mesa-ver-como-faixa"
      role="status"
      aria-label={`Vendo como ${nome}`}
      style={{
        position: 'absolute',
        top: 12,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 25,
        gap: 12,
        padding: '6px 12px',
        borderRadius: 999,
        border: '1px solid var(--gold-a50)',
        background: 'var(--panel-glass)',
        boxShadow: 'var(--shadow-md)',
      }}
    >
      <span className="row small" style={{ gap: 6, alignItems: 'center' }}>
        <Icon name="eye" size="sm" />
        <b>Vendo como {nome}</b>
      </span>
      <Button size="sm" variant="ghost" onClick={aoSair}>
        Voltar ao mestre
      </Button>
    </div>
  );
}
