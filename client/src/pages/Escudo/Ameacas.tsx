// Rolagem secreta de ameaças usando a mesma função `resolverTeste` dos jogadores (#94). Com os
// dados físicos do mestre, ele rola na mão e informa os valores (`resolverTesteInformado`).
import { useState } from 'react';
import {
  atributoDaPericia,
  dadosDoTeste,
  ErroDeRegra,
  nomeDaPericia,
  nomeDoAtributo,
  PERICIAS_OP2,
  resolverTeste,
  resolverTesteInformado,
  type Dado,
  type FichaDeAmeaca,
  type PericiaOp2,
  type ResultadoDeTeste,
  type Rng,
  type TesteOp2,
} from '@membrana/shared';
import { Button, cx, Die, Icon, Input, Select, textoDoVeredito } from '../../ui/index.ts';
import { SeletorDeDt } from '../../mesa/SeletorDeDt.tsx';

type PericiaNaFichaDeAmeaca =
  'acrobacia' | 'luta' | 'pontaria' | 'percepcao' | 'furtividade' | 'vigor' | 'disciplina';

const PERICIAS_DA_AMEACA = new Set<string>([
  'acrobacia',
  'luta',
  'pontaria',
  'percepcao',
  'furtividade',
  'vigor',
  'disciplina',
]);

export function dadoDePericiaDaAmeaca(ficha: FichaDeAmeaca, periciaId: PericiaOp2): Dado {
  if (PERICIAS_DA_AMEACA.has(periciaId)) {
    return ficha[periciaId as PericiaNaFichaDeAmeaca] ?? 'd4';
  }
  return 'd4';
}

/** O teste de uma perícia da ameaça: o dado do atributo e o da perícia, contra a DT. */
export function testeDeAmeaca(
  ficha: FichaDeAmeaca,
  periciaId: PericiaOp2,
  dt: number | null,
): TesteOp2 {
  return {
    atributo: ficha[atributoDaPericia(periciaId)],
    pericia: dadoDePericiaDaAmeaca(ficha, periciaId),
    extras: [],
    dt,
    periciaId,
  };
}

/**
 * Rola um teste de ameaça usando exatamente `resolverTeste`, a mesma função dos jogadores.
 * O resultado é estritamente local (em segredo para o mestre).
 */
export function rolarTesteDeAmeaca(
  ficha: FichaDeAmeaca,
  periciaId: PericiaOp2,
  dt: number,
  sorteio: Rng = Math.random,
): ResultadoDeTeste {
  return resolverTeste(testeDeAmeaca(ficha, periciaId, dt), sorteio);
}

const PAPEL_DO_DADO = { atributo: 'atributo', pericia: 'perícia', bonus: 'bônus' } as const;

const COR_VEREDITO = {
  sucesso: 'green',
  critico: 'gold',
  falha: 'red',
  falhaCritica: 'red',
  pendente: 'muted',
} as const;

export function RoladorDeAmeaca({
  nome,
  ficha,
  fisico = false,
}: {
  nome: string;
  ficha: FichaDeAmeaca;
  /** Os dados físicos do mestre: em vez de rolar, ele informa o que tirou na mão. */
  fisico?: boolean;
}) {
  const [periciaId, setPericiaId] = useState<PericiaOp2>('luta');
  // Começa sem DT: o mestre escolhe antes de rolar (a DT nunca entra sozinha).
  const [dt, setDt] = useState<number | null>(null);
  const semDt = dt === null ? 'Escolha a DT antes de rolar' : undefined;
  const [ultimo, setUltimo] = useState<{
    periciaId: PericiaOp2;
    resultado: ResultadoDeTeste;
  } | null>(null);

  const atributoId = atributoDaPericia(periciaId);
  const dadoAtributo = ficha[atributoId];
  const dadoPericia = dadoDePericiaDaAmeaca(ficha, periciaId);

  const dadosDoTesteAtual = dadosDoTeste(testeDeAmeaca(ficha, periciaId, dt));
  const [valores, setValores] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  function rolar() {
    if (dt === null) return;
    const resultado = rolarTesteDeAmeaca(ficha, periciaId, dt);
    setUltimo({ periciaId, resultado });
  }

  function registrar() {
    if (dt === null) return;
    try {
      const resultado = resolverTesteInformado(
        testeDeAmeaca(ficha, periciaId, dt),
        dadosDoTesteAtual.map((_, i) => Number(valores[i] ?? '')),
      );
      setErro(null);
      setUltimo({ periciaId, resultado });
    } catch (e) {
      if (!(e instanceof ErroDeRegra)) throw e;
      setErro(e.message);
    }
  }

  return (
    <div className="col ameaca-rolador" style={{ gap: 6, marginTop: 8 }}>
      <div className="row wrapx" style={{ gap: 6, alignItems: 'center' }}>
        <Select
          aria-label={`Perícia da ameaça ${nome}`}
          value={periciaId}
          onChange={(e) => {
            setPericiaId(e.target.value as PericiaOp2);
            // Outra perícia, outros dados: os valores informados não valem mais.
            setValores([]);
            setErro(null);
          }}
        >
          {PERICIAS_OP2.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome} ({dadoDePericiaDaAmeaca(ficha, p.id)})
            </option>
          ))}
        </Select>
        <SeletorDeDt valor={dt} aoMudar={setDt} rotulo={`DT da rolagem de ${nome}`} />
        {!fisico && (
          <Button
            size="sm"
            variant="secondary"
            icon={<Icon name="dice" size="sm" />}
            onClick={rolar}
            disabled={dt === null}
            title={
              semDt ??
              `Rolar ${nomeDaPericia(periciaId)} (${dadoAtributo} + ${dadoPericia}) em segredo`
            }
          >
            Rolar em segredo
          </Button>
        )}
      </div>

      {fisico && (
        <div className="row wrapx" style={{ gap: 6, alignItems: 'center' }}>
          {dadosDoTesteAtual.map((d, i) => (
            <Input
              key={`${periciaId}-${String(i)}`}
              className="sm"
              style={{ width: 72 }}
              type="number"
              inputMode="numeric"
              min={1}
              placeholder={d.tipo}
              aria-label={`Valor do ${d.tipo} (${PAPEL_DO_DADO[d.papel]}) de ${nome}`}
              value={valores[i] ?? ''}
              onChange={(e) => {
                const proximos = [...valores];
                proximos[i] = e.target.value;
                setValores(proximos);
                setErro(null);
              }}
            />
          ))}
          <Button
            size="sm"
            variant="secondary"
            onClick={registrar}
            disabled={dt === null}
            title={semDt}
          >
            Registrar em segredo
          </Button>
          {erro && (
            <span className="small red" role="alert">
              {erro}
            </span>
          )}
        </div>
      )}

      {ultimo && (
        <div
          className="row between wrapx"
          role="status"
          aria-label={`Resultado secreto de ${nome}`}
          style={{
            gap: 8,
            padding: '6px 8px',
            borderRadius: 6,
            border: '1px solid var(--line-2)',
            background: 'var(--panel-2)',
          }}
        >
          <div className="row wrapx" style={{ gap: 6, alignItems: 'center' }}>
            <span className="tag gold">Segredo</span>
            <span className="small">
              {nomeDaPericia(ultimo.periciaId)} ·{' '}
              {nomeDoAtributo(atributoDaPericia(ultimo.periciaId))}
            </span>
            {ultimo.resultado.dados.map((d, i) => (
              <Die key={i} type={d.tipo} value={d.valor} role={d.papel} discarded={d.descartado} />
            ))}
          </div>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <b className={cx('small tabular', COR_VEREDITO[ultimo.resultado.veredito])}>
              {ultimo.resultado.total} · {textoDoVeredito(ultimo.resultado.veredito)} (DT{' '}
              {ultimo.resultado.dt})
            </b>
            <Button
              size="sm"
              variant="ghost"
              icon={<Icon name="close" size="sm" />}
              aria-label={`Limpar resultado de ${nome}`}
              onClick={() => {
                setUltimo(null);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
