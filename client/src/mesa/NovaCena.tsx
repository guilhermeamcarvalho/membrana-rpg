// Modal "+ Nova cena" (issue 229): a cena vem de uma imagem enviada (arrastar e soltar ou escolher, com
// prévia) ou de um mapa pronto (grade com busca). O mestre dá nome, tipo (tática com grade ou
// exploração sem grade), de dentro de qual cena ela fica, se nasce coberta pelo breu e a névoa dela.
// Dentro de outra cena, pode já nascer com uma passagem na cena de cima que leva a ela (issue 230).
// "Salvar no caso" prepara nos bastidores; "Salvar e ir para a mesa" também troca a mesa.
import { useEffect, useId, useRef, useState, type DragEvent } from 'react';
import {
  AMBIENTES_PRONTOS,
  CONJUNTOS_DE_MAPAS,
  LIMITE_DO_MAPA_ENVIADO,
  MAPAS_PRONTOS,
  NIVEL_MAXIMO_DA_NEVOA,
  type IdDeAmbientePronto,
  type MapaDoCaso,
  type TipoDeCena,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
import {
  Button,
  Checkbox,
  cx,
  Field,
  Icon,
  Input,
  Modal,
  Segmented,
  Select,
  TabPanel,
  Tabs,
} from '../ui/index.ts';
import { CampoBusca } from './CampoBusca.tsx';
import { cenasEmArvore, nomeDoArquivo } from './cenas.ts';
import { descreverNevoa } from './NevoaDaMembrana.tsx';
import { urlDaImagem } from './prontos.ts';
import './nova-cena.css';

/** O mesmo aviso do servidor (artboard Componentes), dado antes de enviar 20 MB à toa. */
export const AVISO_DE_MAPA_GRANDE = 'Mapa acima de 20 MB. Reduza para 4096 px.';
const TIPOS_DO_MAPA = 'image/jpeg,image/png,image/webp,image/avif';

type Origem = 'enviar' | 'pronto' | 'conjunto';

export const TIPOS_DE_CENA_NO_FORM: { value: TipoDeCena; label: string }[] = [
  { value: 'tatico', label: 'Mapa tático (com grade)' },
  { value: 'exploracao', label: 'Exploração / fachada (sem grade)' },
];

const semAcento = (texto: string) =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Os erros sem o de um campo (o mestre acabou de corrigi-lo). */
function semCampo(erros: Record<string, string>, campo: string): Record<string, string> {
  return Object.fromEntries(Object.entries(erros).filter(([nome]) => nome !== campo));
}

export interface NovaCenaProps {
  campanhaId: string;
  /** As cenas que já existem, para escolher de dentro de qual a nova fica. */
  cenas: readonly MapaDoCaso[];
  /** Aberto pelo "+" de uma cena: a nova já nasce dentro dela. */
  paiInicial?: string | null;
  aoFechar: () => void;
  /** A cena foi criada; `irParaMesa` pede para trocar a mesa para ela. */
  aoCriar: (mapa: MapaDoCaso, irParaMesa: boolean) => Promise<void>;
  /** Um conjunto pronto foi criado; `irParaMesa` pede para abrir a cena principal na mesa. */
  aoCriarConjunto?: (mapas: MapaDoCaso[], irParaMesa: boolean) => Promise<void>;
}

export function NovaCena({
  campanhaId,
  cenas,
  paiInicial = null,
  aoFechar,
  aoCriar,
  aoCriarConjunto,
}: NovaCenaProps) {
  const idAbas = useId();
  const idNevoa = useId();
  const campoArquivo = useRef<HTMLInputElement>(null);
  const [origem, setOrigem] = useState<Origem>('enviar');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [prontoId, setProntoId] = useState<string | null>(null);
  const [conjuntoId, setConjuntoId] = useState<string | null>(null);
  const [trancarConjunto, setTrancarConjunto] = useState(false);
  const [busca, setBusca] = useState('');
  const [nome, setNome] = useState('');
  const [nomeMexido, setNomeMexido] = useState(false);
  const [tipo, setTipo] = useState<TipoDeCena>('tatico');
  const [paiId, setPaiId] = useState(paiInicial ?? '');
  const [passagemNoPai, setPassagemNoPai] = useState(true);
  const [comBreu, setComBreu] = useState(false);
  const [nevoa, setNevoa] = useState(0);
  const [ambiente, setAmbiente] = useState<IdDeAmbientePronto | ''>('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState<'caso' | 'mesa' | null>(null);

  // A prévia é um endereço local do arquivo: solto ao trocar de arquivo e ao fechar o modal.
  const previaRef = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (previaRef.current) URL.revokeObjectURL(previaRef.current);
    },
    [],
  );

  function sugerirNome(sugestao: string) {
    if (!nomeMexido) setNome(sugestao);
  }

  function escolherArquivo(escolhido: File | undefined) {
    if (!escolhido) return;
    setErro(null);
    if (escolhido.size > LIMITE_DO_MAPA_ENVIADO) {
      setErros((e) => ({ ...e, arquivo: AVISO_DE_MAPA_GRANDE }));
      return;
    }
    setErros((e) => semCampo(e, 'arquivo'));
    setArquivo(escolhido);
    if (previaRef.current) URL.revokeObjectURL(previaRef.current);
    previaRef.current =
      typeof URL.createObjectURL === 'function' ? URL.createObjectURL(escolhido) : null;
    setPrevia(previaRef.current);
    sugerirNome(nomeDoArquivo(escolhido.name));
  }

  function escolherPronto(id: string) {
    setProntoId(id);
    setErros((e) => semCampo(e, 'id'));
    const pronto = MAPAS_PRONTOS.find((m) => m.id === id);
    if (pronto) sugerirNome(pronto.nome);
  }

  function aoSoltar(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    setArrastando(false);
    escolherArquivo(e.dataTransfer.files[0]);
  }

  async function salvar(irParaMesa: boolean) {
    if (salvando) return;
    setErro(null);
    const faltando =
      origem === 'enviar' && !arquivo
        ? { arquivo: 'Escolha uma imagem.' }
        : origem === 'pronto' && !prontoId
          ? { id: 'Escolha um dos mapas prontos.' }
          : origem === 'conjunto' && !conjuntoId
            ? { id: 'Escolha um conjunto pronto.' }
            : null;
    if (faltando) {
      setErros((e) => ({ ...e, ...faltando }));
      return;
    }
    const caminho = `/api/campanhas/${encodeURIComponent(campanhaId)}/mapas`;
    const preparo = {
      ...(nome.trim() && { nome: nome.trim() }),
      tipo,
      ...(paiId && { paiId }),
      ...(paiId && passagemNoPai && { passagemNoPai: true }),
      ...(comBreu && { comecarComBreu: true }),
      nevoaInicial: nevoa,
      ...(ambiente && { ambiente }),
    };
    setSalvando(irParaMesa ? 'mesa' : 'caso');
    try {
      if (origem === 'conjunto' && conjuntoId) {
        const { mapas } = await pedir<{ mapas: MapaDoCaso[] }>(`${caminho}/conjuntos`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            id: conjuntoId,
            ...(paiId && { paiId }),
            ...(trancarConjunto && { trancar: true }),
          }),
        });
        if (aoCriarConjunto) await aoCriarConjunto(mapas, irParaMesa);
        else if (mapas[0]) await aoCriar(mapas[0], irParaMesa);
        aoFechar();
        return;
      }

      let mapa: MapaDoCaso;
      if (origem === 'enviar' && arquivo) {
        const corpo = new FormData();
        for (const [campo, valor] of Object.entries(preparo)) corpo.append(campo, String(valor));
        corpo.append('arquivo', arquivo);
        ({ mapa } = await pedir<{ mapa: MapaDoCaso }>(caminho, { method: 'POST', body: corpo }));
      } else {
        ({ mapa } = await pedir<{ mapa: MapaDoCaso }>(`${caminho}/prontos`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: prontoId, ...preparo }),
        }));
      }
      await aoCriar(mapa, irParaMesa);
      aoFechar();
    } catch (e) {
      if (e instanceof ErroDaApi) {
        if (e.campos) setErros(e.campos);
        setErro(e.message);
      } else {
        setErro('Sem conexão. Tente de novo.');
      }
    } finally {
      setSalvando(null);
    }
  }

  const termo = semAcento(busca);
  const prontos = MAPAS_PRONTOS.filter(
    (m) => !termo || semAcento(`${m.nome} ${m.descricao}`).includes(termo),
  );
  const conjuntoEscolhido = CONJUNTOS_DE_MAPAS.find((c) => c.id === conjuntoId) ?? null;
  const temTrancaOpcional = Boolean(conjuntoEscolhido?.passagens.some((p) => p.trancadaOpcional));

  return (
    <Modal
      open
      title="Nova cena"
      onClose={aoFechar}
      footer={
        <div className="row nova-cena-acoes">
          <Button variant="ghost" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button
            variant="secondary"
            loading={salvando === 'caso'}
            disabled={salvando !== null}
            onClick={() => void salvar(false)}
          >
            Salvar no caso
          </Button>
          <Button
            variant="primary"
            loading={salvando === 'mesa'}
            disabled={salvando !== null}
            onClick={() => void salvar(true)}
          >
            Salvar e ir para a mesa
          </Button>
        </div>
      }
    >
      <div className="col nova-cena" style={{ gap: 'var(--s4)' }}>
        <Tabs
          idBase={idAbas}
          label="De onde vem a cena"
          value={origem}
          onChange={(nova) => {
            setOrigem(nova);
            setErro(null);
          }}
          items={[
            { id: 'enviar', label: 'Enviar imagem' },
            { id: 'pronto', label: 'Mapas prontos' },
            { id: 'conjunto', label: 'Conjuntos prontos' },
          ]}
        />
        <TabPanel idBase={idAbas} id={origem}>
          {origem === 'enviar' ? (
            <div className="col" style={{ gap: 6 }}>
              <input
                ref={campoArquivo}
                type="file"
                accept={TIPOS_DO_MAPA}
                hidden
                aria-label="Arquivo do mapa"
                onChange={(e) => {
                  escolherArquivo(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className={cx('nova-cena-soltar', arrastando && 'arrastando')}
                onClick={() => campoArquivo.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setArrastando(true);
                }}
                onDragLeave={() => {
                  setArrastando(false);
                }}
                onDrop={aoSoltar}
              >
                {previa ? (
                  <img src={previa} alt="Prévia do mapa" className="nova-cena-previa" />
                ) : (
                  <Icon name="upload" size="lg" />
                )}
                <span className="small">
                  {arquivo ? arquivo.name : 'Arraste a imagem aqui ou clique para escolher'}
                </span>
                <span className="small muted">
                  JPG, PNG ou WebP até 20 MB. Fica com até 4096 px.
                </span>
              </button>
              {erros.arquivo && (
                <p className="small red" role="alert">
                  {erros.arquivo}
                </p>
              )}
            </div>
          ) : origem === 'pronto' ? (
            <div className="col" style={{ gap: 8 }}>
              <CampoBusca
                label="Buscar mapa pronto"
                placeholder="Buscar mapa pronto…"
                value={busca}
                onChange={setBusca}
              />
              {prontos.length === 0 ? (
                <p className="small muted">Nenhum mapa pronto com “{busca.trim()}”.</p>
              ) : (
                <ul className="nova-cena-prontos">
                  {prontos.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        className={cx('nova-cena-pronto', prontoId === m.id && 'on')}
                        aria-pressed={prontoId === m.id}
                        onClick={() => {
                          escolherPronto(m.id);
                        }}
                      >
                        <img src={urlDaImagem(m.id)} alt="" loading="lazy" />
                        <b className="small">{m.nome}</b>
                        <span className="small muted">{m.descricao}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {erros.id && (
                <p className="small red" role="alert">
                  {erros.id}
                </p>
              )}
            </div>
          ) : (
            <div className="col" style={{ gap: 8 }}>
              <ul className="nova-cena-conjuntos" aria-label="Conjuntos prontos">
                {CONJUNTOS_DE_MAPAS.map((c) => {
                  const raiz = c.cenas[0];
                  const resumoCenas = `${String(c.cenas.length)} cenas · ${c.cenas.map((x) => x.nome ?? x.chave).join(', ')}`;
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        className={cx('nova-cena-conjunto', conjuntoId === c.id && 'on')}
                        aria-pressed={conjuntoId === c.id}
                        onClick={() => {
                          setConjuntoId(c.id);
                          setErros((e) => semCampo(e, 'id'));
                        }}
                      >
                        {raiz && <img src={urlDaImagem(raiz.mapaId)} alt="" loading="lazy" />}
                        <div className="col" style={{ gap: 2 }}>
                          <b className="small">{c.nome}</b>
                          <span className="small muted">{c.descricao}</span>
                          <span className="nova-cena-conjunto-cenas">{resumoCenas}</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {temTrancaOpcional && (
                <Checkbox
                  label="Começar com passagem opcional trancada"
                  checked={trancarConjunto}
                  onChange={(e) => {
                    setTrancarConjunto(e.target.checked);
                  }}
                />
              )}
              {erros.id && (
                <p className="small red" role="alert">
                  {erros.id}
                </p>
              )}
            </div>
          )}
        </TabPanel>

        {origem !== 'conjunto' && (
          <>
            <Field label="Nome da cena" error={erros.nome}>
              <Input
                value={nome}
                maxLength={60}
                placeholder="Ex.: Hospital — 1º andar"
                onChange={(e) => {
                  setNome(e.target.value);
                  setNomeMexido(true);
                }}
              />
            </Field>

            <Segmented
              label="Tipo da cena"
              options={TIPOS_DE_CENA_NO_FORM}
              value={tipo}
              onChange={setTipo}
            />
          </>
        )}

        <Field label="Dentro de qual cena? (opcional)" error={erros.paiId}>
          <Select
            value={paiId}
            onChange={(e) => {
              setPaiId(e.target.value);
            }}
          >
            <option value="">Nenhuma: cena principal</option>
            {cenasEmArvore(cenas).map(({ cena, nivel }) => (
              <option key={cena.id} value={cena.id}>
                {'— '.repeat(nivel)}
                {cena.nome}
              </option>
            ))}
          </Select>
        </Field>
        {origem !== 'conjunto' && paiId && (
          <Checkbox
            label="Criar passagem na cena pai apontando para esta cena"
            checked={passagemNoPai}
            onChange={(e) => {
              setPassagemNoPai(e.target.checked);
            }}
          />
        )}

        {origem !== 'conjunto' && (
          <fieldset className="col nova-cena-preparo" style={{ gap: 8 }}>
            <legend className="lab">Preparo inicial (opcional)</legend>
            <Checkbox
              label="Começar coberta pelo breu"
              checked={comBreu}
              onChange={(e) => {
                setComBreu(e.target.checked);
              }}
            />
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
              }}
            />
            <p className="small muted">
              A cena guarda a névoa dela: ao voltar à mesa, vem como estava quando saiu.
            </p>
            <Field label="Ambiente sonoro (opcional)">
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
        )}

        {erro && (
          <p className="err" role="alert">
            <Icon name="alert" size="sm" />
            <span>{erro}</span>
          </p>
        )}
      </div>
    </Modal>
  );
}
