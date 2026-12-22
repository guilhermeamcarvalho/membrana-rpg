// O que a paleta de comandos (Ctrl+K, issue 245) oferece agora, conforme o papel e a cena:
// ferramentas, ações comuns, as cenas do caso (mestre) e o que está na cena (tokens, salas, pontos
// e pistas). Cada item só chama a ação que a página da Mesa passou.
import type { MapaDoCaso, TokenNaMesa, VisaoDaMesa } from '@membrana/shared';
import type { ItemDaPaleta } from '../../mesa/paleta.ts';
import type { ModoDoPalco } from '../../mesa/medicao.ts';
import { FERRAMENTAS, type Ferramenta } from './ferramentas.ts';

export interface AcoesDaPaleta {
  trocarModo: (modo: ModoDoPalco) => void;
  abrirFerramenta: (ferramenta: Ferramenta) => void;
  iniciarCombate: () => void;
  encerrarCombate: () => void;
  proximoTurno: () => void;
  trazerGrupo: () => void;
  enquadrarMapa: () => void;
  abrirAtalhos: () => void;
  /** Modo Foco (H), a própria ficha (C, jogador) e o Escudo numa nova guia (E, mestre): issue 246. */
  alternarFoco: () => void;
  abrirMinhaFicha: () => void;
  abrirEscudo: () => void;
  trocarCena: (mapaId: string) => void;
  focarToken: (token: TokenNaMesa) => void;
  focarSala: (salaId: string) => void;
  abrirPoi: (poiId: string) => void;
  abrirPista: (pistaId: string) => void;
}

export interface ContextoDaPaleta {
  /** A visão do palco (com "Ver como", a do jogador escolhido). */
  visao: VisaoDaMesa;
  mestre: boolean;
  /** No celular, as ferramentas de preparar não abrem (4.17). */
  celular: boolean;
  /** O jogador tem personagem no caso (a ficha abre na gaveta). */
  temFicha: boolean;
  /** Há um combate em andamento (ou a iniciativa sendo rolada): não se inicia outro. */
  combateAtivo: boolean;
  iniciativaEmCurso: boolean;
  mapasDoCaso: readonly MapaDoCaso[];
  acoes: AcoesDaPaleta;
}

const ICONES_DOS_MODOS = {
  mover: 'hand',
  medir: 'ruler',
  marcar: 'target',
  area: 'area',
} as const;

const MODOS: { modo: ModoDoPalco; titulo: string; tecla: string }[] = [
  { modo: 'mover', titulo: 'Mover', tecla: 'V' },
  { modo: 'medir', titulo: 'Medir distância', tecla: 'M' },
  { modo: 'marcar', titulo: 'Marcar um ponto para todos', tecla: 'P' },
  { modo: 'area', titulo: 'Pôr molde de área', tecla: 'X' },
];

export function comandosDaPaleta(c: ContextoDaPaleta): ItemDaPaleta[] {
  const { visao, mestre, acoes } = c;
  const temMapa = Boolean(visao.mapa);
  const itens: ItemDaPaleta[] = [];

  if (temMapa) {
    for (const m of MODOS) {
      itens.push({
        id: `modo:${m.modo}`,
        titulo: m.titulo,
        secao: 'Ferramentas',
        dica: m.tecla,
        icone: ICONES_DOS_MODOS[m.modo],
        executar: () => {
          acoes.trocarModo(m.modo);
        },
      });
    }
  }
  for (const f of FERRAMENTAS) {
    if (f.soMestre && (!mestre || c.celular)) continue;
    if (f.comMapa && !temMapa) continue;
    itens.push({
      id: `ferramenta:${f.id}`,
      titulo: f.titulo,
      secao: 'Ferramentas',
      dica: f.tecla.toUpperCase(),
      icone: f.icone,
      palavras: f.curto,
      executar: () => {
        acoes.abrirFerramenta(f.id);
      },
    });
  }

  const acao = (id: string, titulo: string, executar: () => void, extra = {}) => {
    itens.push({ id: `acao:${id}`, titulo, secao: 'Ações', executar, ...extra });
  };
  if (mestre && !c.combateAtivo && !c.iniciativaEmCurso) {
    acao('iniciar-combate', 'Iniciar combate', acoes.iniciarCombate, { icone: 'sword' });
  }
  if (mestre && c.combateAtivo) {
    acao('proximo-turno', 'Próximo turno', acoes.proximoTurno, { icone: 'next', dica: ']' });
    acao('encerrar-combate', 'Encerrar combate', acoes.encerrarCombate, { icone: 'flag' });
  }
  if (mestre && temMapa) {
    acao('trazer-grupo', 'Trazer o grupo', acoes.trazerGrupo, {
      icone: 'users',
      palavras: 'reunir jogadores',
    });
  }
  if (temMapa) {
    acao('enquadrar', 'Enquadrar mapa', acoes.enquadrarMapa, {
      icone: 'map',
      palavras: 'ver o mapa inteiro zoom',
    });
  }
  acao('atalhos', 'Atalhos do teclado', acoes.abrirAtalhos, { dica: '?', palavras: 'ajuda' });
  if (!c.celular) {
    acao('foco', 'Modo Foco', acoes.alternarFoco, {
      icone: 'eye',
      dica: 'H',
      palavras: 'cinema esconder interface',
    });
  }
  if (!mestre && c.temFicha) {
    acao('minha-ficha', 'Minha ficha', acoes.abrirMinhaFicha, { icone: 'user', dica: 'C' });
  }
  if (mestre) {
    acao('escudo', 'Escudo', acoes.abrirEscudo, {
      icone: 'shield',
      dica: 'E',
      palavras: 'ameacas relogios',
    });
  }

  if (mestre) {
    for (const m of c.mapasDoCaso) {
      if (m.id === visao.mapa?.id) continue;
      itens.push({
        id: `cena:${m.id}`,
        titulo: m.nome,
        secao: 'Cenas',
        icone: 'map',
        palavras: 'trocar cena mapa',
        executar: () => {
          acoes.trocarCena(m.id);
        },
      });
    }
  }

  if (temMapa) {
    for (const t of visao.tokens) {
      itens.push({
        id: `token:${t.id}`,
        titulo: t.nome,
        secao: 'Na cena',
        icone: 'token',
        palavras: t.personagemId ? 'token personagem' : 'token npc',
        executar: () => {
          acoes.focarToken(t);
        },
      });
    }
    for (const s of visao.salas ?? []) {
      itens.push({
        id: `sala:${s.id}`,
        titulo: s.nome,
        secao: 'Na cena',
        icone: 'door',
        palavras: 'sala',
        executar: () => {
          acoes.focarSala(s.id);
        },
      });
    }
    for (const p of visao.pois) {
      itens.push({
        id: `poi:${p.id}`,
        titulo: `${String(p.numero)}. ${p.nome}`,
        secao: 'Na cena',
        icone: 'pin',
        palavras: 'ponto de interesse poi',
        executar: () => {
          acoes.abrirPoi(p.id);
        },
      });
    }
    for (const p of visao.pistas) {
      // A pista que o jogador ainda não descobriu não tem título: não entra (nem como existência).
      if (!('titulo' in p)) continue;
      itens.push({
        id: `pista:${p.id}`,
        titulo: p.titulo,
        secao: 'Na cena',
        icone: 'clue',
        palavras: 'pista',
        executar: () => {
          acoes.abrirPista(p.id);
        },
      });
    }
  }
  return itens;
}
