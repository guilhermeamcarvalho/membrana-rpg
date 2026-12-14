// A DT nunca é automática: num teste rolado sem ela (veredito pendente), o mestre a define aqui,
// depois de ver o total. O veredito sai do total contra a DT, e as consequências vão para a ficha.
import { useId, useState, type SyntheticEvent } from 'react';
import { Button, Input } from '../ui/index.ts';

export interface DefinirDtProps {
  /** Manda a DT; devolve o motivo se não deu. */
  aoDefinir: (dt: number) => Promise<{ ok: true } | { ok: false; motivo: string }>;
  /** O nome do campo, visível: "DT do teste" (sozinho) ou "Outra DT" (ao lado da escala). */
  rotulo?: string;
}

export function DefinirDt({ aoDefinir, rotulo = 'DT do teste' }: DefinirDtProps) {
  const id = useId();
  const [dt, setDt] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const valor = Number(dt);
  const valida = dt.trim() !== '' && Number.isInteger(valor) && valor >= 1 && valor <= 99;

  async function definir(e: SyntheticEvent) {
    e.preventDefault();
    if (!valida || enviando) return;
    setEnviando(true);
    setErro(null);
    const r = await aoDefinir(valor);
    setEnviando(false);
    if (!r.ok) setErro(r.motivo);
  }

  return (
    <form className="row definir-dt" onSubmit={(e) => void definir(e)}>
      <label className="small muted" htmlFor={id}>
        {rotulo}
      </label>
      <Input
        id={id}
        className="sm definir-dt-campo"
        type="number"
        inputMode="numeric"
        min={1}
        max={99}
        placeholder="DT"
        value={dt}
        aria-invalid={erro ? true : undefined}
        onChange={(e) => {
          setDt(e.target.value);
          setErro(null);
        }}
      />
      <Button type="submit" size="sm" disabled={!valida} loading={enviando}>
        Definir DT
      </Button>
      {erro && (
        <span className="small red" role="alert">
          {erro}
        </span>
      )}
    </form>
  );
}
