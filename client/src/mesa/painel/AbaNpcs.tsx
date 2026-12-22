// A aba NPCs do mestre na mesa: o lugar de criar os NPCs do caso e pô-los no mapa. Cada NPC fica
// no Escudo (Ameaças e NPCs), com a arte e o tamanho do token e, se quiser, a ficha de combate;
// então ele continua lá para as próximas sessões e entra no combate pela ficha (o token leva o nome
// do NPC, que é como o combate os junta). A ficha completa e a rolagem ficam na aba Fichas e no
// Escudo; aqui é criar, editar o básico e pôr na cena.
import { useRef, useState, type RefObject } from 'react';
import {
  CATEGORIAS_DE_NPCS,
  NPCS_PRONTOS,
  TAMANHO_MAX_TOKEN,
  TAMANHO_MIN_TOKEN,
  type BlocoDoEscudo,
  type ComandoDaMesa,
  type FichaDeAmeaca,
  type InvestigacaoDoNpc,
  type RespostaDoComando,
  type VisaoDaMesa,
} from '@membrana/shared';
import { iniciais } from '../../casos/formatos.ts';
import {
  CamposDeFicha,
  fichaParaSalvar,
  PRESETS_PATAMAR,
} from '../../pages/Escudo/BlocosEditaveis.tsx';
import {
  Button,
  Checkbox,
  Field,
  Icon,
  Input,
  Modal,
  Tag,
  Textarea,
  useEnvio,
  useToast,
} from '../../ui/index.ts';
import type { Ponto } from '../camera.ts';
import { enviarImagemDaMesa } from '../imagens.ts';
import { pontoLivre } from '../interacao.ts';
import { urlDaImagem } from '../prontos.ts';
import { SeletorDePronto } from './SeletorDePronto.tsx';
import {
  CamposDeInvestigacao,
  investigacaoParaOToken,
} from '../../mestre/CamposDeInvestigacao.tsx';

const nomeDoModelo = (id: string | null) => NPCS_PRONTOS.find((n) => n.id === id)?.nome ?? '';
const ehModelo = (imagem: string | null | undefined): imagem is string =>
  Boolean(imagem && NPCS_PRONTOS.some((n) => n.id === imagem));

export interface AbaNpcsProps {
  campanhaId: string;
  visao: VisaoDaMesa;
  /** Os NPCs e ameaças do Escudo (useAmeacasDoEscudo). */
  npcs: readonly BlocoDoEscudo[];
  /** Grava um NPC no Escudo; devolve o motivo quando não deu. */
  aoSalvar: (npc: BlocoDoEscudo) => Promise<string | null>;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  /** O meio da tela, em pixels do mapa: onde o token do NPC aparece. */
  centroRef?: RefObject<Ponto | null> | undefined;
}

/** Quantos tokens deste NPC estão no mapa: os sem personagem com o mesmo nome (como o combate). */
function noMapa(npc: BlocoDoEscudo, visao: VisaoDaMesa): number {
  const nome = npc.titulo.trim().toLowerCase();
  return visao.tokens.filter((t) => !t.personagemId && t.nome.trim().toLowerCase() === nome).length;
}

function Rosto({ npc }: { npc: Pick<BlocoDoEscudo, 'titulo' | 'imagem'> }) {
  return npc.imagem ? (
    <img className="npc-rosto" src={urlDaImagem(npc.imagem)} alt="" />
  ) : (
    <span className="mesa-avatar" aria-hidden="true">
      {iniciais(npc.titulo)}
    </span>
  );
}

function FormularioDoNpc({
  campanhaId,
  inicial,
  aoSalvar,
  aoPorNoMapa,
  aoConcluir,
}: {
  campanhaId: string;
  inicial: BlocoDoEscudo | null;
  aoSalvar: AbaNpcsProps['aoSalvar'];
  aoPorNoMapa: (npc: BlocoDoEscudo) => Promise<boolean>;
  aoConcluir: () => void;
}) {
  const avisos = useToast();
  const arquivo = useRef<HTMLInputElement>(null);
  const [nome, setNome] = useState(inicial?.titulo ?? '');
  const [descricao, setDescricao] = useState(inicial?.texto ?? '');
  const [tamanho, setTamanho] = useState(String(inicial?.tamanho ?? 1));
  // A arte: um modelo pronto, a imagem que já estava (enviada antes) ou um arquivo novo.
  const [arte, setArte] = useState<string | null>(inicial?.imagem ?? null);
  const [novaImagem, setNovaImagem] = useState<File | null>(null);
  const [escolhendoModelo, setEscolhendoModelo] = useState(false);
  const [comFicha, setComFicha] = useState(Boolean(inicial?.ficha));
  const [ficha, setFicha] = useState<FichaDeAmeaca>(
    inicial?.ficha ?? { ...PRESETS_PATAMAR.capanga },
  );
  const [investigacao, setInvestigacao] = useState<InvestigacaoDoNpc | null>(
    inicial?.investigacao ?? null,
  );
  const [erro, setErro] = useState<string | null>(null);
  const modelo = ehModelo(arte) ? arte : null;

  function escolherModelo(id: string) {
    const anterior = nomeDoModelo(modelo);
    setArte(id);
    setNovaImagem(null);
    setEscolhendoModelo(false);
    if (!nome.trim() || nome === anterior) setNome(nomeDoModelo(id));
    setErro(null);
  }

  async function montar(): Promise<BlocoDoEscudo | null> {
    const titulo = nome.trim();
    if (!titulo) {
      setErro('Dê um nome.');
      return null;
    }
    const celulas = Number(tamanho.replace(',', '.'));
    if (!Number.isFinite(celulas) || celulas < TAMANHO_MIN_TOKEN || celulas > TAMANHO_MAX_TOKEN) {
      setErro('O tamanho vai de 0,25 a 10 células.');
      return null;
    }
    let imagem = arte;
    if (novaImagem) {
      const envio = await enviarImagemDaMesa(campanhaId, novaImagem, 'token');
      if (!envio.ok) {
        avisos.show({ type: 'err', title: envio.titulo, text: envio.texto });
        return null;
      }
      imagem = envio.nome;
    }
    // Editar não apaga o que só o Escudo mexe (o resto da ficha vem do formulário).
    const npc: BlocoDoEscudo = {
      ...inicial,
      id: inicial?.id ?? `npc_${Date.now().toString(36)}`,
      titulo,
      texto: descricao,
      ficha: comFicha ? fichaParaSalvar(ficha) : null,
      imagem,
      tamanho: celulas,
      investigacao,
    };
    const motivo = await aoSalvar(npc);
    if (motivo) {
      setErro(motivo);
      return null;
    }
    return npc;
  }

  const salvar = useEnvio(async () => {
    const npc = await montar();
    if (!npc) return;
    avisos.show({ type: 'ok', title: 'NPC salvo', text: npc.titulo });
    aoConcluir();
  });
  const salvarEPor = useEnvio(async () => {
    const npc = await montar();
    if (!npc) return;
    if (await aoPorNoMapa(npc)) aoConcluir();
  });

  return (
    <form
      className="col"
      style={{ gap: 10 }}
      aria-label={inicial ? `Editar ${inicial.titulo}` : 'Novo NPC'}
      onSubmit={(e) => {
        e.preventDefault();
        void salvar.enviar();
      }}
    >
      <Field label="Nome" error={erro}>
        <Input
          value={nome}
          maxLength={60}
          placeholder="Segurança Brito"
          onChange={(e) => {
            setNome(e.target.value);
            setErro(null);
          }}
        />
      </Field>
      <Field label="Descrição">
        <Textarea
          value={descricao}
          maxLength={4000}
          rows={3}
          placeholder="Como ele é, o que quer, o que sabe."
          onChange={(e) => {
            setDescricao(e.target.value);
          }}
        />
      </Field>
      <div className="row" style={{ gap: 10, alignItems: 'flex-end' }}>
        <Field label="Tamanho">
          <Input
            type="number"
            min={TAMANHO_MIN_TOKEN}
            max={TAMANHO_MAX_TOKEN}
            step={0.25}
            value={tamanho}
            onChange={(e) => {
              setTamanho(e.target.value);
            }}
          />
        </Field>
      </div>

      <input
        ref={arquivo}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        hidden
        aria-label="Imagem do NPC"
        onChange={(e) => {
          const escolhido = e.target.files?.[0] ?? null;
          e.target.value = '';
          setNovaImagem(escolhido);
          if (escolhido) {
            if (nome === nomeDoModelo(modelo)) setNome('');
            setArte(null);
          }
        }}
      />
      <div className="row wrapx" style={{ gap: 8 }}>
        {arte && !novaImagem && <img className="modelo-escolhido" src={urlDaImagem(arte)} alt="" />}
        <Button
          size="sm"
          variant="ghost"
          icon={<Icon name="users" size="sm" />}
          aria-expanded={escolhendoModelo}
          onClick={() => {
            setEscolhendoModelo((aberto) => !aberto);
          }}
        >
          {modelo ? `Modelo: ${nomeDoModelo(modelo)}` : 'Escolher modelo'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={<Icon name="image" size="sm" />}
          onClick={() => arquivo.current?.click()}
        >
          {novaImagem || (arte && !modelo) ? 'Trocar imagem' : 'Enviar imagem'}
        </Button>
        {novaImagem && <span className="small muted mesa-arquivo">{novaImagem.name}</span>}
      </div>
      {escolhendoModelo && (
        <SeletorDePronto
          itens={NPCS_PRONTOS}
          categorias={CATEGORIAS_DE_NPCS}
          rotulo="Modelos de NPC"
          escolhido={modelo}
          aoEscolher={escolherModelo}
          redondo
        />
      )}

      <Checkbox
        label="Ficha de combate"
        checked={comFicha}
        onChange={(e) => {
          setComFicha(e.target.checked);
        }}
      />
      {comFicha && <CamposDeFicha ficha={ficha} aoMudar={setFicha} />}

      <CamposDeInvestigacao investigacao={investigacao} aoMudar={setInvestigacao} />

      <div className="row wrapx" style={{ gap: 8 }}>
        <Button type="submit" size="sm" variant="primary" loading={salvar.enviando}>
          Salvar
        </Button>
        <Button
          size="sm"
          variant="secondary"
          icon={<Icon name="token" size="sm" />}
          loading={salvarEPor.enviando}
          onClick={() => void salvarEPor.enviar()}
        >
          Salvar e pôr no mapa
        </Button>
      </div>
    </form>
  );
}

export function AbaNpcs({ campanhaId, visao, npcs, aoSalvar, enviar, centroRef }: AbaNpcsProps) {
  const avisos = useToast();
  // null: fechado; 'novo': criando; um NPC: editando.
  const [editando, setEditando] = useState<BlocoDoEscudo | 'novo' | null>(null);
  const [entraOculto, setEntraOculto] = useState(false);
  const comMapa = Boolean(visao.mapa);

  async function porNoMapa(npc: BlocoDoEscudo): Promise<boolean> {
    if (!visao.mapa) {
      avisos.show({ type: 'warn', title: 'Sem mapa', text: 'Abra uma cena antes de pôr o NPC.' });
      return false;
    }
    const centro = centroRef?.current ?? { x: visao.mapa.largura / 2, y: visao.mapa.altura / 2 };
    const r = await enviar({
      type: 'token.create',
      nome: npc.titulo.slice(0, 60),
      ...pontoLivre(centro, visao.tokens, visao.mapa),
      oculto: entraOculto,
      ...(npc.tamanho !== undefined && { tamanho: npc.tamanho }),
      ...(npc.imagem && { imagem: npc.imagem }),
      // NPC investigável: o token já entra com o "?" e uma cópia do quadro do Escudo.
      ...investigacaoParaOToken(npc),
    });
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu', text: r.motivo });
      return false;
    }
    avisos.show({ type: 'ok', title: 'NPC no mapa', text: npc.titulo });
    return true;
  }

  return (
    <div className="col jogador-secao" style={{ gap: 12 }}>
      <div className="row between wrapx" style={{ gap: 8 }}>
        <Button
          size="sm"
          variant="primary"
          icon={<Icon name="plus" size="sm" />}
          aria-haspopup="dialog"
          onClick={() => {
            setEditando('novo');
          }}
        >
          Novo NPC
        </Button>
        <Checkbox
          label="Entra oculto"
          checked={entraOculto}
          onChange={(e) => {
            setEntraOculto(e.target.checked);
          }}
        />
      </div>

      {npcs.length === 0 ? (
        <p className="small muted">
          Nenhum NPC ainda. Os que você criar aqui ficam no Escudo, prontos para as próximas
          sessões.
        </p>
      ) : (
        <ul className="npcs-lista" aria-label="NPCs do caso">
          {npcs.map((npc) => {
            const quantos = noMapa(npc, visao);
            return (
              <li key={npc.id} className="npc-na-lista">
                <Rosto npc={npc} />
                <div className="col grow npc-na-lista-info">
                  <b title={npc.titulo}>{npc.titulo}</b>
                  <div className="row wrapx small muted" style={{ gap: 6 }}>
                    {npc.ficha ? (
                      <Tag tone="red">PV {npc.ficha.pvMax}</Tag>
                    ) : (
                      <span>sem ficha</span>
                    )}
                    {quantos > 0 && <span>· {quantos} no mapa</span>}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Icon name="edit" size="sm" />}
                  aria-label={`Editar ${npc.titulo}`}
                  title="Editar"
                  onClick={() => {
                    setEditando(npc);
                  }}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Icon name="token" size="sm" />}
                  aria-label={`Pôr ${npc.titulo} no mapa`}
                  title={comMapa ? 'Pôr no mapa' : 'Abra uma cena antes'}
                  disabled={!comMapa}
                  onClick={() => void porNoMapa(npc)}
                />
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={editando !== null}
        title={editando && editando !== 'novo' ? `Editar ${editando.titulo}` : 'Novo NPC'}
        onClose={() => {
          setEditando(null);
        }}
      >
        {editando !== null && (
          <FormularioDoNpc
            key={editando === 'novo' ? 'novo' : editando.id}
            campanhaId={campanhaId}
            inicial={editando === 'novo' ? null : editando}
            aoSalvar={aoSalvar}
            aoPorNoMapa={porNoMapa}
            aoConcluir={() => {
              setEditando(null);
            }}
          />
        )}
      </Modal>
    </div>
  );
}
