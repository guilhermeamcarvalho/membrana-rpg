// Modal "Editar cena" (issue 229): renomear, trocar o tipo (tática com grade ou exploração sem grade)
// e mover para dentro de outra cena. Uma cena não pode ir para dentro dela mesma nem de uma subcena
// dela: essas nem aparecem na lista (e o servidor confere de novo).
import { useId, useState } from 'react';
import {
  AMBIENTES_PRONTOS,
  NIVEL_MAXIMO_DA_NEVOA,
  type IdDeAmbientePronto,
  type MapaDoCaso,
  type TipoDeCena,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
import { Button, Field, Icon, Input, Modal, Segmented, Select } from '../ui/index.ts';
import { cenasEmArvore, descendentesDe } from './cenas.ts';
import { descreverNevoa } from './NevoaDaMembrana.tsx';
import { TIPOS_DE_CENA_NO_FORM } from './NovaCena.tsx';
import './nova-cena.css';

export interface EditarCenaProps {
  campanhaId: string;
  cena: MapaDoCaso;
  /** Todas as cenas do caso, para escolher a de fora. */
  cenas: readonly MapaDoCaso[];
  aoFechar: () => void;
  aoSalvar: (mapa: MapaDoCaso) => void;
}

export function EditarCena({ campanhaId, cena, cenas, aoFechar, aoSalvar }: EditarCenaProps) {
  const idNevoa = useId();
  const [nome, setNome] = useState(cena.nome);
  const [tipo, setTipo] = useState<TipoDeCena>(cena.tipo);
  const [paiId, setPaiId] = useState(cena.paiId ?? '');
  const [nevoa, setNevoa] = useState<number>(cena.nevoa ?? 0);
  const [nevoaMexida, setNevoaMexida] = useState(false);
  const [ambiente, setAmbiente] = useState<IdDeAmbientePronto | ''>(cena.ambiente ?? '');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const proibidas = descendentesDe(cenas, cena.id);
  const possiveisPais = cenasEmArvore(cenas).filter(
    ({ cena: c }) => c.id !== cena.id && !proibidas.has(c.id),
  );

  async function salvar() {
    if (salvando) return;
    const limpo = nome.trim();
    if (!limpo) {
      setErros({ nome: 'Dê um nome à cena.' });
      return;
    }
    const edicao = {
      ...(limpo !== cena.nome && { nome: limpo }),
      ...(tipo !== cena.tipo && { tipo }),
      ...((paiId || null) !== cena.paiId && { paiId: paiId || null }),
      ...(nevoaMexida && nevoa !== (cena.nevoa ?? null) && { nevoa }),
      ...((ambiente || null) !== (cena.ambiente ?? null) && { ambiente: ambiente || null }),
    };
    if (Object.keys(edicao).length === 0) {
      aoFechar();
      return;
    }
    setErro(null);
    setSalvando(true);
    try {
      const { mapa } = await pedir<{ mapa: MapaDoCaso }>(
        `/api/campanhas/${encodeURIComponent(campanhaId)}/mapas/${encodeURIComponent(cena.id)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(edicao),
        },
      );
      aoSalvar(mapa);
      aoFechar();
    } catch (e) {
      if (e instanceof ErroDaApi) {
        if (e.campos) setErros(e.campos);
        setErro(e.message);
      } else {
        setErro('Sem conexão. Tente de novo.');
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open
      title={`Editar cena · ${cena.nome}`}
      onClose={aoFechar}
      footer={
        <div className="row nova-cena-acoes">
          <Button variant="ghost" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button variant="primary" loading={salvando} onClick={() => void salvar()}>
            Salvar cena
          </Button>
        </div>
      }
    >
      <form
        className="col"
        style={{ gap: 'var(--s4)' }}
        onSubmit={(e) => {
          e.preventDefault();
          void salvar();
        }}
      >
        <Field label="Nome da cena" error={erros.nome}>
          <Input
            value={nome}
            maxLength={60}
            onChange={(e) => {
              setNome(e.target.value);
              setErros({});
            }}
          />
        </Field>

        <Segmented
          label="Tipo da cena"
          options={TIPOS_DE_CENA_NO_FORM}
          value={tipo}
          onChange={setTipo}
        />

        <Field label="Dentro de qual cena?" error={erros.paiId}>
          <Select
            value={paiId}
            onChange={(e) => {
              setPaiId(e.target.value);
            }}
          >
            <option value="">Nenhuma: cena principal</option>
            {possiveisPais.map(({ cena: c, nivel }) => (
              <option key={c.id} value={c.id}>
                {'— '.repeat(nivel)}
                {c.nome}
              </option>
            ))}
          </Select>
        </Field>

        <fieldset className="col nova-cena-preparo" style={{ gap: 8 }}>
          <legend className="lab">Clima da cena</legend>
          <div className="row between">
            <label className="small" htmlFor={idNevoa}>
              Névoa da Membrana
            </label>
            <span className="small" aria-hidden="true">
              {nevoa}%
            </span>
          </div>
          <input
            id={idNevoa}
            type="range"
            min={0}
            max={NIVEL_MAXIMO_DA_NEVOA}
            step={1}
            value={nevoa}
            aria-valuetext={`${String(nevoa)}%: ${descreverNevoa(nevoa)}`}
            onChange={(e) => {
              setNevoa(Number(e.target.value));
              setNevoaMexida(true);
            }}
          />
          <Field label="Ambiente sonoro">
            <Select
              value={ambiente}
              onChange={(e) => {
                setAmbiente(e.target.value as IdDeAmbientePronto | '');
              }}
            >
              <option value="">Nenhum (manter silêncio ou trilha atual)</option>
              {AMBIENTES_PRONTOS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                </option>
              ))}
            </Select>
          </Field>
        </fieldset>

        {erro && (
          <p className="err" role="alert">
            <Icon name="alert" size="sm" />
            <span>{erro}</span>
          </p>
        )}
      </form>
    </Modal>
  );
}
