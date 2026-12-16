// A ajuda vem da perícia de quem ajuda (Cap. 4): "em que você tenha pelo menos d6. Quem recebe a
// ajuda sobe 1 passo no teste (sua perícia d6 ou d8) ou 2 passos (d10 ou d12). Várias ajudas no
// mesmo teste não se somam; vale a melhor." Quem tem d4 não ajuda, então não há opção para isso.
import type { PassosDaAjuda } from '@membrana/shared';
import { Select } from '../ui/index.ts';

export interface SeletorDeAjudaProps {
  /** Os passos da melhor ajuda; nulo sem ajuda. */
  valor: PassosDaAjuda | null;
  aoMudar: (ajuda: PassosDaAjuda | null) => void;
  className?: string;
}

export function SeletorDeAjuda({ valor, aoMudar, className }: SeletorDeAjudaProps) {
  return (
    <Select
      aria-label="Ajuda"
      className={className}
      value={valor === null ? '' : String(valor)}
      onChange={(e) => {
        aoMudar(e.target.value === '2' ? 2 : e.target.value === '1' ? 1 : null);
      }}
    >
      <option value="">Sem ajuda</option>
      <option value="1">Ajuda +1 passo (quem ajuda tem d6 ou d8)</option>
      <option value="2">Ajuda +2 passos (quem ajuda tem d10 ou d12)</option>
    </Select>
  );
}
