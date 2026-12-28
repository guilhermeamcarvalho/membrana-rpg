import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { SegredoDoEscudo } from '@membrana/shared';
import { QuadroDePericias } from './QuadroDePericias.tsx';
import { SegredosDasInformacoes, segredosDaInformacao } from './segredosDaInformacao.ts';

afterEach(cleanup);

const segredos: SegredoDoEscudo[] = [
  {
    id: 'seg_1',
    titulo: 'O transmissor nunca foi desligado',
    texto: '',
    reveladoNaSessao: null,
    caminhos: [
      { tipo: 'poi', mapaId: 'map_1', poiId: 'poi_1', infoId: 'inf_1', rotulo: 'Rádio' },
      { tipo: 'npc', npcId: 'npc_1', infoId: 'inf_1', rotulo: 'Zelador' },
    ],
  },
  { id: 'seg_2', titulo: 'O zelador mente', texto: '', reveladoNaSessao: null },
];

const informacoes = [
  { id: 'inf_1', periciaId: 'tecnologia', nivel: 8, texto: 'A fita ainda gira.' },
  { id: 'inf_2', periciaId: 'tecnologia', nivel: 12, texto: 'Alguém trocou a fita.' },
];

function montar(origem?: Parameters<typeof segredosDaInformacao>[1]) {
  render(
    <SegredosDasInformacoes.Provider
      value={(o, infoId) => segredosDaInformacao(segredos, o, infoId)}
    >
      <QuadroDePericias
        pericias={[{ periciaId: 'tecnologia' }]}
        informacoes={informacoes}
        {...(origem && { origem })}
        aoMudar={() => undefined}
      />
    </SegredosDasInformacoes.Provider>,
  );
}

describe('etiqueta do segredo no quadro de perícias', () => {
  it('a informação ligada mostra o segredo; a outra, não', () => {
    montar({ tipo: 'poi', poiId: 'poi_1' });
    expect(screen.getAllByText('→ O transmissor nunca foi desligado')).toHaveLength(1);
  });

  it('a mesma informação de outra origem não conta (os ids se repetem entre cópias)', () => {
    montar({ tipo: 'poi', poiId: 'poi_2' });
    expect(screen.queryByText(/→ /)).toBeNull();
  });

  it('a informação do NPC usa a origem do NPC', () => {
    montar({ tipo: 'npc', npcId: 'npc_1' });
    expect(screen.getByText('→ O transmissor nunca foi desligado')).toBeDefined();
  });

  it('sem origem (fora do Escudo), nada aparece', () => {
    montar();
    expect(screen.queryByText(/→ /)).toBeNull();
  });
});
