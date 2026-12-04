// Diário do caso (4.05): uma entrada por sessão (as que o mestre abre e encerra na mesa). Cada
// pessoa tem a própria anotação, que só ela vê; o mestre escreve o resumo e publica para o grupo.
// Cada campo salva sozinho ao sair dele, e recarregar mantém o texto.
import { useState } from 'react';
import type { RespostaDoDiario, SessaoNoDiario } from '@membrana/shared';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import { hora, quandoCurto } from '../../casos/formatos.ts';
import {
  Async,
  Button,
  EmptyState,
  Icon,
  Paginacao,
  Skeleton,
  Tag,
  Textarea,
  useCarga,
  useToast,
  type UsoDaCarga,
} from '../../ui/index.ts';

function periodo(sessao: SessaoNoDiario): string {
  const inicio = quandoCurto(sessao.iniciadaEm);
  if (!sessao.encerradaEm) return `${inicio} · em andamento`;
  return `${inicio} até ${hora(new Date(sessao.encerradaEm))}`;
}

/**
 * Um texto que salva sozinho quando a pessoa sai do campo (e só se mudou). Mostra quando salvou;
 * se falhar, avisa e mantém o que foi escrito, para tentar de novo.
 */
function CampoQueSalva({
  rotulo,
  inicial,
  placeholder,
  salvar,
}: {
  rotulo: string;
  inicial: string;
  placeholder: string;
  salvar: (texto: string) => Promise<string>;
}) {
  const avisos = useToast();
  const [texto, setTexto] = useState(inicial);
  const [salvo, setSalvo] = useState(inicial);
  const [situacao, setSituacao] = useState<string | null>(null);

  async function aoSair() {
    if (texto === salvo) return;
    setSituacao('Salvando…');
    try {
      const em = await salvar(texto);
      setSalvo(texto);
      setSituacao(`Salvo às ${hora(new Date(em))}`);
    } catch (erro) {
      setSituacao('Não salvou');
      avisos.show({
        type: 'err',
        title: 'Não deu para salvar o diário',
        text: erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.',
      });
    }
  }

  return (
    <label className="col diario-campo">
      <span className="row between">
        <span className="lab">{rotulo}</span>
        {situacao && (
          <span className="small muted" role="status">
            {situacao}
          </span>
        )}
      </span>
      <Textarea
        value={texto}
        placeholder={placeholder}
        rows={4}
        onChange={(e) => {
          setTexto(e.target.value);
        }}
        onBlur={() => void aoSair()}
      />
    </label>
  );
}

function EntradaDaSessao({
  campanhaId,
  sessao,
  mestre,
  uso,
}: {
  campanhaId: string;
  sessao: SessaoNoDiario;
  mestre: boolean;
  uso: UsoDaCarga<RespostaDoDiario>;
}) {
  const avisos = useToast();
  const [publicando, setPublicando] = useState(false);
  const base = `/api/campanhas/${encodeURIComponent(campanhaId)}/diario/${String(sessao.numero)}`;
  const gravar = (parte: 'nota' | 'resumo') => async (texto: string) => {
    const r = await pedir<{ texto: string; atualizadoEm: string }>(`${base}/${parte}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ texto }),
    });
    uso.mudar((d) => ({
      ...d,
      sessoes: d.sessoes.map((s) =>
        s.numero !== sessao.numero
          ? s
          : parte === 'nota'
            ? { ...s, minhaNota: { texto: r.texto, atualizadoEm: r.atualizadoEm } }
            : {
                ...s,
                resumo: {
                  texto: r.texto,
                  publicadoEm: s.resumo?.publicadoEm ?? null,
                  atualizadoEm: r.atualizadoEm,
                },
              },
      ),
    }));
    return r.atualizadoEm;
  };

  async function publicar(publicado: boolean) {
    setPublicando(true);
    try {
      const r = await pedir<{ publicadoEm: string | null }>(`${base}/publicar`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ publicado }),
      });
      uso.mudar((d) => ({
        ...d,
        sessoes: d.sessoes.map((s) =>
          s.numero === sessao.numero && s.resumo
            ? { ...s, resumo: { ...s.resumo, publicadoEm: r.publicadoEm } }
            : s,
        ),
      }));
      avisos.show({
        type: 'ok',
        title: publicado ? 'Resumo publicado' : 'Resumo recolhido',
        text: publicado ? 'O grupo já pode ler no diário e na Central.' : 'Só você vê agora.',
      });
    } catch (erro) {
      avisos.show({
        type: 'err',
        title: 'Não deu para publicar',
        text: erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.',
      });
    } finally {
      setPublicando(false);
    }
  }

  const publicado = sessao.resumo?.publicadoEm ?? null;
  return (
    <article className="col diario-sessao" aria-labelledby={`diario-${String(sessao.numero)}`}>
      <header className="row between wrapx">
        <h3 id={`diario-${String(sessao.numero)}`} className="h3">
          Sessão {sessao.numero}
        </h3>
        <span className="small muted">{periodo(sessao)}</span>
      </header>

      {mestre ? (
        <div className="col diario-resumo-mestre">
          <CampoQueSalva
            rotulo="Resumo da sessão (para o grupo)"
            inicial={sessao.resumo?.texto ?? ''}
            placeholder="O que o grupo descobriu, quem encontrou, onde a história parou."
            salvar={gravar('resumo')}
          />
          <div className="row wrapx" style={{ gap: 8, alignItems: 'center' }}>
            {publicado ? (
              <>
                <Tag tone="green">Publicado {quandoCurto(publicado)}</Tag>
                <Button
                  size="sm"
                  variant="ghost"
                  loading={publicando}
                  onClick={() => void publicar(false)}
                >
                  Recolher
                </Button>
              </>
            ) : (
              <>
                <Tag>Rascunho: só você vê</Tag>
                <Button
                  size="sm"
                  variant="primary"
                  loading={publicando}
                  onClick={() => void publicar(true)}
                >
                  Publicar para o grupo
                </Button>
              </>
            )}
          </div>
        </div>
      ) : sessao.resumo ? (
        <div className="col" style={{ gap: 6 }}>
          <span className="lab">Resumo do mestre</span>
          <p className="note type diario-resumo">{sessao.resumo.texto}</p>
        </div>
      ) : (
        <p className="small muted">O mestre ainda não publicou o resumo desta sessão.</p>
      )}

      <CampoQueSalva
        rotulo="Sua anotação (só você vê)"
        inicial={sessao.minhaNota?.texto ?? ''}
        placeholder="Suspeitas, nomes, o que você quer lembrar na próxima."
        salvar={gravar('nota')}
      />
    </article>
  );
}

export function Diario({ campanhaId, mestre }: { campanhaId: string; mestre: boolean }) {
  const url = `/api/campanhas/${encodeURIComponent(campanhaId)}/diario`;
  const [pagina, setPagina] = useState(1);
  // A página vai depois do "#": enquanto a próxima carrega, a atual continua na tela.
  const uso = useCarga(`${url}#${String(pagina)}`, (signal) =>
    pedir<RespostaDoDiario>(`${url}?pagina=${String(pagina)}`, { signal }),
  );
  return (
    <Async
      uso={uso}
      falha="O diário não carregou."
      esqueleto={
        <div className="col">
          <Skeleton variant="h" width="30%" />
          <Skeleton />
          <Skeleton width="70%" />
        </div>
      }
      vazio={{
        se: (d) => d.sessoes.length === 0,
        mostrar: (
          <EmptyState icon={<Icon name="book" size="xl" />} title="Nenhuma sessão ainda">
            {mestre
              ? 'Na mesa, use “Começar sessão” no topo. Cada sessão ganha uma entrada aqui.'
              : 'Quando o mestre começar a primeira sessão na mesa, a entrada dela aparece aqui.'}
          </EmptyState>
        ),
      }}
    >
      {(d) => (
        <div className="col diario">
          {d.sessoes.map((s) => (
            <EntradaDaSessao
              key={s.numero}
              campanhaId={campanhaId}
              sessao={s}
              mestre={mestre}
              uso={uso}
            />
          ))}
          <Paginacao
            pagina={d.pagina}
            rotulo="Páginas do diário"
            carregando={d.pagina.pagina !== pagina}
            aoMudar={setPagina}
          />
        </div>
      )}
    </Async>
  );
}
