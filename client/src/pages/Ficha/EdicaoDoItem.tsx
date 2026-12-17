// Edição de um item da ficha (issue 239): nome, categoria, espaços, descrição, se está equipado e a
// estrutura (ações, cargas, passivo e maldição). Confere com o schema antes de devolver o item, e
// mostra o erro no campo certo; os dados que vieram do Escudo seguem junto, sem mudar. Só 4 itens
// vestidos ficam equipados ao mesmo tempo (Cap. 3). Do item amaldiçoado, só quem se liga a ele
// recebe o benefício, e ninguém se liga a mais itens que NEX + 1 (Cap. 6).
import { useState, type SyntheticEvent } from 'react';
import {
  esquemaItemDaFicha,
  estruturaDoItem,
  itemVestido,
  limiteDeItensLigados,
  MAX_VESTIDOS,
  type ItemDaFicha,
} from '@membrana/shared';
import { EditorDaEstrutura } from '../../itens/EditorDaEstrutura.tsx';
import { errosPorCampo, estruturaLimpa } from '../../itens/estrutura.ts';
import { Button, Checkbox, Field, Input, Modal, Textarea } from '../../ui/index.ts';

export function EdicaoDoItem({
  item,
  vestidosDosOutros = 0,
  nex = 0,
  ligadosDosOutros = 0,
  aoSalvar,
  aoFechar,
}: {
  item: ItemDaFicha;
  /** Quantos outros itens da ficha estão vestidos e equipados. */
  vestidosDosOutros?: number;
  /** O NEX da ficha: o limite de itens amaldiçoados ligados é NEX + 1. */
  nex?: number;
  /** Quantos outros itens amaldiçoados da ficha estão ligados. */
  ligadosDosOutros?: number;
  aoSalvar: (item: ItemDaFicha) => void;
  aoFechar: () => void;
}) {
  const [nome, setNome] = useState(item.nome);
  const [categoria, setCategoria] = useState(item.categoria ?? '');
  const [espacos, setEspacos] = useState(String(item.espacos));
  const [descricao, setDescricao] = useState(item.descricao);
  const [equipado, setEquipado] = useState(item.equipado === true);
  const [ligado, setLigado] = useState(item.ligado === true);
  const [estrutura, setEstrutura] = useState(estruturaDoItem(item));
  const [erros, setErros] = useState<Record<string, string>>({});

  function salvar(e: SyntheticEvent) {
    e.preventDefault();
    const lido = esquemaItemDaFicha.safeParse({
      id: item.id,
      nome,
      descricao,
      espacos: espacos.trim() === '' ? undefined : Number(espacos),
      ...(categoria.trim() && { categoria }),
      ...(item.dados && { dados: item.dados }),
      ...(equipado && { equipado: true }),
      ...(ligado && estrutura.maldicao && { ligado: true }),
      ...estruturaLimpa(estrutura),
    });
    if (!lido.success) {
      setErros(errosPorCampo(lido.error));
      return;
    }
    if (lido.data.equipado && itemVestido(lido.data) && vestidosDosOutros >= MAX_VESTIDOS) {
      setErros({
        equipado: `Você já veste ${String(MAX_VESTIDOS)} itens: tire um antes de vestir este.`,
      });
      return;
    }
    const limite = limiteDeItensLigados(nex);
    if (lido.data.ligado && ligadosDosOutros >= limite) {
      setErros({
        ligado: `Com NEX ${String(nex)}, você se liga a no máximo ${String(limite)} itens amaldiçoados.`,
      });
      return;
    }
    aoSalvar(lido.data);
  }

  return (
    <Modal open title={`Editar ${item.nome}`} onClose={aoFechar}>
      <form className="col item-form" onSubmit={salvar} noValidate>
        <Field label="Nome" error={erros['nome']}>
          <Input
            maxLength={80}
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
            }}
          />
        </Field>
        <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
          <Field label="Categoria" error={erros['categoria']} className="grow">
            <Input
              maxLength={40}
              placeholder="Ex.: Armas"
              value={categoria}
              onChange={(e) => {
                setCategoria(e.target.value);
              }}
            />
          </Field>
          <Field label="Espaços" error={erros['espacos']}>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={20}
              style={{ width: 80 }}
              value={espacos}
              onChange={(e) => {
                setEspacos(e.target.value);
              }}
            />
          </Field>
        </div>
        <Field label="Descrição" error={erros['descricao']}>
          <Textarea
            rows={3}
            maxLength={500}
            value={descricao}
            onChange={(e) => {
              setDescricao(e.target.value);
            }}
          />
        </Field>
        <Checkbox
          label="Equipado (vestido ou empunhado)"
          checked={equipado}
          onChange={(e) => {
            setEquipado(e.target.checked);
          }}
        />
        {erros['equipado'] && (
          <span className="ferr" role="alert">
            {erros['equipado']}
          </span>
        )}
        <EditorDaEstrutura valor={estrutura} erros={erros} aoMudar={setEstrutura} />
        {estrutura.maldicao && (
          <>
            <Checkbox
              label="Ligado (carregou por uma cena inteira e aceitou o item)"
              checked={ligado}
              onChange={(e) => {
                setLigado(e.target.checked);
              }}
            />
            <span className="small muted">
              Sem a ligação, o item amaldiçoado não dá o benefício. Com NEX {nex}, até{' '}
              {limiteDeItensLigados(nex)} itens ligados.
            </span>
            {erros['ligado'] && (
              <span className="ferr" role="alert">
                {erros['ligado']}
              </span>
            )}
          </>
        )}
        <div className="row end" style={{ gap: 6 }}>
          <Button size="sm" variant="ghost" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button size="sm" variant="primary" type="submit">
            Salvar item
          </Button>
        </div>
      </form>
    </Modal>
  );
}
