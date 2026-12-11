// O guia de atalhos da mesa (tecla ? ou o botão de teclado na barra, issue 245): os atalhos por
// seção, em até três colunas, só os que valem para o papel de quem abriu. Cada linha traz a
// descrição à esquerda e as teclas à direita.
import { Fragment } from 'react';
import { Modal } from '../ui/index.ts';
import { colunasDoGuia, type Atalho, type SecaoDeAtalhos } from '../pages/Mesa/atalhos.ts';

export interface GuiaDeAtalhosProps {
  open: boolean;
  onClose: () => void;
  secoes: readonly SecaoDeAtalhos[];
}

export function GuiaDeAtalhos({ open, onClose, secoes }: GuiaDeAtalhosProps) {
  const colunas = colunasDoGuia(secoes);
  return (
    <Modal open={open} onClose={onClose} title="Atalhos do teclado" size="lg">
      <div className="guia-atalhos" data-colunas={colunas.length}>
        {colunas.map((coluna) => (
          <div key={coluna[0]?.titulo} className="guia-coluna">
            {coluna.map((secao) => (
              <section key={secao.titulo} aria-label={secao.titulo} className="guia-secao">
                <h3 className="guia-secao-titulo">{secao.titulo}</h3>
                <dl>
                  {secao.atalhos.map((a) => (
                    <div key={a.descricao} className="guia-atalho">
                      <dt>{a.descricao}</dt>
                      <dd>
                        <Teclas atalho={a} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        ))}
      </div>
    </Modal>
  );
}

function Teclas({ atalho }: { atalho: Atalho }) {
  return (
    <span className="guia-teclas">
      {atalho.combinacoes.map((combinacao, i) => (
        <Fragment key={combinacao.join('+')}>
          {i > 0 && <span className="guia-ou">ou</span>}
          <span className="guia-combinacao">
            {combinacao.map((tecla, j) => (
              <Fragment key={tecla}>
                {j > 0 && (
                  <span className="guia-mais" aria-hidden="true">
                    +
                  </span>
                )}
                <kbd>{tecla}</kbd>
              </Fragment>
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  );
}
