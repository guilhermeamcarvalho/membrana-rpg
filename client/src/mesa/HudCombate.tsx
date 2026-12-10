// A HUD do turno (issue 236): a barra na base da mesa durante o combate. Para o jogador, o orçamento do
// turno (Ação, Movimento, Reações), as armas da ficha, os rituais, o Ímpeto e "Encerrar turno";
// fora da vez, só as reações. Para o mestre, na vez de uma ameaça, os golpes da ficha dela e
// "Próximo turno". Clicar numa arma entra na mira: o próximo clique no mapa escolhe o alvo
// (`participanteNoPonto`, ligado pela mesa ao palco) e abre o ataque já preenchido.
import { useState } from 'react';
import {
  maximoDaBarraDePerfil,
  MOVIMENTO_POR_TURNO,
  recursoDoPerfil,
  temImpeto,
  TURNO_NOVO,
  type ComandoDaMesa,
  type EstadoDoCombate,
  type FichaOp2,
  type Personagem,
  type RespostaDoComando,
  type TokenNaMesa,
} from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import { Button, cx, Icon, useCarga, useToast } from '../ui/index.ts';
import { ModalAtaque } from './Ataque.tsx';
import { movimentoRestante, quemAHudConduz } from './hud.ts';
import { JanelaDeRituais } from './Rituais.tsx';

/**
 * A arma na mira: uma da ficha (índice em `armas`), um golpe da ameaça, a descrita na hora, ou a
 * escolher no ataque (o "Atacar este alvo" do menu do token, issue 244).
 */
export type ArmaDaMira =
  | { tipo: 'arma'; indice: number }
  | { tipo: 'golpe'; indice: number }
  | { tipo: 'outra' }
  | { tipo: 'escolher' };

export interface Mira {
  atacanteId: string;
  arma: ArmaDaMira;
  /** O Ímpeto ligado na HUD: já vem ligado no ataque. */
  impeto: boolean;
  /**
   * Sem o campo: mirando, o próximo clique no mapa escolhe. Com um id: escolhido no mapa, o ataque
   * abre com ele. `null`: sem mapa para mirar, o ataque abre com a lista de alvos.
   */
  alvoId?: string | null;
}

/** A ficha do personagem, recarregada quando a mesa avisa que ela mudou (`versao`). */
export function useFichaDoPersonagem(personagemId: string | null, versao: number): FichaOp2 | null {
  const url = personagemId ? `/api/personagens/${encodeURIComponent(personagemId)}` : null;
  const uso = useCarga(url && `${url}#${String(versao)}`, (signal) =>
    pedir<{ personagem: Personagem }>(url ?? '', { signal }).then((r) => r.personagem.ficha),
  );
  return uso.carga.estado === 'pronto' ? uso.carga.dados : null;
}

export function HudCombate({
  combate,
  tokens,
  celula,
  mestre,
  meuId,
  meuPersonagemId,
  ficha,
  celular,
  mira,
  aoMirar,
  enviar,
}: {
  combate: EstadoDoCombate;
  tokens: readonly TokenNaMesa[];
  celula: number;
  mestre: boolean;
  meuId: string;
  meuPersonagemId: string | null;
  /** A ficha do personagem do jogador (Ímpeto, habilidades, rituais); o mestre não usa. */
  ficha: FichaOp2 | null;
  celular: boolean;
  mira: Mira | null;
  aoMirar: (mira: Mira | null) => void;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}) {
  const avisos = useToast();
  const [impeto, setImpeto] = useState(false);
  const [rituais, setRituais] = useState(false);
  const [recolhida, setRecolhida] = useState(false);
  const conduz = quemAHudConduz(combate, { mestre, meuId, meuPersonagemId });
  if (!conduz) return null;
  const { participante: p, naVez } = conduz;

  const turno = combate.turno ?? TURNO_NOVO;
  const token = tokens.find((t) => t.id === p.tokenId);
  const podeAtacar =
    naVez && !p.incapacitado && !combate.ataque && combate.modoAutomacao !== 'manual';
  const comImpeto = !mestre && ficha !== null && temImpeto(ficha);
  const golpes = p.ficha?.golpes ?? [];
  const armas = mestre ? [] : (p.armas ?? []);

  async function mandar(comando: ComandoDaMesa, titulo: string) {
    const r = await enviar(comando);
    if (!r.ok) avisos.show({ type: 'err', title: titulo, text: r.motivo });
  }

  function mirar(arma: ArmaDaMira) {
    // Sem o token de quem ataca no mapa, não há onde mirar: o ataque abre com a lista de alvos.
    const semMapa = celula <= 0 || !token;
    aoMirar({
      atacanteId: p.id,
      arma,
      impeto: comImpeto && impeto,
      ...(semMapa && { alvoId: null }),
    });
  }

  const reacoes = <span className="hud-pilula">Reações {p.reacoes ?? 0}</span>;

  const acoes = (
    <>
      {armas.map((a, i) => (
        <Button
          key={`${a.nome}-${String(i)}`}
          size="sm"
          variant="secondary"
          icon={<Icon name="sword" size="sm" />}
          aria-label={`Atacar com ${a.nome}`}
          disabled={!podeAtacar}
          onClick={() => {
            mirar({ tipo: 'arma', indice: i });
          }}
        >
          {a.nome}
        </Button>
      ))}
      {mestre &&
        golpes.map((g, i) => (
          <Button
            key={`${g.nome}-${String(i)}`}
            size="sm"
            variant="secondary"
            icon={<Icon name="sword" size="sm" />}
            aria-label={`Atacar com ${g.nome}`}
            disabled={!podeAtacar}
            onClick={() => {
              mirar({ tipo: 'golpe', indice: i });
            }}
          >
            {g.nome}
          </Button>
        ))}
      {mestre && golpes.length === 0 && (
        <Button
          size="sm"
          variant="secondary"
          icon={<Icon name="sword" size="sm" />}
          disabled={!podeAtacar}
          onClick={() => {
            mirar({ tipo: 'outra' });
          }}
        >
          Atacar
        </Button>
      )}
      {!mestre && ficha && ficha.rituais.length > 0 && p.personagemId && (
        <Button
          size="sm"
          variant="secondary"
          icon={<Icon name="wand" size="sm" />}
          disabled={p.incapacitado}
          onClick={() => {
            setRituais(true);
          }}
        >
          Rituais
        </Button>
      )}
      {comImpeto && (
        <button
          type="button"
          className={cx('chip', impeto && 'on')}
          aria-pressed={impeto}
          disabled={ficha.impeto < 1}
          title="Liga o d4 no próximo ataque"
          onClick={() => {
            setImpeto((v) => !v);
          }}
        >
          {recursoDoPerfil(ficha.perfil).nome} +d4 ({ficha.impeto}/{maximoDaBarraDePerfil(ficha)})
        </button>
      )}
      <span className="hud-divisor" aria-hidden="true" />
      {mestre ? (
        <Button
          size="sm"
          variant="primary"
          icon={<Icon name="next" size="sm" />}
          onClick={() => void mandar({ type: 'combat.nextTurn' }, 'Não deu para avançar o turno')}
        >
          Próximo turno
        </Button>
      ) : (
        <Button
          size="sm"
          variant="primary"
          icon={<Icon name="flag" size="sm" />}
          onClick={() =>
            void mandar({ type: 'combat.finishTurn' }, 'Não deu para encerrar o turno')
          }
        >
          Encerrar turno
        </Button>
      )}
    </>
  );

  return (
    <>
      <section
        className={cx('hud-combate', !naVez && 'compacta')}
        aria-label="Turno no combate"
        role="region"
      >
        {mira && mira.alvoId === undefined ? (
          <div className="row hud-linha" role="status">
            <Icon name="target" size="sm" />
            <span className="small">Clique no alvo no mapa · Esc cancela</span>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Cancelar mira"
              onClick={() => {
                aoMirar(null);
              }}
            >
              Cancelar
            </Button>
          </div>
        ) : (
          <div className="row hud-linha">
            <b className="small hud-nome">{naVez ? p.nome : `${p.nome} · espere a sua vez`}</b>
            {naVez && !mestre && (
              <>
                <span className={cx('hud-pilula', turno.acaoImportante && 'gasta')}>
                  {turno.acaoImportante ? 'Ação usada' : 'Ação livre'}
                </span>
                <span className="hud-pilula">
                  Movimento {movimentoRestante(turno, token, celula)}/{MOVIMENTO_POR_TURNO}
                </span>
              </>
            )}
            {!mestre && reacoes}
            {naVez && celular && (
              <Button
                size="sm"
                variant="ghost"
                aria-expanded={!recolhida}
                onClick={() => {
                  setRecolhida((v) => !v);
                }}
              >
                {recolhida ? 'Ações' : 'Recolher'}
              </Button>
            )}
            {naVez && !(celular && recolhida) && (
              <>
                <span className="hud-divisor" aria-hidden="true" />
                {acoes}
              </>
            )}
          </div>
        )}
      </section>

      {mira && mira.alvoId !== undefined && (
        <ModalAtaque
          key={`${mira.atacanteId}-${mira.alvoId ?? ''}`}
          open
          onClose={() => {
            aoMirar(null);
            setImpeto(false);
          }}
          combate={combate}
          atacanteId={mira.atacanteId}
          mestre={mestre}
          tokens={tokens}
          celula={celula}
          enviar={enviar}
          {...(mira.alvoId && { alvoInicial: mira.alvoId })}
          {...(mira.arma.tipo === 'arma' && { armaInicial: mira.arma.indice })}
          {...(mira.arma.tipo === 'golpe' && { golpeInicial: mira.arma.indice })}
          ficha={mestre ? null : ficha}
          armadosIniciais={{ impeto: mira.impeto, habilidades: [] }}
        />
      )}

      {rituais && ficha && p.personagemId && (
        <JanelaDeRituais
          open
          onClose={() => {
            setRituais(false);
          }}
          ficha={ficha}
          personagemId={p.personagemId}
          enviar={enviar}
        />
      )}
    </>
  );
}
