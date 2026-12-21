// O conteúdo das ferramentas de preparação do mestre na mesa: mapa, tokens e NPCs, breu, salas,
// pontos de interesse, pistas, névoa e props. Só o mestre chega aqui (Mesa/index.tsx confere).
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type {
  ComandoDaMesa,
  MapaDoCaso,
  MapaNaMesa,
  Membro,
  PassagemNaMesa,
  PersonagemNaMesa,
  PoiNaMesa,
  RespostaDoComando,
  VisaoDaMesa,
} from '@membrana/shared';
import type { PincelDoBreu } from '../../../mesa/Breu.tsx';
import type { Ponto } from '../../../mesa/camera.ts';
import { jogadoresPorCena } from '../../../mesa/divisaoDoGrupo.ts';
import { MapaUpload } from '../../../mesa/MapaUpload.tsx';
import { FerramentaDoBreu } from '../../../mesa/painel/Breu.tsx';
import { FerramentaDaNevoa, type PincelDaNevoa } from '../../../mesa/painel/Nevoa.tsx';
import { NovoProp } from '../../../mesa/painel/NovoProp.tsx';
import { Npcs } from '../../../mesa/painel/Npcs.tsx';
import { ehPortaDoMestre } from '../../../mesa/passagens.ts';
import {
  FerramentaDePassagens,
  type AoDesenharArea,
  type AoEscolherPonto,
} from '../../../mesa/painel/Passagens.tsx';
import { FerramentaDePistas } from '../../../mesa/painel/Pistas.tsx';
import { FerramentaDaTrilha } from '../../../mesa/painel/Trilha.tsx';
import { FerramentaDeSalas, type TracoDaSala } from '../../../mesa/Salas.tsx';
import { EditorPoi } from '../../../mestre/EditorPoi.tsx';
import type { Ferramenta } from '../ferramentas.ts';

/** O estado da ferramenta de salas: o traço, a sala nova e a sala sendo reajustada. */
export interface EdicaoDeSalas {
  traco: TracoDaSala;
  setTraco: (traco: TracoDaSala) => void;
  nomeNova: string;
  setNomeNova: (nome: string) => void;
  adicionando: boolean;
  alternarAdicionando: () => void;
  emReajusteId: string | null;
  reajustar: (salaId: string | null) => void;
  mostrarNoMapa: (salaId: string) => void;
  setHoverId: (salaId: string | null) => void;
}

export interface FerramentaDoMestreProps {
  ferramenta: Exclude<Ferramenta, 'dados' | 'testes'>;
  campanhaId: string;
  visao: VisaoDaMesa;
  /** A visão, se houver mapa na mesa. */
  comMapa: (VisaoDaMesa & { mapa: MapaNaMesa }) | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  centroRef: RefObject<Ponto | null>;
  nomes: Readonly<Record<string, string>>;
  personagens: readonly PersonagemNaMesa[];
  mapasDoCaso: MapaDoCaso[];
  /** Quem é do caso: com o grupo dividido, a árvore de cenas mostra quem está em cada uma. */
  membros?: readonly Membro[];
  /** Uma cena foi criada, editada ou apagada na ferramenta Mapa e grade. */
  aoMudarCenas?: () => void;
  pincel: PincelDoBreu;
  setPincel: Dispatch<SetStateAction<PincelDoBreu>>;
  pincelDaNevoa: PincelDaNevoa;
  setPincelDaNevoa: (pincel: PincelDaNevoa) => void;
  salas: EdicaoDeSalas;
  aoTrazerGrupo: () => void;
  /** Escolher no mapa onde fica o ponto de interesse ou a pista. */
  aoEscolherPoi: (aoClicar: (ponto: Ponto) => void) => void;
  aoEscolherPista: (aoClicar: (ponto: Ponto) => void) => void;
  /** Escolher no mapa onde fica a passagem nova, ou desenhar a área dela (issue 230). */
  aoEscolherPassagem: AoEscolherPonto;
  aoDesenharPassagem: AoDesenharArea;
  pistaEmEdicao?: { pistaId: string; seq: number } | null;
}

export function FerramentaDoMestre({
  ferramenta,
  campanhaId,
  visao,
  comMapa,
  enviar,
  centroRef,
  nomes,
  personagens,
  mapasDoCaso,
  membros = [],
  aoMudarCenas,
  pincel,
  setPincel,
  pincelDaNevoa,
  setPincelDaNevoa,
  salas,
  aoTrazerGrupo,
  aoEscolherPoi,
  aoEscolherPista,
  aoEscolherPassagem,
  aoDesenharPassagem,
  pistaEmEdicao = null,
}: FerramentaDoMestreProps) {
  switch (ferramenta) {
    case 'mapa':
      return (
        <MapaUpload
          campanhaId={campanhaId}
          mapaNaMesa={visao.mapa}
          enviar={enviar}
          dividido={visao.grupoDividido === true}
          jogadoresPorCena={jogadoresPorCena(visao, membros)}
          {...(aoMudarCenas && { aoMudarCenas })}
        />
      );
    case 'tokens':
      return (
        <Npcs
          campanhaId={campanhaId}
          visao={visao}
          enviar={enviar}
          centroRef={centroRef}
          nomes={nomes}
          aoTrazerGrupo={aoTrazerGrupo}
        />
      );
    case 'breu':
      return comMapa ? (
        <FerramentaDoBreu
          visao={comMapa}
          pincel={pincel}
          aoMudarPincel={setPincel}
          enviar={enviar}
        />
      ) : null;
    case 'salas':
      return comMapa ? (
        <FerramentaDeSalas
          salas={visao.salas ?? []}
          traco={salas.traco}
          nomeNovaSala={salas.nomeNova}
          aoMudarTraco={salas.setTraco}
          aoMudarNomeNovaSala={salas.setNomeNova}
          enviar={enviar}
          aoMostrarNoMapa={salas.mostrarNoMapa}
          adicionandoSala={salas.adicionando}
          aoAlternarAdicionando={salas.alternarAdicionando}
          salaEmReajusteId={salas.emReajusteId}
          aoReajustarTamanho={salas.reajustar}
          aoHoverSala={salas.setHoverId}
        />
      ) : null;
    case 'guia':
      return (
        <EditorPoi
          salas={visao.salas ?? []}
          pois={visao.pois.filter((p): p is PoiNaMesa => 'contextoMestre' in p)}
          temMapa={Boolean(comMapa)}
          mapa={comMapa?.mapa ?? null}
          mapas={mapasDoCaso}
          aoExecutar={enviar}
          aoEscolherNoMapa={aoEscolherPoi}
        />
      );
    case 'pistas':
      return (
        <FerramentaDePistas
          campanhaId={campanhaId}
          pistas={visao.pistas.filter((p) => 'notaMestre' in p)}
          pistasDoCaso={visao.pistasDoCaso ?? []}
          inventario={visao.inventario}
          personagens={personagens}
          temMapa={Boolean(comMapa)}
          mapa={comMapa?.mapa ?? null}
          enviar={enviar}
          centroRef={centroRef}
          aoEscolherNoMapa={aoEscolherPista}
          pistaEmEdicao={pistaEmEdicao}
        />
      );
    case 'passagens':
      return (
        <FerramentaDePassagens
          passagens={visao.passagens.filter((p): p is PassagemNaMesa => 'destinoMapaId' in p)}
          portas={(visao.portas ?? []).filter(ehPortaDoMestre)}
          salas={visao.salas ?? []}
          breu={visao.breu}
          mapa={comMapa?.mapa ?? null}
          cenas={mapasDoCaso}
          enviar={enviar}
          aoEscolherNoMapa={aoEscolherPassagem}
          aoDesenharNoMapa={aoDesenharPassagem}
        />
      );
    case 'nevoa':
      return (
        <FerramentaDaNevoa
          nivel={visao.nevoa}
          areas={visao.nevoaAreas}
          temMapa={comMapa !== null}
          pincel={pincelDaNevoa}
          aoMudarPincel={setPincelDaNevoa}
          enviar={enviar}
        />
      );
    case 'trilha':
      return <FerramentaDaTrilha campanhaId={campanhaId} trilha={visao.trilha} enviar={enviar} />;
    case 'props':
      return (
        <NovoProp campanhaId={campanhaId} enviar={enviar} centroRef={centroRef} visao={visao} />
      );
  }
}
