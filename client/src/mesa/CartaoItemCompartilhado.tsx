// Cartão estruturado de um item compartilhado no chat e no registro da mesa (issue 242).
import { acoesUsaveis, textoDosDadosDoItem, type ItemDaFicha } from '@membrana/shared';
import { botaoDaAcao, etiquetasDoPassivo } from '../itens/estrutura.ts';
import { Tag } from '../ui/index.ts';
import '../itens/itens.css';

export function CartaoItemCompartilhado({ item }: { item: ItemDaFicha }) {
  const passivos = etiquetasDoPassivo(item.passivo);
  const acoes = acoesUsaveis(item).map((acao) => {
    const { rotulo, detalhe } = botaoDaAcao(acao);
    return detalhe ? `${rotulo} (${detalhe})` : rotulo;
  });
  const dados = item.dados?.length ? textoDosDadosDoItem(item.dados) : '';
  const cargas = item.cargas;

  return (
    <div className="item-compartilhado" role="group" aria-label={`Item: ${item.nome}`}>
      <div className="item-compartilhado-topo">
        <span className="item-cartao-nome">{item.nome}</span>
        {item.categoria && <Tag tone="gold">{item.categoria}</Tag>}
        {cargas && (
          <span className="item-cartao-meta">
            {cargas.atual}/{cargas.maxima} {cargas.maxima === 1 ? 'carga' : 'cargas'}
          </span>
        )}
        <span className="item-cartao-meta">{item.espacos} esp.</span>
      </div>

      {item.descricao && <p className="small muted">{item.descricao}</p>}

      {(passivos.length > 0 || item.maldicao) && (
        <span className="row wrapx item-etiquetas">
          {passivos.map((t) => (
            <Tag key={t} tone="blue">
              {t}
            </Tag>
          ))}
          {item.maldicao && <Tag tone="red">Amaldiçoado</Tag>}
        </span>
      )}

      {acoes.length > 0 && (
        <div className="item-compartilhado-acoes small">
          <span className="muted">Ações:</span> {acoes.join(' · ')}
        </div>
      )}

      {dados && <p className="small muted">{dados}</p>}

      {item.maldicao && <p className="small muted">Maldição: {item.maldicao.descricao}</p>}
    </div>
  );
}
