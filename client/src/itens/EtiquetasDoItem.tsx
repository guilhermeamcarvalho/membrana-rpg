// As etiquetas de um item nas listas (ficha e mesa): os dados que vieram do Escudo e a estrutura
// (ações, cargas, passivo e maldição, issue 239). Sem nada disso, não mostra nada.
import type { ItemDaFicha } from '@membrana/shared';
import { Tag } from '../ui/index.ts';
import { etiquetasDaEstrutura } from './estrutura.ts';
import './itens.css';

export function EtiquetasDoItem({ item }: { item: ItemDaFicha }) {
  const estrutura = etiquetasDaEstrutura(item);
  const dados = item.dados ?? [];
  if (estrutura.length === 0 && dados.length === 0) return null;
  return (
    <span className="row wrapx item-etiquetas" aria-label={`Ações e efeitos de ${item.nome}`}>
      {estrutura.map((texto) => (
        <Tag key={texto} tone="blue">
          {texto}
        </Tag>
      ))}
      {dados.map((d) => (
        <Tag key={`${d.rotulo}:${d.expressao}`}>
          {d.rotulo} {d.expressao}
        </Tag>
      ))}
    </span>
  );
}
