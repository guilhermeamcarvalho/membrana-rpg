// Grupo dividido (issue 233) na tela do mestre: a chave, o aviso de que nem todos estão na cena que
// ele olha (com "Reunir grupo nesta cena"), os jogadores de cada cena na árvore e a etiqueta da cena
// de origem na conversa e no registro.
import { useState } from 'react';
import type { CenaDeOrigem, ComandoDaMesa, Membro, RespostaDoComando } from '@membrana/shared';
import { iniciais } from '../casos/formatos.ts';
import { Avatar, Button, Icon, Switch, useToast } from '../ui/index.ts';
import { textoDoResumo, type ResumoDaVisao } from './divisaoDoGrupo.ts';

type Enviar = (comando: ComandoDaMesa) => Promise<RespostaDoComando>;

/** Quantos rostos aparecem antes do "+N". */
const MAX_ROSTOS = 4;

/** Os jogadores que estão numa cena, em rostos pequenos. */
export function JogadoresNaCena({ jogadores }: { jogadores: readonly Membro[] }) {
  if (jogadores.length === 0) return null;
  const nomes = jogadores.map((j) => j.nome).join(', ');
  const sobram = jogadores.length - MAX_ROSTOS;
  return (
    <span className="jogadores-na-cena" role="group" aria-label={`Nesta cena: ${nomes}`}>
      {jogadores.slice(0, MAX_ROSTOS).map((j) => (
        <Avatar key={j.id} initials={iniciais(j.nome)} name={j.nome} tone="blue" size="sm" />
      ))}
      {sobram > 0 && (
        <span className="jogadores-na-cena-mais" title={nomes}>
          +{sobram}
        </span>
      )}
    </span>
  );
}

/** A cena de onde veio uma mensagem ou rolagem, com o grupo dividido. */
export function SeloDaCena({ cena }: { cena?: CenaDeOrigem | undefined }) {
  if (!cena) return null;
  return (
    <span className="tag ink selo-da-cena" title={`Veio de ${cena.nome}`}>
      <Icon name="map" size="sm" />
      {cena.nome}
    </span>
  );
}

function useComando(enviar: Enviar, falha: string) {
  const avisos = useToast();
  const [enviando, setEnviando] = useState(false);
  async function mandar(comando: ComandoDaMesa) {
    setEnviando(true);
    const r = await enviar(comando);
    setEnviando(false);
    if (!r.ok) avisos.show({ type: 'err', title: falha, text: r.motivo });
    return r.ok;
  }
  return { enviando, mandar };
}

/** "Reunir grupo nesta cena": todos os jogadores vêm para a cena que o mestre olha. */
export function BotaoReunir({ enviar, size = 'sm' }: { enviar: Enviar; size?: 'sm' | 'md' }) {
  const { enviando, mandar } = useComando(enviar, 'Não deu para reunir o grupo');
  return (
    <Button
      size={size}
      variant="primary"
      icon={<Icon name="users" size="sm" />}
      loading={enviando}
      onClick={() => void mandar({ type: 'group.reunite' })}
    >
      Reunir grupo nesta cena
    </Button>
  );
}

/**
 * O aviso do mestre, no alto do mapa, quando nem todos estão na cena que ele olha:
 * "Visualizando Porão · 2 jogadores aqui, 2 em Térreo".
 */
export function AvisoDoGrupoDividido({
  resumo,
  nomeDaCena,
  enviar,
}: {
  resumo: ResumoDaVisao | null;
  nomeDaCena: string;
  enviar: Enviar;
}) {
  if (!resumo) return null;
  return (
    <div className="mesa-aviso-grupo" role="status">
      <Icon name="users" size="sm" />
      <span className="small">{textoDoResumo(resumo, nomeDaCena)}</span>
      <BotaoReunir enviar={enviar} />
    </div>
  );
}

/** A chave do mestre, no painel Grupo: ligar e desligar o grupo dividido. */
export function ChaveDoGrupoDividido({ ligado, enviar }: { ligado: boolean; enviar: Enviar }) {
  const { enviando, mandar } = useComando(
    enviar,
    ligado ? 'Não deu para reunir o grupo' : 'Não deu para dividir o grupo',
  );
  return (
    <section className="col mesa-bloco" aria-label="Grupo dividido" style={{ gap: 6 }}>
      <span className="lab">Grupo dividido</span>
      <Switch
        checked={ligado}
        disabled={enviando}
        label="Permitir grupo dividido"
        onChange={(ativo) => void mandar({ type: 'group.split', ativo })}
      />
      <p className="small muted">
        {ligado
          ? 'Cada jogador fica na cena em que está; trocar de cena muda só a sua visão. Desligar reúne todos aqui.'
          : 'Ligado, quem atravessa uma passagem vai sozinho, e você olha qualquer cena sem puxar ninguém.'}
      </p>
    </section>
  );
}

/**
 * Por jogador, no painel Grupo: em que cena ele está, "Ir para a cena dele" e "Puxar para a minha
 * cena". Na mesma cena do mestre, só o nome dela.
 */
export function CenaDoJogador({
  nome,
  usuarioId,
  cenaId,
  nomeDaCena,
  minhaCena,
  enviar,
}: {
  nome: string;
  usuarioId: string;
  cenaId: string | null;
  nomeDaCena: (mapaId: string) => string;
  minhaCena: string | null;
  enviar: Enviar;
}) {
  const nomeDaCenaDele = cenaId === null ? 'nenhuma cena' : nomeDaCena(cenaId);
  const ir = useComando(enviar, 'Não deu para trocar de cena');
  const puxar = useComando(enviar, 'Não deu para puxar o jogador');
  const aqui = cenaId === minhaCena;
  return (
    <div className="row between grupo-cena" style={{ gap: 6 }}>
      <span className={aqui ? 'small muted' : 'small gold'}>
        {aqui ? `Aqui: ${nomeDaCenaDele}` : `Em ${nomeDaCenaDele}`}
      </span>
      {!aqui && cenaId !== null && (
        <span className="row" style={{ gap: 2 }}>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="eye" size="sm" />}
            aria-label={`Ir para a cena de ${nome}`}
            title={`Ir para ${nomeDaCenaDele}, sem puxar ninguém`}
            loading={ir.enviando}
            onClick={() => void ir.mandar({ type: 'map.activate', mapaId: cenaId })}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="hand" size="sm" />}
            aria-label={`Puxar ${nome} para minha cena`}
            title={`Puxar ${nome} para a cena que você olha`}
            loading={puxar.enviando}
            onClick={() => void puxar.mandar({ type: 'group.pull', usuarioId })}
          />
        </span>
      )}
    </div>
  );
}
