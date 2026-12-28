import { describe, expect, it } from 'vitest';
import {
  modeloPadraoDoEscudo,
  type CaminhoDoSegredo,
  type NotasDoEscudo,
  type PistaNaMesa,
  type PoiNaMesa,
} from '@membrana/shared';
import { resolverCaminhos, resolverPistasDosPassos, type CenaParaCaminhos } from './caminhos.ts';

const poi = (campos: Partial<PoiNaMesa> & Pick<PoiNaMesa, 'id' | 'nome'>): PoiNaMesa => ({
  salaId: null,
  numero: 1,
  descricao: '',
  x: 10,
  y: 10,
  pericias: [{ periciaId: 'tecnologia' }],
  informacoes: [],
  desafio: null,
  contextoMestre: '',
  destinoMapaId: null,
  oculto: false,
  tokenId: null,
  ...campos,
});

const pista = (id: string, titulo: string): PistaNaMesa => ({
  id,
  titulo,
  texto: '',
  notaMestre: '',
  x: 5,
  y: 5,
  visivel: false,
  descoberta: false,
});

const radio = poi({
  id: 'poi_radio',
  nome: 'Rádio',
  informacoes: [
    {
      id: 'inf_1',
      periciaId: 'tecnologia',
      nivel: 8,
      texto: 'A fita ainda gira.',
      descoberta: true,
    },
    { id: 'inf_2', periciaId: 'tecnologia', nivel: 12, texto: 'Alguém trocou a fita.' },
  ],
});

// O ponto preso ao token do zelador: a cópia da investigação, com os mesmos ids de informação.
const doZelador = poi({
  id: 'poi_zel',
  nome: 'Zelador',
  tokenId: 'tok_zel',
  informacoes: [
    { id: 'inf_z', periciaId: 'intuicao', nivel: 7, texto: 'Ele desce lá toda noite.' },
  ],
});

const porao: CenaParaCaminhos = {
  mapaId: 'map_porao',
  nome: 'Porão',
  pois: [radio, doZelador],
  pistas: [pista('pst_mapa', 'Foto molhada')],
  tokens: [{ id: 'tok_zel', nome: ' zelador ', personagemId: null }],
  aberta: true,
};

function notasCom(caminhos: CaminhoDoSegredo[]): NotasDoEscudo {
  const modelo = modeloPadraoDoEscudo();
  return {
    ...modelo,
    ameacas: [
      {
        id: 'npc_zel',
        titulo: 'Zelador',
        texto: '',
        investigacao: {
          descricao: '',
          pericias: [{ periciaId: 'intuicao' }],
          informacoes: [
            { id: 'inf_z', periciaId: 'intuicao', nivel: 7, texto: 'Ele desce lá toda noite.' },
          ],
        },
      },
    ],
    segredos: modelo.segredos.map((s) => ({ ...s, caminhos })),
  };
}

const resolver = (
  caminhos: CaminhoDoSegredo[],
  { cenas = [porao], comAlguem = [] as { pistaId: string }[] } = {},
) =>
  resolverCaminhos(
    notasCom(caminhos),
    cenas,
    [{ id: 'pst_caso', titulo: 'Bilhete', texto: '', notaMestre: '' }],
    comAlguem,
  )['seg_1'] ?? [];

const doPoi = (infoId: string, extra: Partial<CaminhoDoSegredo> = {}): CaminhoDoSegredo =>
  ({
    tipo: 'poi',
    mapaId: 'map_porao',
    poiId: 'poi_radio',
    infoId,
    rotulo: 'Rádio',
    ...extra,
  }) as CaminhoDoSegredo;

describe('resolverCaminhos', () => {
  it('informação de ponto: achada quando descoberta, pendente antes, com perícia, DT e origem', () => {
    const [achado, pendente] = resolver([doPoi('inf_1'), doPoi('inf_2')]);
    expect(achado).toMatchObject({
      estado: 'achado',
      origem: 'Porão · Rádio',
      texto: 'A fita ainda gira.',
      periciaId: 'tecnologia',
      nivel: 8,
    });
    expect(pendente?.estado).toBe('pendente');
  });

  it('informação de ponto: some com a informação, com o ponto ou com a cena, e mostra o rótulo', () => {
    const r = resolver([doPoi('inf_x', { rotulo: 'A fala apagada' }), doPoi('inf_1')], {
      cenas: [{ ...porao, pois: [] }],
    });
    expect(r[0]).toMatchObject({ estado: 'sumiu', origem: '', texto: 'A fala apagada' });
    expect(r[1]?.estado).toBe('sumiu');
    expect(resolver([doPoi('inf_1')], { cenas: [] })[0]?.estado).toBe('sumiu');
  });

  it('informação de ponto: acha o ponto mesmo que a cena guardada não seja mais a dele', () => {
    expect(resolver([doPoi('inf_1', { mapaId: 'map_outra' })])[0]?.estado).toBe('achado');
  });

  it('informação de NPC: achada quando descoberta em algum token dele (nome sem caixa e espaços)', () => {
    const caminho: CaminhoDoSegredo = {
      tipo: 'npc',
      npcId: 'npc_zel',
      infoId: 'inf_z',
      rotulo: 'Zelador',
    };
    expect(resolver([caminho])[0]).toMatchObject({
      estado: 'pendente',
      origem: 'Zelador',
      texto: 'Ele desce lá toda noite.',
      periciaId: 'intuicao',
      nivel: 7,
    });
    const descoberto: CenaParaCaminhos = {
      ...porao,
      pois: [
        {
          ...doZelador,
          informacoes: doZelador.informacoes.map((i) => ({ ...i, descoberta: true })),
        },
      ],
    };
    expect(resolver([caminho], { cenas: [descoberto] })[0]?.estado).toBe('achado');
  });

  it('informação de NPC: um token com outro nome não conta; o NPC ou a informação apagados somem', () => {
    const caminho: CaminhoDoSegredo = {
      tipo: 'npc',
      npcId: 'npc_zel',
      infoId: 'inf_z',
      rotulo: 'Zelador',
    };
    const outroNome: CenaParaCaminhos = {
      ...porao,
      pois: [
        {
          ...doZelador,
          informacoes: doZelador.informacoes.map((i) => ({ ...i, descoberta: true })),
        },
      ],
      tokens: [{ id: 'tok_zel', nome: 'Vigia', personagemId: null }],
    };
    expect(resolver([caminho], { cenas: [outroNome] })[0]?.estado).toBe('pendente');
    expect(resolver([{ ...caminho, npcId: 'npc_x' }])[0]?.estado).toBe('sumiu');
    expect(resolver([{ ...caminho, infoId: 'inf_x' }])[0]?.estado).toBe('sumiu');
  });

  it('pista: achada quando alguém tem, pendente no mapa ou no caso, e some quando apagada', () => {
    const doMapa: CaminhoDoSegredo = { tipo: 'pista', pistaId: 'pst_mapa', rotulo: 'Foto' };
    const doCaso: CaminhoDoSegredo = { tipo: 'pista', pistaId: 'pst_caso', rotulo: 'Bilhete' };
    const apagada: CaminhoDoSegredo = { tipo: 'pista', pistaId: 'pst_x', rotulo: 'Recibo' };
    const r = resolver([doMapa, doCaso, apagada]);
    expect(r[0]).toMatchObject({
      estado: 'pendente',
      origem: 'Porão · Pista',
      texto: 'Foto molhada',
    });
    expect(r[1]).toMatchObject({ estado: 'pendente', origem: 'Pista do caso', texto: 'Bilhete' });
    expect(r[2]).toMatchObject({ estado: 'sumiu', texto: 'Recibo' });
    expect(resolver([doCaso], { comAlguem: [{ pistaId: 'pst_caso' }] })[0]?.estado).toBe('achado');
  });

  it('pista apagada que alguém tem continua achada', () => {
    const apagada: CaminhoDoSegredo = { tipo: 'pista', pistaId: 'pst_x', rotulo: 'Recibo' };
    expect(resolver([apagada], { comAlguem: [{ pistaId: 'pst_x' }] })[0]).toMatchObject({
      estado: 'achado',
      texto: 'Recibo',
    });
  });

  it('segredo sem caminhos fica de fora', () => {
    const notas = { ...modeloPadraoDoEscudo() };
    expect(resolverCaminhos(notas, [porao], [], [])).toEqual({});
  });
});

describe('resolverPistasDosPassos', () => {
  const sotao: CenaParaCaminhos = {
    mapaId: 'map_sotao',
    nome: 'Sótão',
    pois: [],
    pistas: [pista('pst_sotao', 'Vela apagada')],
    tokens: [],
    aberta: false,
  };

  function notasComPassos(pistaIds: string[]): NotasDoEscudo {
    const modelo = modeloPadraoDoEscudo();
    return {
      ...modelo,
      relogios: [
        {
          id: 'rel_1',
          titulo: 'A Membrana afina',
          segmentos: 6,
          preenchidos: 0,
          passos: [
            { texto: 'As luzes piscam' },
            ...pistaIds.map((pistaId) => ({ texto: '', pista: { pistaId, rotulo: 'Guardado' } })),
          ],
        },
      ],
    };
  }

  const pistasDoCaso = [{ id: 'pst_caso', titulo: 'Bilhete', texto: '', notaMestre: '' }];

  it('diz onde está cada pista, se a cena está aberta e se alguém já tem', () => {
    const r = resolverPistasDosPassos(
      notasComPassos(['pst_mapa', 'pst_sotao', 'pst_caso']),
      [porao, sotao],
      pistasDoCaso,
      [{ pistaId: 'pst_caso' }],
    );
    expect(r['pst_mapa']).toEqual({
      estado: 'pendente',
      origem: 'Porão · Pista',
      texto: 'Foto molhada',
      mapaId: 'map_porao',
      cena: 'Porão',
      aberta: true,
    });
    expect(r['pst_sotao']).toMatchObject({ mapaId: 'map_sotao', cena: 'Sótão', aberta: false });
    expect(r['pst_caso']).toEqual({
      estado: 'achado',
      origem: 'Pista do caso',
      texto: 'Bilhete',
      mapaId: null,
      aberta: true,
    });
  });

  it('pista apagada some com o rótulo guardado; se alguém tem, segue achada', () => {
    const r = resolverPistasDosPassos(
      notasComPassos(['pst_x', 'pst_y']),
      [porao],
      [],
      [{ pistaId: 'pst_y' }],
    );
    expect(r['pst_x']).toMatchObject({ estado: 'sumiu', texto: 'Guardado', aberta: false });
    expect(r['pst_y']).toMatchObject({ estado: 'achado', texto: 'Guardado', aberta: false });
  });

  it('relógio sem pista nos passos fica de fora', () => {
    expect(resolverPistasDosPassos(modeloPadraoDoEscudo(), [porao], [], [])).toEqual({});
  });
});
