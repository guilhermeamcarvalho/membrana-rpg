// A HUD do turno (issue 236): o painel na base da mesa durante o combate, em duas faixas. Em cima,
// quem age e o que resta do turno (Ação, Movimento, Reação: uma por rodada), com "Encerrar turno" sempre à direita;
// embaixo, os ataques (o desarmado por último) e, depois do divisor, os rituais e o Ímpeto. Fora
// da vez, só a faixa de cima, com a reação. Para o mestre, na vez de uma ameaça, os golpes da ficha dela e
// "Próximo turno". Clicar numa arma entra na mira: o próximo clique no mapa escolhe o alvo
// (`participanteNoPonto`, ligado pela mesa ao palco) e abre o ataque já preenchido.
import { useState, type ReactNode } from 'react';
import {
  armaDoGolpe,
  DESARMADO,
  maximoDaBarraDePerfil,
  motivoParaNaoAtacar,
  motivoParaNaoConjurar,
  recursoDoPerfil,
  temImpeto,
  TURNO_NOVO,
  type ArmaOp2,
  type ComandoDaMesa,
  type EstadoDoCombate,
  type FichaOp2,
  type RespostaDoComando,
  type TokenNaMesa,
} from '@membrana/shared';
import { Button, cx, Icon, useToast } from '../ui/index.ts';
import { ModalAtaque } from './Ataque.tsx';
import { quadradosDoTurno } from './turno.ts';
import {
  cargaDaArma,
  dicaDaArma,
  iconeDaArma,
  movimentoRestante,
  nomesCurtos,
  quemAHudConduz,
} from './hud.ts';
import { JanelaDeRituais } from './Rituais.tsx';
import { JanelaDePoderes } from './Poderes.tsx';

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
  const [poderes, setPoderes] = useState(false);
  const [recolhida, setRecolhida] = useState(false);
  const conduz = quemAHudConduz(combate, { mestre, meuId, meuPersonagemId });
  if (!conduz) return null;
  const { participante: p, naVez } = conduz;

  const turno = combate.turno ?? TURNO_NOVO;
  const token = tokens.find((t) => t.id === p.tokenId);
  const comImpeto = !mestre && ficha !== null && temImpeto(ficha);
  const golpes = p.ficha?.golpes ?? [];
  const armas = mestre ? [] : (p.armas ?? []);

  async function mandar(comando: ComandoDaMesa, titulo: string) {
    const r = await enviar(comando);
    if (!r.ok) avisos.show({ type: 'err', title: titulo, text: r.motivo });
  }

  // Quando não dá para atacar (fora da vez, ação já usada, sem carga…), o botão fica esmaecido e
  // o clique avisa o porquê no canto, sem abrir a mira nem o ataque.
  const motivoDe = (arma: ArmaOp2 | null) =>
    motivoParaNaoAtacar({ combate, atacante: p, mestre, arma, carga: cargaDaArma(arma, ficha) });

  function tentar(arma: ArmaOp2 | null, alvo: ArmaDaMira) {
    const motivo = motivoDe(arma);
    if (motivo) {
      avisos.show({ type: 'warn', title: 'Não dá para atacar', text: motivo });
      return;
    }
    mirar(alvo);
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

  // Os ataques: as armas da ficha (ou os golpes da ameaça), com o nome curto e a dica inteira; o
  // desarmado vai por último, só o punho, para as armas de verdade virem antes.
  const daFicha = armas
    .map((arma, indice) => ({ arma, indice }))
    .filter(({ arma }) => arma.nome !== DESARMADO.nome);
  const desarmado = armas.findIndex((a) => a.nome === DESARMADO.nome);
  const curtosDaFicha = nomesCurtos(daFicha.map(({ arma }) => arma.nome));
  const golpesDaAmeaca = mestre ? golpes.map((g) => armaDoGolpe(g)) : [];
  const curtosDosGolpes = nomesCurtos(golpesDaAmeaca.map((a) => a.nome));

  const botaoDeAtaque = (arma: ArmaOp2, curto: string, alvo: ArmaDaMira, chave: string) => (
    <Button
      key={chave}
      size="sm"
      variant="secondary"
      icon={<Icon name={iconeDaArma(arma)} size="sm" />}
      aria-label={`Atacar com ${arma.nome}`}
      title={dicaDaArma(arma)}
      aria-disabled={motivoDe(arma) !== null || undefined}
      onClick={() => {
        tentar(arma, alvo);
      }}
    >
      {curto}
    </Button>
  );

  const ataques = [
    ...daFicha.map(({ arma, indice }, i) =>
      botaoDeAtaque(
        arma,
        curtosDaFicha[i] ?? arma.nome,
        { tipo: 'arma', indice },
        `a${String(indice)}`,
      ),
    ),
    ...golpesDaAmeaca.map((arma, i) =>
      botaoDeAtaque(
        arma,
        curtosDosGolpes[i] ?? arma.nome,
        { tipo: 'golpe', indice: i },
        `g${String(i)}`,
      ),
    ),
  ];
  if (mestre && golpes.length === 0) {
    ataques.push(
      <Button
        key="outra"
        size="sm"
        variant="secondary"
        icon={<Icon name="target" size="sm" />}
        aria-disabled={motivoDe(null) !== null || undefined}
        onClick={() => {
          tentar(null, { tipo: 'outra' });
        }}
      >
        Atacar
      </Button>,
    );
  }
  if (desarmado >= 0) {
    ataques.push(
      <Button
        key="desarmado"
        size="sm"
        variant="secondary"
        icon={<Icon name="punho" size="sm" />}
        aria-label="Ataque desarmado"
        title="Ataque desarmado · Corpo a corpo · RB"
        aria-disabled={motivoDe(DESARMADO) !== null || undefined}
        onClick={() => {
          tentar(DESARMADO, { tipo: 'arma', indice: desarmado });
        }}
      />,
    );
  }

  const habilidades: ReactNode[] = [];
  if (!mestre && ficha && ficha.rituais.length > 0 && p.personagemId) {
    // Conjurar é a ação importante: como no ataque, o botão esmaece e o clique avisa o porquê.
    const naoConjura = motivoParaNaoConjurar(combate, p);
    habilidades.push(
      <Button
        key="rituais"
        size="sm"
        variant="secondary"
        icon={<Icon name="brilho" size="sm" />}
        aria-disabled={naoConjura !== null || undefined}
        onClick={() => {
          if (naoConjura) {
            avisos.show({ type: 'warn', title: 'Não dá para conjurar', text: naoConjura });
            return;
          }
          setRituais(true);
        }}
      >
        Rituais
      </Button>,
    );
  }
  if (!mestre && ficha && ficha.poderes.length > 0 && p.personagemId) {
    // Cada poder diz o que custa; o servidor confere a ação e a reação.
    habilidades.push(
      <Button
        key="poderes"
        size="sm"
        variant="secondary"
        icon={<Icon name="brilho" size="sm" />}
        onClick={() => {
          setPoderes(true);
        }}
      >
        Poderes
      </Button>,
    );
  }
  if (comImpeto) {
    habilidades.push(
      <Button
        key="impeto"
        size="sm"
        variant="secondary"
        className={cx(impeto && 'on')}
        aria-pressed={impeto}
        disabled={ficha.impeto < 1}
        title="Liga o d4 no próximo ataque"
        onClick={() => {
          setImpeto((v) => !v);
        }}
      >
        {recursoDoPerfil(ficha.perfil).nome} +d4 ({ficha.impeto}/{maximoDaBarraDePerfil(ficha)})
      </Button>,
    );
  }

  // O cabeçalho: quem age e o que resta do turno, em texto leve (não são botões); ● ainda dá, ○ gasto.
  // A carga (Cap. 3) diminui o movimento: sobrecarregado anda 4; acima do dobro, nada.
  const quadrados = quadradosDoTurno(combate, p);
  const restante = movimentoRestante(turno, token, celula, quadrados);
  const estados = [
    <b key="nome" className="hud-nome">
      {p.nome}
    </b>,
  ];
  if (!naVez) estados.push(<span key="espera">espere a sua vez</span>);
  if (naVez && !mestre) {
    estados.push(
      <Estado key="acao" disponivel={!turno.acaoImportante}>
        {turno.acaoImportante ? 'Ação usada' : 'Ação'}
      </Estado>,
      <Estado key="mov" disponivel={restante > 0}>
        Movimento {restante}/{quadrados}
      </Estado>,
    );
  }
  if (!mestre) {
    estados.push(
      <Estado key="reacao" disponivel={(p.reacoes ?? 0) === 0}>
        {(p.reacoes ?? 0) === 0 ? 'Reação' : 'Reação usada'}
      </Estado>,
    );
  }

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
          <>
            <div className="hud-cabeca">
              <div className="hud-status">
                {estados.flatMap((e, i) =>
                  i === 0
                    ? [e]
                    : [
                        <span key={`sep${String(i)}`} className="hud-sep" aria-hidden="true">
                          ·
                        </span>,
                        e,
                      ],
                )}
              </div>
              {naVez && (
                <div className="hud-fim">
                  {celular && (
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
                  {mestre ? (
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<Icon name="next" size="sm" />}
                      onClick={() =>
                        void mandar({ type: 'combat.nextTurn' }, 'Não deu para avançar o turno')
                      }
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
                </div>
              )}
            </div>
            {naVez && !(celular && recolhida) && ataques.length + habilidades.length > 0 && (
              <div className="hud-acoes" role="group" aria-label="Ações do turno">
                {ataques}
                {ataques.length > 0 && habilidades.length > 0 && (
                  <span className="hud-divisor" aria-hidden="true" />
                )}
                {habilidades}
              </div>
            )}
          </>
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
          combate={combate}
          enviar={enviar}
        />
      )}
      {poderes && ficha && p.personagemId && (
        <JanelaDePoderes
          open
          onClose={() => {
            setPoderes(false);
          }}
          ficha={ficha}
          personagemId={p.personagemId}
          combate={combate}
          enviar={enviar}
        />
      )}
    </>
  );
}

/** Um item do orçamento do turno no cabeçalho: texto leve com o ponto do estado (● ainda dá, ○ gasto). */
function Estado({ disponivel, children }: { disponivel: boolean; children: ReactNode }) {
  return (
    <span className={cx('hud-estado', !disponivel && 'gasta')}>
      <span className="hud-ponto" aria-hidden="true">
        {disponivel ? '●' : '○'}
      </span>
      {children}
    </span>
  );
}
