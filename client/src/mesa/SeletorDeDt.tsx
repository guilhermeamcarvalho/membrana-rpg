// A DT é sempre do mestre (livro: "o mestre diz qual atributo e qual perícia usar [...] e define a
// DT"). O seletor começa vazio, em "Escolha a DT": nada de DT que entra sozinha. As opções são a
// escala do livro (4 Trivial … 7 Padrão … 16 Quase impossível), só como ajuda para escolher.
import { ESCALA_DT_OP2 } from '@membrana/shared';
import { Select } from '../ui/index.ts';

export interface SeletorDeDtProps {
  /** A DT escolhida; nula enquanto o mestre não escolher. */
  valor: number | null;
  aoMudar: (dt: number) => void;
  /** O nome lido pelo leitor de tela, como "DT do teste em grupo". */
  rotulo?: string;
  id?: string;
  className?: string;
}

export function SeletorDeDt({ valor, aoMudar, rotulo, id, className }: SeletorDeDtProps) {
  return (
    <Select
      {...(id !== undefined && { id })}
      {...(rotulo !== undefined && { 'aria-label': rotulo })}
      className={className}
      value={valor === null ? '' : String(valor)}
      onChange={(e) => {
        if (e.target.value) aoMudar(Number(e.target.value));
      }}
    >
      <option value="" disabled>
        Escolha a DT
      </option>
      {ESCALA_DT_OP2.map((item) => (
        <option key={item.dt} value={String(item.dt)}>
          DT {item.dt} · {item.nome}
        </option>
      ))}
    </Select>
  );
}
