// O pop-up que aparece logo depois de a pessoa rolar: os números giram por um instante, param no
// total e, num teste, o veredito aparece grande ("Sucesso", "Falha"…) com a DT. Some sozinho em
// alguns segundos, com um clique em qualquer lugar ou com Esc. Quem pede menos movimento vê o
// resultado direto, sem o giro.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  lerExpressaoDeDados,
  nomeDaPericia,
  nomeDoAtributo,
  type RegistroDeTeste,
  type Veredito,
} from '@membrana/shared';
import { dados3dAtivos, dadosAnimados, tocarSom } from '../app/preferencias.ts';
import { BandejaDados3d, dados3dDaRevelacao, useDados3d } from '../dados3d/index.ts';
import { cx } from './cx.ts';
import { Die, type TipoDeDado } from './Display.tsx';
import { textoDaDt, textoDoTotal, textoDoVeredito } from './ResultadoTeste.tsx';

export interface DadoRevelado {
  /** Sem tipo conhecido (um d3, um d100), o dado aparece só como número. */
  tipo: TipoDeDado | null;
  valor: number;
  papel: 'atributo' | 'pericia' | 'bonus';
  rotulo?: string;
  descartado?: boolean;
}

export interface Revelacao {
  /** Muda a cada rolagem: reinicia o giro e o tempo para sumir. */
  chave: string | number;
  /** "Luta · Físico", "2d6+1". */
  titulo: string;
  dados: DadoRevelado[];
  /** Sem total: teste do jogador em que o total foi tirado da DT ("só o resultado"). */
  total: number | undefined;
  /** Só nos testes: rolagem livre não tem DT nem veredito. */
  veredito?: Veredito;
  /** Nula no teste livre: sem DT, o anúncio não diz "contra DT". */
  dt?: number | null;
  /** Dados físicos já foram rolados na mão: aparece direto, sem giro. */
  girar: boolean;
  /** Rolagem secreta (ex.: `/rs`): só o autor e o mestre veem. */
  secreta?: boolean;
}

const TIPOS: readonly TipoDeDado[] = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'];
const ehTipo = (t: string): t is TipoDeDado => (TIPOS as readonly string[]).includes(t);

/** De um teste resolvido (na Mesa ou na Ficha). */
export function revelacaoDoTeste(
  registro: RegistroDeTeste,
  opcoes: { ocultarVeredito?: boolean } = {},
): Revelacao {
  const ocultar = opcoes.ocultarVeredito === true;
  return {
    chave: registro.id,
    titulo: `${nomeDaPericia(registro.periciaId)} · ${nomeDoAtributo(registro.atributo)}`,
    dados: registro.resultado.dados.map((d) => ({
      tipo: d.tipo,
      valor: d.valor,
      papel: d.papel,
      rotulo:
        d.papel === 'atributo'
          ? nomeDoAtributo(registro.atributo)
          : d.papel === 'pericia'
            ? nomeDaPericia(registro.periciaId)
            : (d.origem ?? 'Bônus'),
      descartado: d.descartado,
    })),
    total: registro.resultado.total,
    // O jogador já recebe o registro sem DT e veredito; `ocultarVeredito` cobre o resto.
    ...(!ocultar &&
      registro.resultado.veredito !== undefined && {
        veredito: registro.resultado.veredito,
        dt: registro.resultado.dt,
      }),
    girar: registro.origem === 'virtual',
  };
}

/** De uma rolagem livre ("2d6+1"), como a do painel de dados ou do /r no chat. */
export function revelacaoDaRolagem(rolagem: {
  chave: string | number;
  expressao: string;
  dados: number[];
  total: number;
  secreta?: boolean;
}): Revelacao {
  let tipo: TipoDeDado | null = null;
  try {
    const faces = `d${String(lerExpressaoDeDados(rolagem.expressao).faces)}`;
    if (ehTipo(faces)) tipo = faces;
  } catch {
    // Expressão que o servidor aceitou mas este cliente não reconhece: mostra só os números.
  }
  return {
    chave: rolagem.chave,
    titulo: rolagem.expressao,
    dados: rolagem.dados.map((valor) => ({ tipo, valor, papel: 'atributo' })),
    total: rolagem.total,
    girar: true,
    ...(rolagem.secreta && { secreta: true }),
  };
}

/** Da iniciativa rolada online: Físico + Percepção, os dois dados girando até o total. */
export function revelacaoDaIniciativa(rolagem: {
  chave: string | number;
  nome: string;
  tipos: readonly [string, string] | undefined;
  dados: readonly [number, number];
  total: number;
}): Revelacao {
  const tipo = (i: 0 | 1): TipoDeDado | null => {
    const t = rolagem.tipos?.[i];
    return t !== undefined && ehTipo(t) ? t : null;
  };
  return {
    chave: rolagem.chave,
    titulo: `Iniciativa · ${rolagem.nome}`,
    dados: [
      { tipo: tipo(0), valor: rolagem.dados[0], papel: 'atributo', rotulo: 'Físico' },
      { tipo: tipo(1), valor: rolagem.dados[1], papel: 'pericia', rotulo: 'Percepção' },
    ],
    total: rolagem.total,
    girar: true,
  };
}

const COR_DO_VEREDITO = {
  sucesso: 'green',
  critico: 'gold',
  falha: 'red',
  falhaCritica: 'red',
  pendente: 'muted',
} as const satisfies Record<Veredito, string>;

const GIRO_MS = 650;
const VISIVEL_MS = 4500;
const LIMITE_3D_MS = 4500;

export function RevelacaoDoDado({
  revelacao,
  aoFechar,
}: {
  revelacao: Revelacao;
  aoFechar: () => void;
}) {
  const ctxDados3d = useDados3d();
  const pedidos3d = dados3dDaRevelacao(revelacao.dados);
  const usar3d = revelacao.girar && dados3dAtivos() && pedidos3d.length > 0;
  // Sem giro com "Animação dos dados" desligada no Perfil ou "menos movimento" no sistema.
  const girar2d = !usar3d && revelacao.girar && dadosAnimados();

  const [esperando3d, setEsperando3d] = useState(usar3d);
  const [terminou3dLocal, setTerminou3dLocal] = useState(!usar3d);
  const [girando2d, setGirando2d] = useState(girar2d);
  const [sorteado, setSorteado] = useState<number | undefined>(revelacao.total);
  const girando = usar3d ? esperando3d : girando2d;

  const fechar = useRef(aoFechar);
  useEffect(() => {
    fechar.current = aoFechar;
  }, [aoFechar]);

  const esperando3dRef = useRef(esperando3d);
  useEffect(() => {
    esperando3dRef.current = esperando3d;
  }, [esperando3d]);

  // No modo 2D (ou sem animação), toca o som ao revelar; no 3D o motor toca nos impactos.
  useEffect(() => {
    if (!usar3d) tocarSom('dado');
  }, [revelacao.chave, usar3d]);

  // Quando na Mesa (com ProvedorDados3d), dispara os dados 3D no palco e revela o cartão ao assentar.
  useEffect(() => {
    if (!usar3d) return;
    const limite = window.setTimeout(() => {
      setEsperando3d(false);
    }, LIMITE_3D_MS);

    if (ctxDados3d) {
      ctxDados3d.rolarNoPalco({
        chave: revelacao.chave,
        dados: pedidos3d,
        ...(revelacao.secreta && { rotulo: 'Rolagem secreta', secreta: true }),
        aoAssentar: () => {
          setEsperando3d(false);
        },
      });
    }

    return () => {
      window.clearTimeout(limite);
      if (ctxDados3d && esperando3dRef.current) {
        ctxDados3d.cancelarNoPalco(revelacao.chave);
      }
    };
    // `revelacao.chave` identifica uma rolagem única.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revelacao.chave, usar3d, ctxDados3d]);

  // O giro 2D: números ao acaso até parar no total.
  useEffect(() => {
    if (!girar2d) return;
    const teto = Math.max(revelacao.total ?? 0, 6);
    const troca = window.setInterval(() => {
      setSorteado(1 + Math.floor(Math.random() * teto));
    }, 55);
    const fim = window.setTimeout(() => {
      window.clearInterval(troca);
      setSorteado(revelacao.total);
      setGirando2d(false);
    }, GIRO_MS);
    return () => {
      window.clearInterval(troca);
      window.clearTimeout(fim);
    };
  }, [girar2d, revelacao.total]);

  // Some sozinho depois de um tempo, mesmo se o cursor estiver no centro da tela.
  useEffect(() => {
    if (girando) return;
    const t = window.setTimeout(() => {
      fechar.current();
    }, VISIVEL_MS);
    return () => {
      window.clearTimeout(t);
    };
  }, [girando]);

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        fechar.current();
      }
    }
    window.addEventListener('keydown', aoTeclar, { capture: true });
    return () => {
      window.removeEventListener('keydown', aoTeclar, { capture: true });
    };
  }, []);

  const { veredito, dt, secreta } = revelacao;
  const cor = veredito ? COR_DO_VEREDITO[veredito] : null;
  const anuncio = veredito
    ? `${revelacao.titulo}: ${textoDoTotal(revelacao.total)}, ${textoDoVeredito(veredito)}${dt === null || dt === undefined ? '' : ` contra DT ${String(dt)}`}`
    : `${revelacao.titulo}: ${textoDoTotal(revelacao.total)}`;

  const bandejaLocal3d =
    usar3d && !ctxDados3d && !terminou3dLocal ? (
      <BandejaDados3d
        key={`local-${String(revelacao.chave)}`}
        chave={revelacao.chave}
        dados={pedidos3d}
        modo="sobreposicao"
        {...(secreta && { rotulo: 'Rolagem secreta', secreta: true })}
        aoAssentar={() => {
          setEsperando3d(false);
        }}
        aoTerminar={() => {
          setTerminou3dLocal(true);
        }}
      />
    ) : null;

  const mostrarCartao = !usar3d || !esperando3d;

  return createPortal(
    <>
      {bandejaLocal3d}
      {mostrarCartao && (
        <div
          className="revelacao-veu"
          onClick={() => {
            fechar.current();
          }}
        >
          <section
            className={cx('revelacao', !girando && cor, !girando && 'pronta')}
            aria-label="Resultado da rolagem"
          >
            <span className="sr-only" role="status">
              {girando ? '' : anuncio}
            </span>
            {secreta && (
              <span className="revelacao-secreta" aria-hidden="true">
                Rolagem secreta
              </span>
            )}
            <span className="revelacao-titulo" aria-hidden="true">
              {revelacao.titulo}
            </span>
            <span className={cx('revelacao-total', !girando && cor)} aria-hidden="true">
              {textoDoTotal(sorteado)}
            </span>
            {veredito && (
              <span className={cx('revelacao-veredito', cor)} aria-hidden="true">
                {girando ? ' ' : textoDoVeredito(veredito)}
              </span>
            )}
            {dt !== undefined && (
              <span className="revelacao-dt" aria-hidden="true">
                {textoDaDt(dt)}
              </span>
            )}
            <span className={cx('revelacao-dados', girando && 'girando')} aria-hidden="true">
              {revelacao.dados.map((d, i) => (
                <span key={i} className="die">
                  {d.tipo ? (
                    <Die
                      type={d.tipo}
                      value={d.valor}
                      role={d.papel}
                      discarded={Boolean(d.descartado)}
                    />
                  ) : (
                    <b className="revelacao-numero">{girando ? '?' : d.valor}</b>
                  )}
                  {d.rotulo}
                </span>
              ))}
            </span>
            <span className="revelacao-dica" aria-hidden="true">
              Clique ou Esc para fechar
            </span>
          </section>
        </div>
      )}
    </>,
    document.body,
  );
}
