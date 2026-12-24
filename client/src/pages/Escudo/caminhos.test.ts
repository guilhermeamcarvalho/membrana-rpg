import { describe, expect, it } from 'vitest';
import type { BlocoDoEscudo, CaminhoDoSegredo, CaminhoResolvido } from '@membrana/shared';
import {
  caminhosParaMostrar,
  filtrarGrupos,
  gruposDeCaminhos,
  resumoDosCaminhos,
} from './caminhos.ts';

const doRadio: CaminhoDoSegredo = {
  tipo: 'poi',
  mapaId: 'map_1',
  poiId: 'poi_1',
  infoId: 'inf_1',
  rotulo: 'Porão · Rádio · A fita ainda gira.',
};
const bilhete: CaminhoDoSegredo = { tipo: 'pista', pistaId: 'pst_1', rotulo: 'Bilhete' };
const recibo: CaminhoDoSegredo = { tipo: 'pista', pistaId: 'pst_2', rotulo: 'Recibo' };

describe('caminhosParaMostrar e resumoDosCaminhos', () => {
  it('casa cada caminho do segredo com o que o servidor resolveu; o recém-ligado fica pendente', () => {
    const resolvidos: CaminhoResolvido[] = [
      { caminho: doRadio, estado: 'achado', origem: 'Porão · Rádio', texto: 'A fita ainda gira.' },
      { caminho: recibo, estado: 'sumiu', origem: '', texto: 'Recibo' },
    ];
    const lista = caminhosParaMostrar([doRadio, bilhete, recibo], resolvidos);
    expect(lista.map((c) => c.estado)).toEqual(['achado', 'pendente', 'sumiu']);
    expect(lista[1]?.texto).toBe('Bilhete');
    // O riscado não conta para os três.
    expect(resumoDosCaminhos(lista)).toEqual({ validos: 2, achados: 1, faltam: 1 });
    expect(resumoDosCaminhos([])).toEqual({ validos: 0, achados: 0, faltam: 3 });
  });
});

describe('gruposDeCaminhos', () => {
  const zelador: BlocoDoEscudo = {
    id: 'npc_zel',
    titulo: 'Zelador',
    texto: '',
    investigacao: {
      descricao: '',
      pericias: [{ periciaId: 'intuicao' }],
      informacoes: [{ id: 'inf_z', periciaId: 'intuicao', nivel: 7, texto: 'Ele desce lá.' }],
    },
  };
  const grupos = gruposDeCaminhos({
    cenas: [
      {
        mapaId: 'map_1',
        nome: 'Porão',
        salas: [],
        pois: [
          {
            id: 'poi_1',
            nome: 'Rádio',
            texto: '',
            tokenId: null,
            informacoes: [
              { id: 'inf_1', periciaId: 'tecnologia', nivel: 8, texto: 'A fita ainda gira.' },
            ],
          },
          // O ponto preso ao token do NPC: é do NPC, não entra como ponto.
          {
            id: 'poi_z',
            nome: 'Zelador',
            texto: '',
            tokenId: 'tok_z',
            informacoes: [{ id: 'inf_z', periciaId: 'intuicao', nivel: 7, texto: 'Ele desce lá.' }],
          },
          { id: 'poi_vazio', nome: 'Caixa', texto: '', tokenId: null, informacoes: [] },
        ],
        pistas: [{ id: 'pst_m', titulo: 'Foto molhada', texto: '' }],
      },
    ],
    npcs: [zelador, { id: 'npc_sem', titulo: 'Vulto', texto: '' }],
    pistasDoCaso: [{ id: 'pst_1', titulo: 'Bilhete', texto: '', notaMestre: '' }],
  });

  it('agrupa por ponto de cada cena, pistas da cena, NPCs investigáveis e pistas do caso', () => {
    expect(grupos.map((g) => g.titulo)).toEqual([
      'Porão · Rádio',
      'Porão · Pistas',
      'NPC · Zelador',
      'Pistas do caso',
    ]);
    expect(grupos[0]?.opcoes[0]).toEqual({
      caminho: {
        tipo: 'poi',
        mapaId: 'map_1',
        poiId: 'poi_1',
        infoId: 'inf_1',
        rotulo: 'Porão · Rádio · A fita ainda gira.',
      },
      titulo: 'A fita ainda gira.',
      detalhe: 'Tecnologia · DT 8',
    });
    expect(grupos[2]?.opcoes[0]?.caminho).toEqual({
      tipo: 'npc',
      npcId: 'npc_zel',
      infoId: 'inf_z',
      rotulo: 'Zelador · Ele desce lá.',
    });
    expect(grupos[3]?.opcoes[0]?.caminho).toEqual(bilhete);
  });

  it('filtra sem acento e sem caixa, pelo texto, pela perícia ou pelo grupo, e tira grupos vazios', () => {
    expect(filtrarGrupos(grupos, 'PORAO').map((g) => g.titulo)).toEqual([
      'Porão · Rádio',
      'Porão · Pistas',
    ]);
    expect(filtrarGrupos(grupos, 'intuição').map((g) => g.titulo)).toEqual(['NPC · Zelador']);
    expect(filtrarGrupos(grupos, '  ')).toBe(grupos);
  });
});
