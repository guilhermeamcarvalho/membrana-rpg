// O formulário de um NPC ou ameaça do Escudo, o mesmo na aba NPCs da mesa e no card "Ameaças e
// NPCs" do Escudo: nome, descrição, tamanho e arte do token, a ficha de combate (se tiver) e a
// investigação. Tudo numa janela só, gravado como um bloco de `notas.ameacas`.
import { useRef, useState } from 'react';
import {
  CATEGORIAS_DE_NPCS,
  NPCS_PRONTOS,
  TAMANHO_MAX_TOKEN,
  TAMANHO_MIN_TOKEN,
  type BlocoDoEscudo,
  type FichaDeAmeaca,
  type InvestigacaoDoNpc,
} from '@membrana/shared';
import { iniciais } from '../casos/formatos.ts';
import { enviarImagemDaMesa } from '../mesa/imagens.ts';
import { SeletorDePronto } from '../mesa/painel/SeletorDePronto.tsx';
import { urlDaImagem } from '../mesa/prontos.ts';
import {
  CamposDeFicha,
  fichaParaSalvar,
  PRESETS_PATAMAR,
} from '../pages/Escudo/BlocosEditaveis.tsx';
import { Button, Checkbox, Field, Icon, Input, Textarea, useEnvio, useToast } from '../ui/index.ts';
import { CamposDeInvestigacao } from './CamposDeInvestigacao.tsx';
import './npc.css';

const nomeDoModelo = (id: string | null) => NPCS_PRONTOS.find((n) => n.id === id)?.nome ?? '';
const ehModelo = (imagem: string | null | undefined): imagem is string =>
  Boolean(imagem && NPCS_PRONTOS.some((n) => n.id === imagem));

/** O rosto do NPC na lista: a arte do token ou, sem ela, as iniciais. */
export function RostoDoNpc({ npc }: { npc: Pick<BlocoDoEscudo, 'titulo' | 'imagem'> }) {
  return npc.imagem ? (
    <img className="npc-rosto" src={urlDaImagem(npc.imagem)} alt="" />
  ) : (
    <span className="npc-iniciais" aria-hidden="true">
      {iniciais(npc.titulo)}
    </span>
  );
}

export function FormularioDoNpc({
  campanhaId,
  inicial,
  aoSalvar,
  aoPorNoMapa,
  aoConcluir,
  fichaAoCriar = false,
}: {
  campanhaId: string;
  /** O NPC em edição; nulo: um novo. */
  inicial: BlocoDoEscudo | null;
  /** Grava o NPC no Escudo; devolve o motivo quando não deu. */
  aoSalvar: (npc: BlocoDoEscudo) => Promise<string | null>;
  /** Só na mesa: o botão "Salvar e pôr no mapa". Devolve se pôs. */
  aoPorNoMapa?: ((npc: BlocoDoEscudo) => Promise<boolean>) | undefined;
  aoConcluir: () => void;
  /** Num NPC novo, a ficha de combate começa marcada (no Escudo, quem se cria costuma ser ameaça). */
  fichaAoCriar?: boolean;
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
  const [comFicha, setComFicha] = useState(inicial ? Boolean(inicial.ficha) : fichaAoCriar);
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
    // Editar não apaga o que o formulário não mostra (o resto do bloco segue como estava).
    const npc: BlocoDoEscudo = {
      ...inicial,
      id: inicial?.id ?? `npc_${Date.now().toString(36)}`,
      titulo,
      texto: descricao.trim(),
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
    if (!npc || !aoPorNoMapa) return;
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
        {novaImagem && <span className="small muted npc-arquivo">{novaImagem.name}</span>}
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

      <CamposDeInvestigacao
        investigacao={investigacao}
        origem={inicial ? { tipo: 'npc', npcId: inicial.id } : undefined}
        aoMudar={setInvestigacao}
      />

      <div className="row wrapx" style={{ gap: 8 }}>
        <Button type="submit" size="sm" variant="primary" loading={salvar.enviando}>
          Salvar
        </Button>
        {aoPorNoMapa && (
          <Button
            size="sm"
            variant="secondary"
            icon={<Icon name="token" size="sm" />}
            loading={salvarEPor.enviando}
            onClick={() => void salvarEPor.enviar()}
          >
            Salvar e pôr no mapa
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={aoConcluir}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
