import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { EfeitoEmArea, EstadoDoCombate, ParticipanteDoCombate } from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { CartaoDaArea, danoDoAlvo, motivoSemResolver, situacaoDoAlvo } from './Area.tsx';

afterEach(cleanup);

const CLARA: ParticipanteDoCombate = {
  id: 'p_clara',
  tipo: 'jogador',
  nome: 'Clara',
  tokenId: null,
  donoId: 'usr_clara',
  personagemId: 'chr_clara',
  iniciativa: 12,
  oculto: false,
  incapacitado: false,
  condicoes: [],
};
const ZUMBI: ParticipanteDoCombate = {
  ...CLARA,
  id: 'p_zumbi',
  tipo: 'npc',
  nome: 'Zumbi',
  donoId: null,
  personagemId: null,
};

const AREA: EfeitoEmArea = {
  id: 'are_1',
  nome: 'Granada',
  moldeId: 'mld_1',
  periciaId: 'acrobacia',
  dt: 10,
  sucesso: 'metade',
  protecao: false,
  dano: { expressao: '3d6', total: 12 },
  alvos: [
    { participanteId: 'p_clara', fraco: false },
    { participanteId: 'p_zumbi', fraco: true, resistencia: { passou: false, total: 4 }, dano: 24 },
  ],
};

const combate = (extra: Partial<EstadoDoCombate> = {}): EstadoDoCombate => ({
  ativo: true,
  rodada: 1,
  turnoIndex: 0,
  participantes: [CLARA, ZUMBI],
  area: AREA,
  ...extra,
});

function renderizar(mestre: boolean, meuId: string, enviar = vi.fn()) {
  enviar.mockResolvedValue({ ok: true });
  render(
    <ToastProvider>
      <CartaoDaArea
        combate={combate()}
        mestre={mestre}
        meuId={meuId}
        meuPersonagemId={mestre ? null : 'chr_clara'}
        enviar={enviar}
      />
    </ToastProvider>,
  );
  return enviar;
}

describe('efeito em área na mesa (issue 238)', () => {
  it('o texto de cada alvo diz o teste e o dano', () => {
    const [clara, zumbi] = AREA.alvos;
    if (!clara || !zumbi) throw new Error('faltam alvos');
    expect(situacaoDoAlvo(AREA, clara)).toBe('Esperando o teste');
    expect(situacaoDoAlvo(AREA, zumbi)).toBe('Falhou · 4');
    expect(situacaoDoAlvo({ ...AREA, periciaId: null }, clara)).toBe('Sem teste');
    expect(danoDoAlvo(clara)).toBeNull();
    expect(danoDoAlvo(zumbi)).toBe('−24 PV');
    expect(danoDoAlvo({ ...zumbi, aplicado: { ajusteId: 'adj' } })).toBe('−24 PV · aplicado');
  });

  it('o mestre só resolve em combate, fora do manual e sem outra área', () => {
    expect(motivoSemResolver(null)).toMatch(/combate/);
    expect(motivoSemResolver(combate({ modoAutomacao: 'manual' }))).toMatch(/manual/);
    expect(motivoSemResolver(combate())).toMatch(/encerre/);
    expect(motivoSemResolver(combate({ area: null }))).toBeNull();
  });

  it('o jogador resiste pelo próprio alvo e não vê os botões do mestre', () => {
    renderizar(false, 'usr_clara');
    expect(screen.getByRole('button', { name: 'Resistir' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Encerrar' })).toBeNull();
  });

  it('o mestre marca o teste que foi rolado na mão', () => {
    const enviar = renderizar(true, 'usr_mestre');
    fireEvent.click(screen.getByRole('button', { name: 'Passou' }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'combat.areaResist',
      areaId: 'are_1',
      participanteId: 'p_clara',
      passou: true,
    });
  });

  it('o mestre aplica o dano de quem já resistiu e encerra', async () => {
    const enviar = renderizar(true, 'usr_mestre');
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'combat.areaApply',
      areaId: 'are_1',
      participanteId: 'p_zumbi',
    });
    await waitFor(() => {
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Encerrar' }).disabled).toBe(
        false,
      );
    });
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar' }));
    expect(enviar).toHaveBeenLastCalledWith({
      type: 'combat.areaClose',
      areaId: 'are_1',
      tirarMolde: true,
    });
  });
});
