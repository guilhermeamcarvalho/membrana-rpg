// A sessão de jogo no topo da mesa (4.05), junto de quem está na mesa: um controle só. Antes de
// começar, o mestre vê "Começar sessão"; com a sessão aberta, todos veem "● Em sessão · 2 na mesa",
// que abre a lista de quem está conectado e, para o mestre, o "Encerrar sessão". O diário, a linha do
// tempo e o "Desde a última sessão" da Central contam por estas sessões.
import { useState } from 'react';
import type {
  ComandoDaMesa,
  PresencaNaMesa,
  RespostaDoComando,
  SessaoDeJogo,
} from '@membrana/shared';
import { MenuSuspenso } from '../../mesa/MenuSuspenso.tsx';
import { Button, cx, Icon, Modal, useToast } from '../../ui/index.ts';

/** Quem está conectado, para ler no menu da sessão. */
function QuemEstaNaMesa({ online }: { online: readonly PresencaNaMesa[] }) {
  if (online.length === 0)
    return <p className="small muted menu-suspenso-texto">Ninguém conectado.</p>;
  return (
    <ul className="menu-suspenso-online" aria-label="Conectados">
      {online.map((p) => (
        <li key={p.id} className="small">
          <span className="mesa-sessao-ponto" aria-hidden="true" />
          {p.nome}
        </li>
      ))}
    </ul>
  );
}

export function SessaoNoTopo({
  sessao,
  mestre,
  online,
  enviar,
}: {
  sessao: SessaoDeJogo | null;
  mestre: boolean;
  online: readonly PresencaNaMesa[];
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}) {
  const avisos = useToast();
  const [confirmarFim, setConfirmarFim] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function mandar(comando: ComandoDaMesa, erro: string) {
    setEnviando(true);
    try {
      const r = await enviar(comando);
      if (!r.ok) {
        avisos.show({ type: 'err', title: erro, text: r.motivo });
        return false;
      }
      return true;
    } finally {
      setEnviando(false);
    }
  }

  const naMesa = `${String(online.length)} na mesa`;

  if (!mestre || !sessao) {
    if (!sessao && mestre) {
      return (
        <Button
          size="sm"
          className="mesa-sessao"
          icon={<Icon name="play" size="sm" />}
          loading={enviando}
          title={`Abre a sessão: o que acontecer agora conta no diário e na linha do tempo. ${naMesa}.`}
          onClick={() => void mandar({ type: 'session.start' }, 'Não deu para começar a sessão')}
        >
          Começar sessão
        </Button>
      );
    }
    // O jogador: o estado da sessão e quem está na mesa, só para ler.
    return (
      <MenuSuspenso
        rotulo={sessao ? `Sessão ${String(sessao.numero)} · ${naMesa}` : naMesa}
        className={cx('ghost mesa-sessao', sessao && 'ativa')}
        lado="esquerda"
        conteudo={
          <>
            {sessao && <span className="mesa-sessao-ponto" aria-hidden="true" />}
            {sessao ? `Em sessão · ${naMesa}` : naMesa}
          </>
        }
        {...(sessao && { titulo: `Sessão ${String(sessao.numero)}` })}
        antes={<QuemEstaNaMesa online={online} />}
      />
    );
  }

  return (
    <>
      <MenuSuspenso
        rotulo={`Sessão ${String(sessao.numero)} · ${naMesa}`}
        className="ghost mesa-sessao ativa"
        lado="esquerda"
        conteudo={
          <>
            <span className="mesa-sessao-ponto" aria-hidden="true" />
            Em sessão · {naMesa}
          </>
        }
        titulo={`Sessão ${String(sessao.numero)}`}
        antes={<QuemEstaNaMesa online={online} />}
        itens={[
          { tipo: 'separador' },
          {
            rotulo: 'Encerrar sessão',
            icone: 'flag',
            perigo: true,
            aoEscolher: () => {
              setConfirmarFim(true);
            },
          },
        ]}
      />
      <Modal
        open={confirmarFim}
        onClose={() => {
          setConfirmarFim(false);
        }}
        title={`Encerrar a sessão ${String(sessao.numero)}`}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setConfirmarFim(false);
              }}
            >
              Continuar jogando
            </Button>
            <Button
              variant="primary"
              loading={enviando}
              onClick={() =>
                void mandar({ type: 'session.end' }, 'Não deu para encerrar a sessão').then(
                  (ok) => {
                    if (ok) setConfirmarFim(false);
                  },
                )
              }
            >
              Encerrar sessão
            </Button>
          </>
        }
      >
        <p>
          O que aconteceu desde que a sessão começou vira a sessão {sessao.numero} no diário e na
          linha do tempo do caso, e o resumo aparece na Central de todos. Depois, escreva e publique
          o resumo no Diário do dossiê.
        </p>
      </Modal>
    </>
  );
}
