// A aba NPCs do mestre na mesa: o lugar de criar os NPCs do caso e pô-los no mapa. Cada NPC fica
// no Escudo (Ameaças e NPCs), com a arte e o tamanho do token e, se quiser, a ficha de combate;
// então ele continua lá para as próximas sessões e entra no combate pela ficha (o token leva o nome
// do NPC, que é como o combate os junta). O formulário é o mesmo do Escudo (FormularioDoNpc); aqui
// há também "Salvar e pôr no mapa". A rolagem fica na aba Fichas e no Escudo.
import { useState, type RefObject } from 'react';
import type {
  BlocoDoEscudo,
  ComandoDaMesa,
  RespostaDoComando,
  VisaoDaMesa,
} from '@membrana/shared';
import { FormularioDoNpc, RostoDoNpc } from '../../mestre/FormularioDoNpc.tsx';
import { investigacaoParaOToken } from '../../mestre/CamposDeInvestigacao.tsx';
import { Button, Checkbox, Icon, Modal, Tag, useToast } from '../../ui/index.ts';
import type { Ponto } from '../camera.ts';
import { pontoLivre } from '../interacao.ts';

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
                <RostoDoNpc npc={npc} />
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
