// A configuração de uma tranca (Cap. 4, p. 26): o modelo pronto e os números (dados da senha,
// tentativas, DT e PA do arrombar). Usada pelo ponto de interesse e pela passagem entre cenas.
import { useState } from 'react';
import {
  FACES_DA_TRANCA,
  OBSTACULOS_OP2,
  type ConfigDaTranca,
  type FacesDaTranca,
} from '@membrana/shared';
import { Field, Input, Select } from '../ui/index.ts';
import '../pages/Escudo/escudo.css';

export const configDoObstaculo = (o: (typeof OBSTACULOS_OP2)[number]): ConfigDaTranca => ({
  dados: { quantidade: o.quantidade, faces: o.faces },
  tentativasMaximas: o.tentativasMaximas,
  arrombar: { dt: o.arrombarDt, pa: o.pa },
});

export function indiceDoObstaculo(c: ConfigDaTranca): string {
  const idx = OBSTACULOS_OP2.findIndex(
    (o) =>
      o.quantidade === c.dados.quantidade &&
      o.faces === c.dados.faces &&
      o.tentativasMaximas === c.tentativasMaximas &&
      o.arrombarDt === c.arrombar.dt &&
      o.pa === c.arrombar.pa,
  );
  return idx >= 0 ? String(idx) : 'personalizada';
}

function inteiroNoLimite(texto: string, min: number, max: number, atual: number): number {
  const n = Number.parseInt(texto, 10);
  if (!Number.isFinite(n)) return atual;
  return Math.min(max, Math.max(min, n));
}

export function CamposDaTranca({
  config,
  aoSalvar,
}: {
  config: ConfigDaTranca;
  aoSalvar: (nova: ConfigDaTranca) => void;
}) {
  const [quantidade, setQuantidade] = useState(String(config.dados.quantidade));
  const [tentativas, setTentativas] = useState(String(config.tentativasMaximas));
  const [dt, setDt] = useState(String(config.arrombar.dt));
  const [pa, setPa] = useState(String(config.arrombar.pa));

  function confirmar() {
    const q = inteiroNoLimite(quantidade, 1, 6, config.dados.quantidade);
    const t = inteiroNoLimite(tentativas, 1, 30, config.tentativasMaximas);
    const d = inteiroNoLimite(dt, 1, 30, config.arrombar.dt);
    const p = inteiroNoLimite(pa, 1, 100, config.arrombar.pa);
    setQuantidade(String(q));
    setTentativas(String(t));
    setDt(String(d));
    setPa(String(p));
    if (
      q === config.dados.quantidade &&
      t === config.tentativasMaximas &&
      d === config.arrombar.dt &&
      p === config.arrombar.pa
    ) {
      return;
    }
    aoSalvar({
      dados: { quantidade: q, faces: config.dados.faces },
      tentativasMaximas: t,
      arrombar: { dt: d, pa: p },
    });
  }

  return (
    <div className="escudo-tranca-grade">
      <Field label="Quantidade">
        <Input
          type="number"
          min={1}
          max={6}
          value={quantidade}
          onChange={(e) => {
            setQuantidade(e.target.value);
          }}
          onBlur={confirmar}
        />
      </Field>
      <Field label="Dado">
        <Select
          aria-label="Dado da senha"
          value={String(config.dados.faces)}
          onChange={(e) => {
            const faces = Number(e.target.value) as FacesDaTranca;
            if (!FACES_DA_TRANCA.includes(faces)) return;
            aoSalvar({ ...config, dados: { ...config.dados, faces } });
          }}
        >
          {FACES_DA_TRANCA.map((f) => (
            <option key={f} value={String(f)}>
              d{f}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Tentativas">
        <Input
          type="number"
          min={1}
          max={30}
          value={tentativas}
          onChange={(e) => {
            setTentativas(e.target.value);
          }}
          onBlur={confirmar}
        />
      </Field>
      <Field label="DT arrombar">
        <Input
          type="number"
          min={1}
          max={30}
          value={dt}
          onChange={(e) => {
            setDt(e.target.value);
          }}
          onBlur={confirmar}
        />
      </Field>
      <Field label="PA arrombar">
        <Input
          type="number"
          min={1}
          max={100}
          value={pa}
          onChange={(e) => {
            setPa(e.target.value);
          }}
          onBlur={confirmar}
        />
      </Field>
    </div>
  );
}
