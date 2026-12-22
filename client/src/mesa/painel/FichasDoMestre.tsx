// A aba lateral do mestre na mesa: como a do jogador, mas com todas as fichas. No topo, ele escolhe
// o que ver: o resumo do Grupo, a ficha de qualquer personagem da mesa (dos jogadores e os dele,
// os NPCs com ficha completa) ou uma ameaça do Escudo. A ficha abre no mesmo cartão do jogador
// (PV, PD, testes rápidos, ficha completa), e a ameaça, com a rolagem secreta. Em tudo valem os
// dados do mestre (virtuais ou físicos, dadosDoMestre.ts).
import { useState } from 'react';
import { Link } from 'react-router';
import {
  type CampanhaDetalhe,
  type BlocoDoEscudo,
  type ComandoDaMesa,
  type FichaDeAmeaca,
  type Membro,
  type PersonagemNaMesa,
  type PresencaNaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import { RoladorDeAmeaca } from '../../pages/Escudo/Ameacas.tsx';
import { primeiroNome } from '../../personagens/formatos.ts';
import { linkDaCampanha, EM_NOVA_GUIA } from '../../casos/formatos.ts';
import { Button, cx, Icon, Note, Tag } from '../../ui/index.ts';
import { temFicha, type AmeacaComFicha } from '../ameacas.ts';
import { useDadosDoMestre } from '../dadosDoMestre.ts';
import { CartaoDoPersonagem } from './CartaoDoPersonagem.tsx';
import { Grupo } from './Grupo.tsx';
import type { DivisaoDoGrupo } from '../divisaoDoGrupo.ts';

/** O que está aberto: o grupo, uma ficha (`p:<id>`) ou uma ameaça (`a:<id>`). */
type Escolha = 'grupo' | `p:${string}` | `a:${string}`;

export interface FichasDoMestreProps {
  caso: CampanhaDetalhe | null;
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  online: readonly PresencaNaMesa[];
  versaoPersonagens: Readonly<Record<string, number>>;
  /** As ameaças e NPCs anotados no Escudo (useAmeacasDoEscudo), com ou sem ficha. */
  ameacas: readonly BlocoDoEscudo[];
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoAbrirDadosAvulsos: () => void;
  aoAbrirTestesDaFicha: () => void;
  /** O grupo dividido (issue 233), para o painel Grupo. */
  divisao?: DivisaoDoGrupo | undefined;
}

const NOME_DO_PATAMAR = { capanga: 'Capanga', tenente: 'Tenente', chefe: 'Chefe' } as const;

/** As perícias que a ficha curta da ameaça tem, em uma linha: "Luta d10 · Percepção d8". */
function periciasDaAmeaca(ficha: FichaDeAmeaca): string {
  const nomes = {
    acrobacia: 'Acrobacia',
    luta: 'Luta',
    pontaria: 'Pontaria',
    percepcao: 'Percepção',
    furtividade: 'Furtividade',
    vigor: 'Vigor',
    disciplina: 'Disciplina',
  } as const;
  return (Object.keys(nomes) as (keyof typeof nomes)[])
    .flatMap((id) => (ficha[id] ? [`${nomes[id]} ${ficha[id]}`] : []))
    .join(' · ');
}

/** Anotada no Escudo sem ficha de combate: o texto dela e o caminho para montar a ficha. */
export function AmeacaSemFicha({
  ameaca,
  campanhaId,
}: {
  ameaca: BlocoDoEscudo;
  campanhaId?: string;
}) {
  return (
    <div className="col jogador-ficha" style={{ gap: 8 }}>
      <b className="h3">{ameaca.titulo}</b>
      {ameaca.texto && <p className="doc small muted">{ameaca.texto}</p>}
      <Note>
        Sem ficha de combate. Monte a ficha no Escudo (atributos, perícias e PV) para rolar por{' '}
        {ameaca.titulo} e pô-lo no combate.
      </Note>
      {campanhaId && (
        <Link
          className="btn sm mesa-link-painel"
          to={linkDaCampanha(campanhaId, 'escudo')}
          {...EM_NOVA_GUIA}
        >
          <Icon name="shield" size="sm" />
          Abrir o Escudo
        </Link>
      )}
    </div>
  );
}

export function CartaoDeAmeaca({ ameaca }: { ameaca: AmeacaComFicha }) {
  // O modo (virtual ou físico) se escolhe no painel Dados e testes; aqui só se usa.
  const [modo] = useDadosDoMestre();
  const { ficha } = ameaca;
  return (
    <div className="col jogador-ficha" style={{ gap: 8 }}>
      <div className="row between" style={{ gap: 8, alignItems: 'center' }}>
        <b className="h3">{ameaca.titulo}</b>
        {ficha.patamar && <Tag tone="red">{NOME_DO_PATAMAR[ficha.patamar]}</Tag>}
      </div>
      <span className="small">
        Físico {ficha.fisico} · Mente {ficha.mente} · Emoção {ficha.emocao}
      </span>
      <span className="small muted">
        PV {ficha.pvMax}
        {ficha.rd ? ` · Proteção ${String(ficha.rd)}` : ''}
      </span>
      <span className="small muted">{periciasDaAmeaca(ficha)}</span>
      {ficha.ataques && <span className="small">{ficha.ataques}</span>}
      {ameaca.texto && <p className="doc small muted">{ameaca.texto}</p>}
      <hr className="hr" />
      <RoladorDeAmeaca nome={ameaca.titulo} ficha={ficha} fisico={modo === 'fisico'} />
    </div>
  );
}

export function FichasDoMestre({
  caso,
  membros,
  personagens,
  online,
  versaoPersonagens,
  ameacas,
  enviar,
  aoAbrirDadosAvulsos,
  aoAbrirTestesDaFicha,
  divisao,
}: FichasDoMestreProps) {
  const [escolha, setEscolha] = useState<Escolha>('grupo');
  // Com muitas ameaças, a lista recolhe (e, aberta, tem altura máxima com rolagem).
  const [ameacasAbertas, setAmeacasAbertas] = useState(true);
  const [modo, trocar] = useDadosDoMestre();
  const mestres = new Set(membros.filter((m) => m.papel === 'mestre').map((m) => m.id));

  // A ficha ou ameaça escolhida pode sumir (saiu do caso, foi apagada do Escudo): volta ao grupo.
  const personagem = escolha.startsWith('p:')
    ? personagens.find((p) => `p:${p.id}` === escolha)
    : undefined;
  const ameaca = escolha.startsWith('a:')
    ? ameacas.find((a) => `a:${a.id}` === escolha)
    : undefined;
  const aberta: Escolha = personagem || ameaca ? escolha : 'grupo';

  function chip(id: Escolha, rotulo: string, detalhe?: string) {
    const ligado = aberta === id;
    return (
      <button
        key={id}
        type="button"
        className={cx('chip', ligado && 'on')}
        aria-pressed={ligado}
        aria-label={detalhe ? `${rotulo} · ${detalhe}` : undefined}
        onClick={() => {
          setEscolha(id);
        }}
      >
        {rotulo}
        {detalhe && <span className="muted"> · {detalhe}</span>}
      </button>
    );
  }

  return (
    <div className="col jogador-secao" style={{ gap: 12 }}>
      <div className="col" style={{ gap: 6 }} role="group" aria-label="Fichas da mesa">
        <div className="prontos-categorias">
          {chip('grupo', 'Grupo')}
          {personagens.map((p) =>
            chip(
              `p:${p.id}`,
              primeiroNome(p.nome) || p.nome,
              mestres.has(p.donoId) ? 'NPC' : undefined,
            ),
          )}
        </div>
        {ameacas.length > 0 && (
          <>
            <button
              type="button"
              className="row between dados-cabeca"
              aria-expanded={ameacasAbertas}
              onClick={() => {
                setAmeacasAbertas((aberta) => !aberta);
              }}
            >
              <span className="lab">Ameaças ({ameacas.length})</span>
              <Icon
                name="down"
                size="sm"
                className={cx('dados-seta', ameacasAbertas && 'aberta')}
              />
            </button>
            {ameacasAbertas && (
              <div className="prontos-categorias mesa-ameacas-lista">
                {ameacas.map((a) =>
                  chip(`a:${a.id}`, a.titulo, temFicha(a) ? undefined : 'sem ficha'),
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div className="col mesa-bloco" style={{ gap: 10 }}>
        {personagem ? (
          <CartaoDoPersonagem
            key={personagem.id}
            personagemId={personagem.id}
            versao={versaoPersonagens[personagem.id] ?? 0}
            caso={caso}
            dadosDoMestre={{ modo, trocar }}
            enviar={enviar}
            aoAbrirDadosAvulsos={aoAbrirDadosAvulsos}
            aoAbrirTestesDaFicha={aoAbrirTestesDaFicha}
          />
        ) : ameaca ? (
          temFicha(ameaca) ? (
            <CartaoDeAmeaca key={ameaca.id} ameaca={ameaca} />
          ) : (
            <AmeacaSemFicha
              key={ameaca.id}
              ameaca={ameaca}
              {...(caso && { campanhaId: caso.id })}
            />
          )
        ) : (
          <>
            <div className="jogador-acoes-rodape">
              <Button
                size="sm"
                className="mesa-btn-secundario"
                icon={<Icon name="dice" size="sm" />}
                onClick={aoAbrirDadosAvulsos}
              >
                Dados avulsos
              </Button>
              <Button
                size="sm"
                className="mesa-btn-secundario"
                icon={<Icon name="log" size="sm" />}
                onClick={aoAbrirTestesDaFicha}
              >
                Testes da ficha
              </Button>
            </div>
            <Grupo
              membros={membros}
              personagens={personagens}
              online={online.map((o) => o.id)}
              versaoPersonagens={versaoPersonagens}
              enviar={enviar}
              {...(divisao && { divisao })}
            />
          </>
        )}
      </div>
    </div>
  );
}
