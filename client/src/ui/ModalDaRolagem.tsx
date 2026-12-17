// O modal de rolagem: nada rola sozinho. Antes de cada rolagem ele conta o que vai ser rolado e
// oferece dois caminhos: digitar os valores dos dados rolados na mão, ou "Rolar", que sorteia aqui e
// trava os valores (sem rolar de novo) até a pessoa conferir e enviar. Na falha crítica de
// um personagem, o envio espera o passo 2: o d8 da tabela e, em Acidente e Frustração, o d4,
// também digitados ou rolados.
//
// Os dados de dano do ataque (Disparo letal) vêm na mesma lista, fora do teste; o d6 da Arma
// Precisa só aparece quando o teste sai crítico, e aí é pedido (ou rolado junto, no Rolar).
//
// O Rolar gira os números por um instante antes de parar, com o estalo do "Som dos dados"; sem
// giro com "Animação dos dados" desligada no Perfil ou "menos movimento" no sistema.
//
// A prévia roda a mesma regra do servidor (resolverTesteInformado), que só confere e aplica: os
// valores, e de onde vieram (`app` ou `mao`), vão no comando.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  atributoDaPericia,
  dadosDoTeste,
  faces,
  nomeDaPericia,
  nomeDoAtributo,
  pedeD4,
  resolverTesteInformado,
  rolar,
  TABELA_FALHA_CRITICA,
  type Dado,
  type DadosInformados,
  type OrigemDosDados,
  type TesteOp2,
} from '@membrana/shared';
import { dados3dAtivos, dadosAnimados, rolagemNoModal3d, tocarSom } from '../app/preferencias.ts';
import { BandejaDados3d, ehTipoDado3d, useDados3d, type PedidoDado3d } from '../dados3d/index.ts';
import { Button } from './Button.tsx';
import { cx } from './cx.ts';
import { Banner, Tag } from './Display.tsx';
import { Input } from './Field.tsx';
import { Icon } from './Icon.tsx';
import { Modal } from './Overlay.tsx';

/** O que cada linha da tabela de falha crítica faz, curto, para caber no botão. */
const RESUMO_DO_D8: Partial<Record<number, string>> = {
  2: 'Físico −1 passo',
  3: 'Mente −1',
  4: 'Emoção −1',
  5: '−d4 PV',
  6: '−d4 PD',
  7: 'um item',
};

export interface DadoDaRolagem {
  tipo: Dado;
  rotulo: string;
  /** `dano`: rolado junto, mas fora do teste; só entra no cálculo do dano. */
  papel: 'atributo' | 'pericia' | 'bonus' | 'dano';
}

/** Um dado de dano rolado junto com o teste (Arma Precisa, Disparo letal). */
export interface DadoDeDanoDaRolagem {
  tipo: Dado;
  origem: string;
  /** Só é pedido se o teste sair crítico (Arma Precisa). */
  soNoCritico?: boolean;
}

/** Os dados de um teste com os nomes que a pessoa vê: "Físico", "Luta", "Ímpeto". */
export function dadosDaRolagem(teste: TesteOp2): DadoDaRolagem[] {
  const pericia = teste.periciaId;
  return dadosDoTeste(teste).map((d) => ({
    tipo: d.tipo,
    papel: d.papel,
    rotulo:
      d.papel === 'atributo'
        ? pericia
          ? nomeDoAtributo(atributoDaPericia(pericia))
          : 'Atributo'
        : d.papel === 'pericia'
          ? pericia
            ? nomeDaPericia(pericia)
            : 'Perícia'
          : (d.origem ?? 'Bônus'),
  }));
}

/** O sorteio do botão Rolar. */
const sortear = () => Math.random();

/** O giro antes de parar, e a troca dos números enquanto gira (o mesmo do pop-up do resultado). */
const GIRO_MS = 650;
const TROCA_MS = 55;
const LIMITE_3D_MS = 4500;

/** Vazio é "não digitado"; o resto é conferido contra as faces do dado. */
function erroDoValor(texto: string, dado: DadoDaRolagem | undefined): string | null {
  if (texto.trim() === '' || !dado) return null;
  const valor = Number(texto);
  const maximo = faces(dado.tipo);
  return Number.isInteger(valor) && valor >= 1 && valor <= maximo
    ? null
    : `O ${dado.tipo} vai de 1 a ${String(maximo)}. Confira o dado de ${dado.rotulo}.`;
}

export interface ModalDaRolagemProps {
  /** Quem rola e o quê: "Clara · Luta". */
  titulo: string;
  /** Para que serve a rolagem: "Ataque com Faca contra o Zumbi; o dano sai da RA." */
  explicacao: ReactNode;
  /** O teste montado como o servidor vai montar (com os d4 do Ímpeto e das habilidades). */
  teste: TesteOp2;
  /** Personagem: a falha crítica pede o d8 da tabela. Ameaça: não. */
  pedeFalhaCritica: boolean;
  /** Dados de dano do ataque: vão em `dano`, fora do teste; os `soNoCritico`, só no crítico. */
  dadosDeDano?: readonly DadoDeDanoDaRolagem[];
  enviando?: boolean;
  /** O servidor recusou: o modal fica aberto com o motivo. */
  erro?: string | null;
  aoEnviar: (dados: DadosInformados) => void;
  /** Fechar ou cancelar: nada é enviado. */
  aoCancelar: () => void;
}

export function ModalDaRolagem({
  titulo,
  explicacao,
  teste,
  pedeFalhaCritica,
  dadosDeDano = [],
  enviando = false,
  erro = null,
  aoEnviar,
  aoCancelar,
}: ModalDaRolagemProps) {
  const idBase = useId();
  const doTeste = dadosDaRolagem(teste);
  // Os dados de dano vêm depois dos do teste, na mesma lista; o teste usa só os primeiros.
  const dados: DadoDaRolagem[] = [
    ...doTeste,
    ...dadosDeDano.map((d) => ({
      tipo: d.tipo,
      papel: 'dano' as const,
      rotulo: `Dano · ${d.origem}`,
    })),
  ];
  const nDoTeste = doTeste.length;
  const [valores, setValores] = useState<string[]>(() => dados.map(() => ''));
  const [origem, setOrigem] = useState<OrigemDosDados>('mao');
  const [d8, setD8] = useState<number | null>(null);
  const [d4, setD4] = useState('');
  const ctxDados3d = useDados3d();
  // Tudo rolado no app: os valores ficam travados esperando o "Enviar resultado".
  const [rolado, setRolado] = useState<DadosInformados | null>(null);
  // Os números que aparecem enquanto os dados giram; nulo parado.
  const [giro, setGiro] = useState<string[] | null>(null);
  const [rolando3d, setRolando3d] = useState<'mapa' | 'bandeja' | null>(null);
  const [bandeja3d, setBandeja3d] = useState<{
    chave: string;
    dados: PedidoDado3d[];
    aoConcluir: () => void;
  } | null>(null);
  const girando = giro !== null || rolando3d !== null;
  const timers = useRef<number[]>([]);
  const seq3d = useRef(0);
  const chaveAtivaNoPalco = useRef<string | null>(null);
  const botaoRolar = useRef<HTMLButtonElement>(null);
  const botaoEnviar = useRef<HTMLButtonElement>(null);

  // O Rolar começa em foco (Enter rola); depois de rolar, o foco vai para o envio (Enter envia).
  useEffect(() => {
    if (girando) return;
    (rolado ? botaoEnviar : botaoRolar).current?.focus();
  }, [rolado, girando]);

  // Fechado no meio do giro: nada fica rodando.
  useEffect(
    () => () => {
      for (const t of timers.current) window.clearTimeout(t);
      if (chaveAtivaNoPalco.current) {
        ctxDados3d?.cancelarNoPalco(chaveAtivaNoPalco.current);
      }
    },
    [ctxDados3d],
  );

  /** Os índices pedidos na lista: os do teste, os de dano e, no crítico, o da Arma Precisa. */
  const pedidos = (critico: boolean) =>
    dados.flatMap((_, i) =>
      i < nDoTeste || !dadosDeDano[i - nDoTeste]?.soNoCritico || critico ? [i] : [],
    );
  const valoresDoTeste = valores.slice(0, nDoTeste);
  const errosDoTeste = valoresDoTeste.map((texto, i) => erroDoValor(texto, dados[i]));
  const testeOk =
    valoresDoTeste.every((t) => t.trim() !== '') && errosDoTeste.every((e) => e === null);
  const resultado = testeOk ? resolverTesteInformado(teste, valoresDoTeste.map(Number)) : null;
  const critico = resultado?.veredito === 'critico';
  const visiveis = pedidos(critico);
  const pedeDanoNoCritico = critico && dadosDeDano.some((d) => d.soNoCritico);

  const erros = valores.map((texto, i) =>
    visiveis.includes(i) ? erroDoValor(texto, dados[i]) : null,
  );
  const erroDosValores = erros.find((e) => e !== null) ?? null;
  const prontos =
    testeOk && visiveis.every((i) => (valores[i] ?? '').trim() !== '') && !erroDosValores;

  /** Os números separados: os do teste em `valores`, os de dano pedidos em `dano`. */
  const separar = (numeros: readonly number[], noCritico: boolean) => {
    const dano = pedidos(noCritico)
      .filter((i) => i >= nDoTeste)
      .map((i) => numeros[i] ?? 0);
    return { valores: numeros.slice(0, nDoTeste), ...(dano.length > 0 && { dano }) };
  };
  const pedeFalha = pedeFalhaCritica && resultado?.veredito === 'falhaCritica';

  const d4Valido = (() => {
    const v = Number(d4);
    return d4.trim() !== '' && Number.isInteger(v) && v >= 1 && v <= 4;
  })();
  const falhaPronta = !pedeFalha || (d8 !== null && (!pedeD4(d8) || d4Valido));
  const ocupado = enviando || girando;
  // Rolados no app, os valores não mudam mais (nem se rola de novo neste modal).
  const travados = origem === 'app';

  /** Os valores digitados (ou rolados e conferidos) com o d8 escolhido. */
  function montar(origemFinal: OrigemDosDados): DadosInformados {
    return {
      ...separar(valores.map(Number), critico),
      origem: origemFinal,
      ...(pedeFalha &&
        d8 !== null && {
          falhaCritica: pedeD4(d8) ? { d8, d4: Number(d4) } : { d8 },
        }),
    };
  }

  function disparar3d(pedidosLista: PedidoDado3d[], sufixo: string, aoFinalizar: () => void) {
    seq3d.current += 1;
    const chave = `${idBase}-${sufixo}-${String(seq3d.current)}`;
    let concluiu = false;
    const concluir = () => {
      if (concluiu) return;
      concluiu = true;
      chaveAtivaNoPalco.current = null;
      setRolando3d(null);
      aoFinalizar();
    };
    timers.current.push(window.setTimeout(concluir, LIMITE_3D_MS));

    if (rolagemNoModal3d() === 'mapa' && ctxDados3d) {
      chaveAtivaNoPalco.current = chave;
      setRolando3d('mapa');
      ctxDados3d.rolarNoPalco({
        chave,
        dados: pedidosLista,
        rotulo: titulo,
        aoAssentar: concluir,
      });
      return;
    }

    setRolando3d('bandeja');
    setBandeja3d({ chave, dados: pedidosLista, aoConcluir: concluir });
  }

  function rolarTudo() {
    const rolados = dados.map((d) => rolar(d.tipo, sortear));
    if (!dadosAnimados()) {
      tocarSom('dado');
      parar(rolados);
      return;
    }

    const r = resolverTesteInformado(teste, rolados.slice(0, nDoTeste));
    const indices = pedidos(r.veredito === 'critico');
    const pedidos3d: PedidoDado3d[] = [];
    for (const i of indices) {
      const d = dados[i];
      if (!d || !ehTipoDado3d(d.tipo)) continue;
      pedidos3d.push({
        tipo: d.tipo,
        valor: rolados[i] ?? 1,
        papel: d.papel,
        ...(i < nDoTeste && r.dados[i]?.descartado ? { descartado: true } : {}),
      });
    }

    if (dados3dAtivos() && pedidos3d.length > 0) {
      disparar3d(pedidos3d, 'teste', () => {
        parar(rolados);
      });
      return;
    }

    tocarSom('dado');
    const sortearOsVistos = () => {
      setGiro(dados.map((d) => String(rolar(d.tipo, sortear))));
    };
    sortearOsVistos();
    const troca = window.setInterval(sortearOsVistos, TROCA_MS);
    const fim = window.setTimeout(() => {
      window.clearInterval(troca);
      setGiro(null);
      parar(rolados);
    }, GIRO_MS);
    timers.current.push(troca, fim);
  }

  /** Os dados param: os valores ficam travados e, sem falha crítica, esperam o envio. */
  function parar(rolados: number[]) {
    setValores(rolados.map(String));
    setOrigem('app');
    setD8(null);
    setD4('');
    const r = resolverTesteInformado(teste, rolados.slice(0, nDoTeste));
    // Na falha crítica, o envio espera o passo 2.
    if (pedeFalhaCritica && r.veredito === 'falhaCritica') return;
    // O d6 da Arma Precisa já foi rolado junto; só vai se o teste saiu crítico.
    setRolado({ ...separar(rolados, r.veredito === 'critico'), origem: 'app' });
  }

  function rolarFalha() {
    const novoD8 = rolar('d8', sortear);
    const novoD4 = rolar('d4', sortear);
    const aplicarFalha = () => {
      setD8(novoD8);
      setD4(pedeD4(novoD8) ? String(novoD4) : '');
      // Tudo veio do app só se os dados do teste também vieram.
      setRolado({
        ...separar(valores.map(Number), false),
        origem,
        falhaCritica: pedeD4(novoD8) ? { d8: novoD8, d4: novoD4 } : { d8: novoD8 },
      });
    };

    if (dados3dAtivos()) {
      const pedidosFalha: PedidoDado3d[] = [
        { tipo: 'd8', valor: novoD8, papel: 'atributo' },
        ...(pedeD4(novoD8)
          ? [{ tipo: 'd4' as const, valor: novoD4, papel: 'bonus' as const }]
          : []),
      ];
      disparar3d(pedidosFalha, 'falha', aplicarFalha);
      return;
    }

    tocarSom('dado');
    aplicarFalha();
  }

  return (
    <Modal
      open
      esmaecido={rolando3d === 'mapa'}
      onClose={() => {
        if (!ocupado) aoCancelar();
      }}
      title={
        <span className="row fisico-titulo">
          <Tag tone="red">Rolagem</Tag>
          {titulo}
        </span>
      }
      closeLabel="Fechar sem rolar"
      footer={
        <>
          <Button variant="ghost" disabled={ocupado} onClick={aoCancelar}>
            Cancelar · nada é enviado
          </Button>
          {rolado ? (
            <Button
              ref={botaoEnviar}
              variant="primary"
              loading={ocupado}
              disabled={ocupado}
              onClick={() => {
                aoEnviar(rolado);
              }}
            >
              Enviar resultado
            </Button>
          ) : (
            <Button
              variant="secondary"
              disabled={ocupado || !prontos || !falhaPronta}
              onClick={() => {
                aoEnviar(montar('mao'));
              }}
            >
              Enviar valores
            </Button>
          )}
          {rolado ? null : pedeFalha ? (
            <Button
              ref={botaoRolar}
              variant="primary"
              loading={ocupado}
              disabled={ocupado}
              onClick={rolarFalha}
            >
              Rolar o d8
            </Button>
          ) : (
            <Button
              ref={botaoRolar}
              variant="primary"
              loading={ocupado}
              disabled={ocupado}
              onClick={rolarTudo}
            >
              Rolar
            </Button>
          )}
        </>
      }
    >
      <p className="fisico-intro">{explicacao}</p>
      <p className="small muted">
        Clique em <b>Rolar</b> e o app sorteia; ou role na mesa e digite o valor de cada dado. Os 3
        maiores somam o total.
      </p>
      <div className="col fisico-painel">
        {bandeja3d && (
          <BandejaDados3d
            key={bandeja3d.chave}
            chave={bandeja3d.chave}
            dados={bandeja3d.dados}
            modo="bandeja"
            aoAssentar={bandeja3d.aoConcluir}
          />
        )}
        <div className="fisico-dados">
          {dados.map((d, i) => {
            if (!visiveis.includes(i)) return null;
            const invalido = erros[i] !== null;
            return (
              <div
                key={i}
                className={cx(
                  'fisico-dado',
                  girando && 'girando',
                  travados && !girando && dadosAnimados() && 'rolado',
                )}
              >
                <span
                  className={cx(
                    'dz lg',
                    d.tipo,
                    d.papel === 'pericia' && 'w',
                    (d.papel === 'bonus' || d.papel === 'dano') && 'y',
                  )}
                  aria-hidden="true"
                >
                  {d.tipo}
                </span>
                <span className="lab">{d.rotulo}</span>
                <Input
                  className={cx('fisico-valor', invalido && 'erro')}
                  inputMode="numeric"
                  maxLength={2}
                  autoComplete="off"
                  disabled={ocupado || travados}
                  aria-label={`Valor do ${d.tipo} de ${d.rotulo}`}
                  aria-invalid={invalido || undefined}
                  aria-describedby={invalido ? `${idBase}-erro` : undefined}
                  value={giro?.[i] ?? valores[i] ?? ''}
                  onChange={(e) => {
                    const novo = [...valores];
                    novo[i] = e.target.value;
                    setValores(novo);
                    setOrigem('mao');
                    setD8(null);
                  }}
                />
              </div>
            );
          })}
        </div>
        {erroDosValores && (
          <span id={`${idBase}-erro`} className="ferr" role="alert">
            <Icon name="alert" size="sm" />
            {erroDosValores}
          </span>
        )}
        <div
          className={cx(
            'fisico-soma',
            resultado?.veredito === 'critico' && 'gold',
            resultado?.veredito === 'falhaCritica' && 'red',
          )}
          role="status"
        >
          {girando ? (
            <>
              <span>Soma dos 3 maiores</span>
              <b>Rolando…</b>
            </>
          ) : resultado ? (
            <>
              <span>
                RA {resultado.ra} · RB {resultado.rb}
                {resultado.veredito === 'critico' && ' · crítico'}
                {resultado.veredito === 'falhaCritica' && ' · falha crítica'}
              </span>
              <b>Total {resultado.total}</b>
            </>
          ) : (
            <>
              <span>Soma dos 3 maiores</span>
              <b>Aguardando os valores</b>
            </>
          )}
        </div>
        {pedeDanoNoCritico && (
          <p className="small" role="note">
            Crítico! A <b>Arma Precisa</b> soma +d6 ao dano:{' '}
            {travados ? 'rolado junto.' : 'role o d6 e digite o valor.'}
          </p>
        )}
        {rolado && (
          <p className="small" role="note">
            Rolou! Confira o resultado e clique em <b>Enviar resultado</b>.
          </p>
        )}
      </div>

      {pedeFalha && (
        <section className="col fisico-falha" aria-labelledby={`${idBase}-falha`}>
          <div className="row between">
            <h3 id={`${idBase}-falha`} className="lab">
              Falha crítica
            </h3>
            <Tag>Passo 2</Tag>
          </div>
          <p className="small muted">
            Todos os dados em 1. Role o d8 da tabela: clique em <b>Rolar o d8</b>, ou role na mesa e
            toque no resultado. Acidente e Frustração pedem também o d4.
          </p>
          <div className="fisico-tabela" role="group" aria-label="Resultado do d8">
            {TABELA_FALHA_CRITICA.map((linha) => {
              const resumo = RESUMO_DO_D8[linha.d8];
              return (
                <button
                  key={linha.d8}
                  type="button"
                  className={cx('fisico-efeito', d8 === linha.d8 && 'on')}
                  aria-pressed={d8 === linha.d8}
                  disabled={ocupado || rolado !== null}
                  aria-label={`${String(linha.d8)}: ${linha.nome}${resumo ? ` · ${resumo}` : ''}`}
                  onClick={() => {
                    setD8(linha.d8);
                  }}
                >
                  <span className="dz d8 fisico-numero" aria-hidden="true">
                    {linha.d8}
                  </span>
                  <span>
                    {linha.nome}
                    {resumo && ` · ${resumo}`}
                  </span>
                </button>
              );
            })}
          </div>
          {d8 !== null && pedeD4(d8) && (
            <div className="row fisico-d4">
              <span className="dz lg d4" aria-hidden="true">
                d4
              </span>
              <label className="grow" htmlFor={`${idBase}-d4`}>
                <b>{TABELA_FALHA_CRITICA[d8 - 1]?.nome}:</b> quanto deu o d4?
              </label>
              <Input
                id={`${idBase}-d4`}
                className="fisico-valor"
                inputMode="numeric"
                maxLength={1}
                autoComplete="off"
                disabled={ocupado || rolado !== null}
                aria-invalid={d4.trim() !== '' && !d4Valido ? true : undefined}
                value={d4}
                onChange={(e) => {
                  setD4(e.target.value);
                }}
              />
            </div>
          )}
        </section>
      )}
      {erro && <Banner tone="err">{erro}</Banner>}
    </Modal>
  );
}
