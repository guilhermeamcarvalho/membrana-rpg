// Rolagem secreta de ameaças usando a mesma função `resolverTeste` dos jogadores (#94).
import { useState } from 'react';
import {
  atributoDaPericia,
  DT_PADRAO,
  ESCALA_DT_OP2,
  nomeDaPericia,
  nomeDoAtributo,
  PERICIAS_OP2,
  resolverTeste,
  type Dado,
  type FichaDeAmeaca,
  type PericiaOp2,
  type ResultadoDeTeste,
  type Rng,
} from '@membrana/shared';
import { Button, cx, Die, Icon, Select, textoDoVeredito } from '../../ui/index.ts';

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

/**
 * Rola um teste de ameaça usando exatamente `resolverTeste`, a mesma função dos jogadores.
 * O resultado é estritamente local (em segredo para o mestre).
 */
export function rolarTesteDeAmeaca(
  ficha: FichaDeAmeaca,
  periciaId: PericiaOp2,
  dt: number = DT_PADRAO,
  sorteio: Rng = Math.random,
): ResultadoDeTeste {
  const atributoId = atributoDaPericia(periciaId);
  return resolverTeste(
    {
      atributo: ficha[atributoId],
      pericia: dadoDePericiaDaAmeaca(ficha, periciaId),
      extras: [],
      dt,
      periciaId,
    },
    sorteio,
  );
}

const COR_VEREDITO = {
  sucesso: 'green',
  critico: 'gold',
  falha: 'red',
  falhaCritica: 'red',
  pendente: 'muted',
} as const;

export function RoladorDeAmeaca({ nome, ficha }: { nome: string; ficha: FichaDeAmeaca }) {
  const [periciaId, setPericiaId] = useState<PericiaOp2>('luta');
  const [dt, setDt] = useState<number>(DT_PADRAO);
  const [ultimo, setUltimo] = useState<{
    periciaId: PericiaOp2;
    resultado: ResultadoDeTeste;
  } | null>(null);

  const atributoId = atributoDaPericia(periciaId);
  const dadoAtributo = ficha[atributoId];
  const dadoPericia = dadoDePericiaDaAmeaca(ficha, periciaId);

  function rolar() {
    const resultado = rolarTesteDeAmeaca(ficha, periciaId, dt);
    setUltimo({ periciaId, resultado });
  }

  return (
    <div className="col ameaca-rolador" style={{ gap: 6, marginTop: 8 }}>
      <div className="row wrapx" style={{ gap: 6, alignItems: 'center' }}>
        <Select
          aria-label={`Perícia da ameaça ${nome}`}
          value={periciaId}
          onChange={(e) => {
            setPericiaId(e.target.value as PericiaOp2);
          }}
        >
          {PERICIAS_OP2.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome} ({dadoDePericiaDaAmeaca(ficha, p.id)})
            </option>
          ))}
        </Select>
        <Select
          aria-label={`DT da rolagem de ${nome}`}
          value={String(dt)}
          onChange={(e) => {
            setDt(Number(e.target.value));
          }}
        >
          {ESCALA_DT_OP2.map((item) => (
            <option key={item.dt} value={String(item.dt)}>
              DT {item.dt} · {item.nome}
            </option>
          ))}
        </Select>
        <Button
          size="sm"
          variant="secondary"
          icon={<Icon name="dice" size="sm" />}
          onClick={rolar}
          title={`Rolar ${nomeDaPericia(periciaId)} (${dadoAtributo} + ${dadoPericia}) em segredo`}
        >
          Rolar em segredo
        </Button>
      </div>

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
