// Aviso interativo de maldições pendentes na mesa (Lente da verdade, Faca sedenta — issue 241):
// oferece o teste de resistência (ao usar) ou o desconto rápido de PD e dispensar do mestre.
import { useState } from 'react';
import {
  nomeDaPericia,
  type ComandoDaMesa,
  type RespostaDoComando,
  type UsoDeItem,
} from '@membrana/shared';
import { Button, Icon, Tag, useToast } from '../ui/index.ts';

type Enviar = (comando: ComandoDaMesa) => Promise<RespostaDoComando>;

export function AcoesDaMaldicao({
  uso,
  mestre,
  ocupado,
  enviar,
}: {
  uso: UsoDeItem;
  mestre: boolean;
  ocupado: boolean;
  enviar: (comando: ComandoDaMesa, falha: string) => void;
}) {
  const m = uso.maldicao;
  if (!m || m.estado !== 'pendente') return null;
  const dano = m.danoPd ?? 1;
  return (
    <div className="row wrapx cartao-ataque-acoes">
      {m.periciaId && m.dt !== undefined && (
        <Button
          size="sm"
          variant="primary"
          disabled={ocupado}
          onClick={() => {
            enviar(
              { type: 'item.resolveCurse', usoId: uso.id, acao: 'testar' },
              'Não deu para testar a maldição',
            );
          }}
        >
          {`Testar ${nomeDaPericia(m.periciaId)} DT ${String(m.dt)}`}
        </Button>
      )}
      <Button
        size="sm"
        variant={m.periciaId ? 'secondary' : 'primary'}
        disabled={ocupado}
        onClick={() => {
          enviar(
            { type: 'item.resolveCurse', usoId: uso.id, acao: 'aplicar' },
            'Não deu para cobrar o PD',
          );
        }}
      >
        {`−${String(dano)} PD`}
      </Button>
      {mestre && (
        <Button
          size="sm"
          variant="ghost"
          disabled={ocupado}
          onClick={() => {
            enviar(
              { type: 'item.resolveCurse', usoId: uso.id, acao: 'dispensar' },
              'Não deu para dispensar a maldição',
            );
          }}
        >
          Dispensar
        </Button>
      )}
    </div>
  );
}

export function CartaoMaldicoes({
  usos,
  mestre,
  meuPersonagemId,
  enviar,
}: {
  usos: readonly UsoDeItem[];
  mestre: boolean;
  meuPersonagemId: string | null;
  enviar: Enviar;
}) {
  const avisos = useToast();
  const [ocupado, setOcupado] = useState(false);
  const pendentes = usos.filter(
    (u) => u.maldicao?.estado === 'pendente' && (mestre || u.personagemId === meuPersonagemId),
  );
  if (pendentes.length === 0) return null;

  function mandar(comando: ComandoDaMesa, falha: string) {
    setOcupado(true);
    void enviar(comando).then((r) => {
      setOcupado(false);
      if (!r.ok) avisos.show({ type: 'err', title: falha, text: r.motivo });
    });
  }

  return (
    <section className="result cartao-ataque" aria-label="Maldições pendentes" aria-live="polite">
      <div className="result-h">
        <span className="row cartao-ataque-titulo">
          <Icon name="alert" size="sm" />
          <span>Maldições ({pendentes.length})</span>
        </span>
      </div>
      <div className="col cartao-ataque-corpo">
        {pendentes.map((u) => (
          <div key={u.id} className="col" style={{ gap: 4 }}>
            <div className="row between wrapx" style={{ gap: 6 }}>
              <span className="small">
                <b>{u.personagemNome}</b> · {u.itemNome}
              </span>
              <Tag tone="red">
                {u.maldicao?.gatilho === 'fim-da-cena' ? 'Fim da cena' : 'Ao usar'}
              </Tag>
            </div>
            <span className="small muted">{u.maldicao?.descricao}</span>
            <AcoesDaMaldicao uso={u} mestre={mestre} ocupado={ocupado} enviar={mandar} />
          </div>
        ))}
      </div>
    </section>
  );
}
