// Prévia do ponto de interesse no formato do livro (RF-63, issue 216): cabeçalho com nome e descrição,
// quadro de perícias por DT e a descrição contextual do mestre (Cap. 4, "O ponto de interesse").
// Recebe o rascunho do editor, então acompanha cada tecla antes mesmo de salvar.
import {
  ehDesafioTranca,
  PERICIAS_OP2,
  type DesafioDoPoi,
  type InformacaoDoPoi,
  type PericiaDoPoi,
} from '@membrana/shared';
import { Button, Icon, useToast } from '../ui/index.ts';

const rotuloPericia = (id: string) => PERICIAS_OP2.find((p) => p.id === id)?.nome ?? id;

export interface DadosDaPrevia {
  numero: number;
  nome: string;
  sala: string | null;
  descricao: string;
  contextoMestre: string;
  pericias: readonly PericiaDoPoi[];
  informacoes: readonly InformacaoDoPoi[];
  desafio: DesafioDoPoi | undefined;
}

interface LinhaDoQuadro {
  periciaId: string;
  infos: { id: string; nivel: number; texto: string }[];
}

/** As perícias do ponto com as informações de cada uma, da menor DT para a maior. */
function quadroDePericias(dados: DadosDaPrevia): LinhaDoQuadro[] {
  // Uma informação de perícia que não está na lista também entra: o livro mostra tudo o que o ponto guarda.
  const ids = [...dados.pericias.map((p) => p.periciaId)];
  for (const info of dados.informacoes) if (!ids.includes(info.periciaId)) ids.push(info.periciaId);
  return ids.map((periciaId) => ({
    periciaId,
    infos: dados.informacoes
      .filter((i) => i.periciaId === periciaId && i.texto.trim())
      .sort((a, b) => a.nivel - b.nivel)
      .map((i) => ({ id: i.id, nivel: i.nivel, texto: i.texto.trim() })),
  }));
}

/** A linha do desafio, ou null quando o ponto não tem nenhum. */
function textoDoDesafio(desafio: DesafioDoPoi | undefined): string | null {
  if (!desafio) return null;
  if (ehDesafioTranca(desafio)) {
    const t = desafio.tranca;
    const partes = [
      `Destrancar ${String(t.dados.quantidade)}d${String(t.dados.faces)}`,
      `${String(t.tentativasMaximas)} ${t.tentativasMaximas === 1 ? 'tentativa' : 'tentativas'}`,
      `Arrombar DT ${String(t.arrombar.dt)}, ${String(t.arrombar.pa)} PA`,
    ];
    const extra = desafio.descricao?.trim();
    return `${partes.join(' · ')}${extra ? `. ${extra}` : ''}`;
  }
  const dt = desafio.dt === undefined ? '' : ` (DT ${String(desafio.dt)})`;
  return `${desafio.tipo}${dt}: ${desafio.descricao.trim()}`;
}

function tituloDoDesafio(desafio: DesafioDoPoi | undefined): string {
  return desafio && ehDesafioTranca(desafio) ? 'Tranca' : 'Desafio';
}

/** O ponto em texto corrido, para colar no roteiro ou imprimir. */
export function textoDaPrevia(dados: DadosDaPrevia): string {
  const linhas: string[] = [];
  const nome = dados.nome.trim() || 'Ponto sem nome';
  linhas.push(`${String(dados.numero)}. ${nome}${dados.sala ? ` (${dados.sala})` : ''}`);
  if (dados.descricao.trim()) linhas.push('', dados.descricao.trim());
  const quadro = quadroDePericias(dados);
  if (quadro.length > 0) {
    linhas.push('', 'Perícias');
    for (const { periciaId, infos } of quadro) {
      if (infos.length === 0) {
        linhas.push(`- ${rotuloPericia(periciaId)}: nada a descobrir`);
        continue;
      }
      for (const info of infos) {
        linhas.push(`- ${rotuloPericia(periciaId)} DT ${String(info.nivel)}: ${info.texto}`);
      }
    }
  }
  const desafio = textoDoDesafio(dados.desafio);
  if (desafio) linhas.push('', `${tituloDoDesafio(dados.desafio)}: ${desafio}`);
  if (dados.contextoMestre.trim()) {
    linhas.push('', 'Só para o mestre', dados.contextoMestre.trim());
  }
  return linhas.join('\n');
}

export function PreviaDoPoi({ dados }: { dados: DadosDaPrevia }) {
  const avisos = useToast();
  const quadro = quadroDePericias(dados);
  const desafio = textoDoDesafio(dados.desafio);
  const descricao = dados.descricao.trim();
  const contexto = dados.contextoMestre.trim();

  async function copiar() {
    try {
      await navigator.clipboard.writeText(textoDaPrevia(dados));
      avisos.show({ type: 'ok', title: 'Ponto copiado', text: 'Cole no seu roteiro da sessão.' });
    } catch {
      avisos.show({
        type: 'err',
        title: 'Não deu para copiar',
        text: 'Selecione o texto da prévia.',
      });
    }
  }

  return (
    <section className="previa-poi" aria-label="Prévia do ponto no formato do livro">
      <header className="previa-poi-cabeca">
        <div className="row between" style={{ gap: 8, alignItems: 'baseline' }}>
          <h3 className="previa-poi-nome">
            <span className="previa-poi-numero">{dados.numero}</span>{' '}
            {dados.nome.trim() || 'Ponto sem nome'}
          </h3>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="copy" size="sm" />}
            onClick={() => void copiar()}
          >
            Copiar texto
          </Button>
        </div>
        {dados.sala && <span className="previa-poi-sala">{dados.sala}</span>}
        {descricao && <p className="previa-poi-descricao">{descricao}</p>}
      </header>

      {quadro.length > 0 && (
        <table className="previa-poi-quadro">
          <caption>Perícias</caption>
          <thead>
            <tr>
              <th scope="col">Perícia</th>
              <th scope="col" className="previa-poi-dt">
                DT
              </th>
              <th scope="col">Informação</th>
            </tr>
          </thead>
          <tbody>
            {quadro.map(({ periciaId, infos }) =>
              infos.length === 0 ? (
                <tr key={periciaId}>
                  <th scope="row">{rotuloPericia(periciaId)}</th>
                  <td className="previa-poi-dt">–</td>
                  <td className="previa-poi-nada">Nada a descobrir</td>
                </tr>
              ) : (
                infos.map((info, idx) => (
                  <tr key={info.id}>
                    {idx === 0 && (
                      <th scope="row" rowSpan={infos.length}>
                        {rotuloPericia(periciaId)}
                      </th>
                    )}
                    <td className="previa-poi-dt">{info.nivel}</td>
                    <td>{info.texto}</td>
                  </tr>
                ))
              ),
            )}
          </tbody>
        </table>
      )}

      {desafio && (
        <p className="previa-poi-desafio">
          <b>{tituloDoDesafio(dados.desafio)}.</b> {desafio}
        </p>
      )}

      {contexto && (
        <div className="previa-poi-contexto">
          <span className="previa-poi-rotulo">Só para o mestre</span>
          <p>{contexto}</p>
        </div>
      )}
    </section>
  );
}
