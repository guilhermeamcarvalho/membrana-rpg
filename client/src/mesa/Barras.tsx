// As barras que aparecem sobre o item selecionado no mapa.
// Token (RF-18, RF-19): o mestre e o dono trocam o tamanho e a imagem (enviada ou um modelo
// pronto); só o mestre oculta e remove.
// Prop (RF-21, artboard 11): girar, duplicar, travar, trazer à frente e remover; só o mestre.
import { useRef, useState, type CSSProperties } from 'react';
import {
  CATEGORIAS_DE_NPCS,
  NPCS_PRONTOS,
  PROPS_PRONTOS,
  TAMANHO_MAX_TOKEN,
  TAMANHO_MIN_TOKEN,
  TAMANHOS_DE_TOKEN,
  type ComandoDaMesa,
  type MapaNaMesa,
  type PropNaMesa,
  type RespostaDoComando,
  type TokenNaMesa,
} from '@membrana/shared';
import { cx, Icon, Modal, useConfirmacao, useToast } from '../ui/index.ts';
import { enviarImagemDaMesa } from './imagens.ts';
import { dentroDoMapa, girar, proximaOrdem } from './interacao.ts';
import { SeletorDePronto } from './painel/SeletorDePronto.tsx';

type Enviar = (comando: ComandoDaMesa) => Promise<RespostaDoComando>;

function useResposta() {
  const avisos = useToast();
  return (r: RespostaDoComando) => {
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu', text: r.motivo });
    return r.ok;
  };
}

function Botao({
  rotulo,
  icone,
  ligado,
  aoClicar,
}: {
  rotulo: string;
  icone: Parameters<typeof Icon>[0]['name'];
  ligado?: boolean;
  aoClicar: () => void;
}) {
  return (
    <button
      type="button"
      className={cx('tbtn', ligado && 'on')}
      aria-label={rotulo}
      title={rotulo}
      {...(ligado !== undefined && { 'aria-pressed': ligado })}
      onClick={aoClicar}
    >
      <Icon name={icone} size="sm" />
    </button>
  );
}

function CampoDeTamanho({ valor, aoMudar }: { valor: number; aoMudar: (tamanho: number) => void }) {
  const [texto, setTexto] = useState(String(valor));

  function aplicar() {
    const numero = Number(texto.replace(',', '.'));
    if (!Number.isFinite(numero) || numero < TAMANHO_MIN_TOKEN || numero > TAMANHO_MAX_TOKEN) {
      setTexto(String(valor));
      return;
    }
    const arredondado = Math.round(numero * 100) / 100;
    setTexto(String(arredondado));
    if (arredondado !== valor) aoMudar(arredondado);
  }

  return (
    <input
      type="number"
      className="barra-tamanho"
      aria-label="Tamanho manual em células"
      title={`Tamanho manual (${String(TAMANHO_MIN_TOKEN)} a ${String(TAMANHO_MAX_TOKEN)} células)`}
      min={TAMANHO_MIN_TOKEN}
      max={TAMANHO_MAX_TOKEN}
      step={0.25}
      value={texto}
      onChange={(e) => {
        setTexto(e.target.value);
      }}
      onBlur={aplicar}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          aplicar();
        } else if (e.key === 'Escape') {
          setTexto(String(valor));
        }
      }}
    />
  );
}

export function BarraDoToken({
  token,
  mestre,
  campanhaId,
  enviar,
  estilo,
}: {
  token: TokenNaMesa;
  mestre: boolean;
  campanhaId: string;
  enviar: Enviar;
  estilo: CSSProperties;
}) {
  const avisos = useToast();
  const ok = useResposta();
  const arquivo = useRef<HTMLInputElement>(null);
  const [escolhendoModelo, setEscolhendoModelo] = useState(false);
  const { confirmar, janela } = useConfirmacao();
  const mudar = (
    campos: Omit<Extract<ComandoDaMesa, { type: 'token.update' }>, 'type' | 'tokenId'>,
  ) => void enviar({ type: 'token.update', tokenId: token.id, ...campos }).then(ok);

  return (
    <div className="barra-do-item" role="toolbar" aria-label={`Token ${token.nome}`} style={estilo}>
      <span className="small barra-nome">{token.nome}</span>
      {TAMANHOS_DE_TOKEN.map((tamanho) => (
        <button
          key={tamanho}
          type="button"
          className={cx('tbtn', token.tamanho === tamanho && 'on')}
          aria-pressed={token.tamanho === tamanho}
          aria-label={`Tamanho ${String(tamanho)} por ${String(tamanho)}`}
          title={`${String(tamanho)}×${String(tamanho)}`}
          onClick={() => {
            if (token.tamanho !== tamanho) mudar({ tamanho });
          }}
        >
          {tamanho}×
        </button>
      ))}
      <CampoDeTamanho
        key={`${token.id}:${String(token.tamanho)}`}
        valor={token.tamanho}
        aoMudar={(tamanho) => {
          mudar({ tamanho });
        }}
      />
      <input
        ref={arquivo}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        hidden
        aria-label="Nova imagem do token"
        onChange={(e) => {
          const escolhido = e.target.files?.[0];
          e.target.value = '';
          if (!escolhido) return;
          void enviarImagemDaMesa(campanhaId, escolhido, 'token').then((r) => {
            if (r.ok) mudar({ imagem: r.nome });
            else avisos.show({ type: 'err', title: r.titulo, text: r.texto });
          });
        }}
      />
      <Botao rotulo="Trocar imagem" icone="image" aoClicar={() => arquivo.current?.click()} />
      <Botao
        rotulo="Escolher modelo"
        icone="users"
        aoClicar={() => {
          setEscolhendoModelo(true);
        }}
      />
      {mestre && (
        <>
          <Botao
            rotulo={token.oculto ? 'Revelar para os jogadores' : 'Ocultar dos jogadores'}
            icone={token.oculto ? 'eyeoff' : 'eye'}
            ligado={token.oculto}
            aoClicar={() => {
              mudar({ oculto: !token.oculto });
            }}
          />
          <Botao
            rotulo="Remover"
            icone="trash"
            aoClicar={() => {
              confirmar({
                titulo: `Remover ${token.nome}?`,
                mensagem: `O token de ${token.nome} sai do mapa.`,
                rotulo: 'Remover',
                aoConfirmar: () => enviar({ type: 'token.delete', tokenId: token.id }).then(ok),
              });
            }}
          />
        </>
      )}
      {janela}
      <Modal
        open={escolhendoModelo}
        onClose={() => {
          setEscolhendoModelo(false);
        }}
        title={`Modelo para ${token.nome}`}
      >
        <SeletorDePronto
          itens={NPCS_PRONTOS}
          categorias={CATEGORIAS_DE_NPCS}
          rotulo="Modelos de NPC"
          escolhido={token.imagem}
          redondo
          aoEscolher={(id) => {
            setEscolhendoModelo(false);
            mudar({ imagem: id });
          }}
        />
      </Modal>
    </div>
  );
}

/** "Caixote" para um prop pronto; "Imagem" para um enviado. */
export const nomeDoProp = (prop: PropNaMesa) =>
  PROPS_PRONTOS.find((p) => p.id === prop.imagem)?.nome ?? 'Imagem';

export function BarraDoProp({
  prop,
  props,
  mapa,
  enviar,
  estilo,
  aoRemover,
}: {
  prop: PropNaMesa;
  props: PropNaMesa[];
  mapa: MapaNaMesa;
  enviar: Enviar;
  estilo: CSSProperties;
  aoRemover: () => void;
}) {
  const ok = useResposta();
  const { confirmar, janela } = useConfirmacao();
  const mudar = (
    campos: Omit<Extract<ComandoDaMesa, { type: 'prop.update' }>, 'type' | 'propId'>,
  ) => void enviar({ type: 'prop.update', propId: prop.id, ...campos }).then(ok);
  const celula = mapa.grade.celula;

  return (
    <div className="barra-do-item" role="toolbar" aria-label="Prop selecionado" style={estilo}>
      <span className="small barra-nome">{nomeDoProp(prop)}</span>
      <Botao
        rotulo="Girar 45 graus"
        icone="refresh"
        aoClicar={() => {
          mudar({ rotacao: girar(prop.rotacao) });
        }}
      />
      <Botao
        rotulo="Duplicar"
        icone="copy"
        aoClicar={() => {
          const ao = dentroDoMapa({ x: prop.x + celula, y: prop.y + celula }, mapa);
          void enviar({
            type: 'prop.create',
            imagem: prop.imagem,
            ...ao,
            tamanho: prop.tamanho,
            rotacao: prop.rotacao,
          }).then(ok);
        }}
      />
      <Botao
        rotulo={prop.travado ? 'Destravar' : 'Travar'}
        icone="lock"
        ligado={prop.travado}
        aoClicar={() => {
          mudar({ travado: !prop.travado });
        }}
      />
      <Botao
        rotulo="Trazer à frente"
        icone="layers"
        aoClicar={() => {
          mudar({ ordem: proximaOrdem(props) });
        }}
      />
      <Botao
        rotulo="Remover"
        icone="trash"
        aoClicar={() => {
          confirmar({
            titulo: `Remover ${nomeDoProp(prop)}?`,
            mensagem: 'O prop sai do mapa.',
            rotulo: 'Remover',
            aoConfirmar: () =>
              enviar({ type: 'prop.delete', propId: prop.id }).then((r) => {
                if (ok(r)) aoRemover();
              }),
          });
        }}
      />
      {janela}
    </div>
  );
}
