// Objetivos do caso (4.07): uma lista de tarefas que o mestre escreve, marca e apaga. O grupo vê
// a mesma lista, só para ler: o que já foi resolvido e o que ainda falta.
import { useState } from 'react';
import type { ObjetivoDoCaso } from '@membrana/shared';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import {
  Button,
  Checkbox,
  cx,
  EmptyState,
  Icon,
  Input,
  useConfirmacao,
  useToast,
  type UsoDaCarga,
} from '../../ui/index.ts';

export function Objetivos({
  campanhaId,
  mestre,
  uso,
  objetivos,
}: {
  campanhaId: string;
  mestre: boolean;
  uso: UsoDaCarga<ObjetivoDoCaso[]>;
  objetivos: ObjetivoDoCaso[];
}) {
  const avisos = useToast();
  const [novo, setNovo] = useState('');
  const [criando, setCriando] = useState(false);
  const base = `/api/campanhas/${encodeURIComponent(campanhaId)}/objetivos`;

  function falhou(titulo: string, erro: unknown) {
    avisos.show({
      type: 'err',
      title: titulo,
      text: erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.',
    });
  }

  const { confirmar, janela } = useConfirmacao();

  async function criar() {
    const texto = novo.trim();
    if (!texto) return;
    setCriando(true);
    try {
      const { objetivo } = await pedir<{ objetivo: ObjetivoDoCaso }>(base, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ texto }),
      });
      uso.mudar((lista) => [...lista, objetivo]);
      setNovo('');
    } catch (erro) {
      falhou('Não deu para criar o objetivo', erro);
    } finally {
      setCriando(false);
    }
  }

  async function marcar(objetivo: ObjetivoDoCaso, feito: boolean) {
    uso.mudar((lista) => lista.map((o) => (o.id === objetivo.id ? { ...o, feito } : o)));
    try {
      await pedir(`${base}/${encodeURIComponent(objetivo.id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ feito }),
      });
    } catch (erro) {
      uso.mudar((lista) =>
        lista.map((o) => (o.id === objetivo.id ? { ...o, feito: objetivo.feito } : o)),
      );
      falhou('Não deu para marcar o objetivo', erro);
    }
  }

  async function apagar(objetivo: ObjetivoDoCaso) {
    try {
      await pedir(`${base}/${encodeURIComponent(objetivo.id)}`, { method: 'DELETE' });
      uso.mudar((lista) => lista.filter((o) => o.id !== objetivo.id));
    } catch (erro) {
      falhou('Não deu para apagar o objetivo', erro);
    }
  }

  const abertos = objetivos.filter((o) => !o.feito).length;
  return (
    <div className="col objetivos">
      {janela}
      {objetivos.length === 0 ? (
        <EmptyState icon={<Icon name="flag" size="xl" />} title="Nenhum objetivo ainda">
          {mestre
            ? 'Escreva o que o grupo precisa descobrir ou fazer neste caso.'
            : 'O mestre ainda não escreveu os objetivos deste caso.'}
        </EmptyState>
      ) : (
        <>
          <p className="small muted" role="status">
            {abertos === 0
              ? 'Todos os objetivos foram cumpridos.'
              : `${String(abertos)} de ${String(objetivos.length)} ainda em aberto.`}
          </p>
          <ul className="col objetivos-lista">
            {objetivos.map((o) => (
              <li key={o.id} className={cx('row objetivo', o.feito && 'feito')}>
                {mestre ? (
                  <Checkbox
                    label={o.texto}
                    checked={o.feito}
                    onChange={(e) => void marcar(o, e.target.checked)}
                  />
                ) : (
                  <span className="row objetivo-leitura">
                    <Icon name={o.feito ? 'check' : 'target'} size="sm" />
                    <span>{o.texto}</span>
                    <span className="sr-only">{o.feito ? '(cumprido)' : '(em aberto)'}</span>
                  </span>
                )}
                {mestre && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Icon name="trash" size="sm" />}
                    aria-label={`Apagar objetivo: ${o.texto}`}
                    onClick={() => {
                      confirmar({
                        titulo: 'Apagar o objetivo?',
                        mensagem: `“${o.texto}” sai dos objetivos do caso.`,
                        rotulo: 'Apagar',
                        aoConfirmar: () => apagar(o),
                      });
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {mestre && (
        <form
          className="row objetivos-novo"
          onSubmit={(e) => {
            e.preventDefault();
            void criar();
          }}
        >
          <Input
            aria-label="Novo objetivo"
            placeholder="Descobrir quem troca as fitas"
            maxLength={200}
            value={novo}
            onChange={(e) => {
              setNovo(e.target.value);
            }}
          />
          <Button
            type="submit"
            icon={<Icon name="plus" size="sm" />}
            loading={criando}
            disabled={!novo.trim()}
          >
            Adicionar
          </Button>
        </form>
      )}
    </div>
  );
}
