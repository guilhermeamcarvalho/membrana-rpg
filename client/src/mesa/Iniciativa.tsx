// A iniciativa rolada por cada um, antes do combate começar. Cada jogador rola a do próprio
// personagem: "Rolar online" (o servidor rola Físico + Percepção) ou informa o total dos dados
// físicos. O mestre faz o mesmo pelas ameaças e pelos personagens dele, vê o valor de todos e pode
// começar sem esperar (quem faltou rola online) ou cancelar. O combate começa sozinho quando o
// último valor entra.
import { useState } from 'react';
import {
  MAX_INICIATIVA_INFORMADA,
  MIN_INICIATIVA_INFORMADA,
  type ComandoDaMesa,
  type IniciativaEmAndamento,
  type RespostaDoComando,
  type VagaDeIniciativa,
} from '@membrana/shared';
import { Button, Icon, Input, Modal, Tag, useToast } from '../ui/index.ts';
import { ehMeu } from './Ataque.tsx';

type Enviar = (comando: ComandoDaMesa) => Promise<RespostaDoComando>;

/** As vagas que quem está vendo rola: o mestre, todas; o jogador, as dos personagens dele. */
export function vagasQueRolo(
  iniciativa: IniciativaEmAndamento,
  mestre: boolean,
  meuId: string,
  meuPersonagemId: string | null,
): VagaDeIniciativa[] {
  return mestre
    ? iniciativa.vagas
    : iniciativa.vagas.filter((v) => ehMeu(v.participante, meuId, meuPersonagemId));
}

/** "14 (8 + 6)" online; "9 (dados físicos)" quando informado. */
function textoDaRolagem(vaga: VagaDeIniciativa): string {
  const r = vaga.rolagem;
  if (!r) return '';
  const como = r.dados ? `${String(r.dados[0])} + ${String(r.dados[1])}` : 'dados físicos';
  return `${String(r.total)} (${como})`;
}

function LinhaQueRolo({
  vaga,
  enviar,
  aoRolarOnline,
}: {
  vaga: VagaDeIniciativa;
  enviar: Enviar;
  aoRolarOnline: (vaga: VagaDeIniciativa) => void;
}) {
  const avisos = useToast();
  const [valor, setValor] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Depois de rolar, a linha mostra só o resultado; rolar de novo e corrigir ficam atrás de "Corrigir".
  const [corrigindo, setCorrigindo] = useState(false);
  const { participante: p } = vaga;
  const numero = Number(valor);
  const valido =
    valor.trim() !== '' &&
    Number.isInteger(numero) &&
    numero >= MIN_INICIATIVA_INFORMADA &&
    numero <= MAX_INICIATIVA_INFORMADA;
  const rolou = vaga.rolagem !== null;
  const mostrarAcoes = !rolou || corrigindo;

  async function mandar(comando: ComandoDaMesa) {
    setEnviando(true);
    const r = await enviar(comando);
    setEnviando(false);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Iniciativa recusada', text: r.motivo });
      return;
    }
    setValor('');
    setCorrigindo(false);
  }

  return (
    <li className="col iniciativa-linha">
      <div className="row between" style={{ gap: 8 }}>
        <span className="col" style={{ gap: 2, minWidth: 0 }}>
          <b className="small">{p.nome}</b>
          {vaga.dados && (
            <span className="small muted">
              Físico {vaga.dados[0]} + Percepção {vaga.dados[1]}
            </span>
          )}
        </span>
        <span className="row" style={{ gap: 6 }}>
          {vaga.rolagem ? (
            <Tag tone="green">{textoDaRolagem(vaga)}</Tag>
          ) : (
            <span className="small muted">Falta rolar</span>
          )}
          {rolou && !corrigindo && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Corrigir a iniciativa de ${p.nome}`}
              onClick={() => {
                setCorrigindo(true);
              }}
            >
              Corrigir
            </Button>
          )}
        </span>
      </div>
      {mostrarAcoes && (
        <div className="row wrapx" style={{ gap: 6 }}>
          <Button
            size="sm"
            icon={<Icon name="dice" size="sm" />}
            disabled={enviando}
            aria-label={`Rolar online a iniciativa de ${p.nome}`}
            onClick={() => {
              aoRolarOnline(vaga);
              void mandar({ type: 'combat.rollInitiative', participanteId: p.id });
            }}
          >
            {rolou ? 'Rolar de novo' : 'Rolar online'}
          </Button>
          <form
            className="row"
            style={{ gap: 6 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!valido) return;
              void mandar({ type: 'combat.rollInitiative', participanteId: p.id, valor: numero });
            }}
          >
            <Input
              type="number"
              inputMode="numeric"
              min={MIN_INICIATIVA_INFORMADA}
              max={MAX_INICIATIVA_INFORMADA}
              className="iniciativa-valor"
              aria-label={`Total dos dados físicos de ${p.nome}`}
              placeholder="Total"
              value={valor}
              onChange={(e) => {
                setValor(e.target.value);
              }}
            />
            <Button size="sm" variant="ghost" type="submit" disabled={enviando || !valido}>
              {rolou ? 'Salvar' : 'Informar'}
            </Button>
          </form>
          {corrigindo && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setCorrigindo(false);
                setValor('');
              }}
            >
              Cancelar
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export function JanelaDeIniciativa({
  open,
  onClose,
  iniciativa,
  mestre,
  meuId,
  meuPersonagemId,
  enviar,
  aoRolarOnline,
}: {
  open: boolean;
  onClose: () => void;
  iniciativa: IniciativaEmAndamento;
  mestre: boolean;
  meuId: string;
  meuPersonagemId: string | null;
  enviar: Enviar;
  /** Antes de pedir a rolagem online: quem abre a janela mostra a animação quando o valor chega. */
  aoRolarOnline: (vaga: VagaDeIniciativa) => void;
}) {
  const avisos = useToast();
  const [enviando, setEnviando] = useState(false);
  const minhas = vagasQueRolo(iniciativa, mestre, meuId, meuPersonagemId);
  const outras = iniciativa.vagas.filter((v) => !minhas.includes(v));
  const prontos = iniciativa.vagas.filter((v) => v.pronto).length;
  const total = iniciativa.vagas.length;

  async function mandar(comando: ComandoDaMesa, falha: string) {
    setEnviando(true);
    const r = await enviar(comando);
    setEnviando(false);
    if (!r.ok) avisos.show({ type: 'err', title: falha, text: r.motivo });
  }

  return (
    <Modal open={open} onClose={onClose} title="Rolar iniciativa" closeLabel="Depois">
      <div className="col" style={{ gap: 14 }}>
        <p className="small muted" role="status">
          {prontos} de {total} prontos. Role online ou com os seus dados (Físico + Percepção) e
          informe o total. O combate começa quando todos rolarem.
        </p>

        {minhas.length > 0 && (
          <ul className="col iniciativa-lista" aria-label="Iniciativas que você rola">
            {minhas.map((v) => (
              <LinhaQueRolo
                key={v.participante.id}
                vaga={v}
                enviar={enviar}
                aoRolarOnline={aoRolarOnline}
              />
            ))}
          </ul>
        )}

        {outras.length > 0 && (
          <div className="col" style={{ gap: 6 }}>
            <span className="lab">Os outros</span>
            <ul className="col iniciativa-lista" aria-label="Iniciativa dos outros">
              {outras.map((v) => (
                <li key={v.participante.id} className="row between iniciativa-outro">
                  <span className="small">{v.participante.nome}</span>
                  {v.pronto ? (
                    <span className="small">
                      <Icon name="check" size="sm" /> Rolou
                    </span>
                  ) : (
                    <span className="small muted">Rolando…</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {mestre && (
          <div className="row end wrapx" style={{ gap: 8 }}>
            <Button
              variant="ghost"
              disabled={enviando}
              onClick={() =>
                void mandar({ type: 'combat.cancelInitiative' }, 'Não deu para cancelar')
              }
            >
              Cancelar combate
            </Button>
            <Button
              variant="primary"
              loading={enviando}
              onClick={() =>
                void mandar({ type: 'combat.startNow' }, 'Não deu para começar o combate')
              }
            >
              {prontos === total ? 'Começar' : 'Começar mesmo assim'}
            </Button>
          </div>
        )}
        {mestre && prontos < total && (
          <p className="small muted">
            Começar mesmo assim rola online a iniciativa de quem ainda não rolou.
          </p>
        )}
      </div>
    </Modal>
  );
}
