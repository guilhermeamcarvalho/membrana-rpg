// A apresentação (holofote, uma área de cada vez) e o apontador das missões (anel e balão).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Apontador } from './Apontador.tsx';
import { Apresentacao } from './Apresentacao.tsx';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

describe('Apresentacao', () => {
  const PARADAS = [
    { titulo: 'Bem-vindo', texto: 'Esta é a mesa.' },
    { alvo: { css: '.topo' }, titulo: 'O topo', texto: 'Nome do caso.' },
    { alvo: { css: '.mapa' }, titulo: 'O mapa', texto: 'Arraste para mover.' },
  ];

  it('anda, volta e termina no Começar', () => {
    const aoTerminar = vi.fn();
    render(<Apresentacao paradas={PARADAS} aoTerminar={aoTerminar} />);
    const janela = screen.getByRole('dialog', { name: 'Bem-vindo' });
    expect(within(janela).getByText('1 de 3')).toBeDefined();
    expect(within(janela).queryByRole('button', { name: 'Voltar' })).toBeNull();
    fireEvent.click(within(janela).getByRole('button', { name: 'Próximo' }));
    expect(screen.getByRole('dialog', { name: 'O topo' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.getByRole('dialog', { name: 'Bem-vindo' })).toBeDefined();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
    expect(screen.getByRole('dialog', { name: 'O mapa' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    expect(aoTerminar).toHaveBeenCalledOnce();
  });

  it('Pular e Esc encerram de uma vez', () => {
    const aoTerminar = vi.fn();
    render(<Apresentacao paradas={PARADAS} aoTerminar={aoTerminar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pular' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(aoTerminar).toHaveBeenCalledTimes(2);
  });

  it('o holofote acende sobre a área que está na tela; sem ela, a tela só escurece', async () => {
    const topo = document.createElement('header');
    topo.className = 'topo';
    topo.getBoundingClientRect = () => ({ left: 10, top: 20, width: 300, height: 40 }) as DOMRect;
    document.body.append(topo);
    render(<Apresentacao paradas={PARADAS} aoTerminar={vi.fn()} />);
    expect(document.querySelector('.tut-escuro')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    await waitFor(() => {
      const holofote = document.querySelector<HTMLElement>('.tut-holofote');
      expect(holofote?.style.left).toBe('4px');
      expect(holofote?.style.width).toBe('312px');
    });
  });
});

describe('Apontador', () => {
  const PASSOS = [
    { alvo: { papel: 'button' as const, nome: 'Grupo' }, texto: 'Abra o grupo.' },
    { alvo: { papel: 'button' as const, nome: 'Breu' }, texto: 'Escolha o Breu.' },
  ];

  function montar(extra: Partial<Parameters<typeof Apontador>[0]> = {}) {
    return render(
      <Apontador passos={PASSOS} semAlvo="Abra a barra." cabecalho={<b>1 de 10</b>} {...extra} />,
    );
  }

  it('diz o passo mais adiantado que está na tela e acompanha quando outro aparece', async () => {
    const grupo = document.createElement('button');
    grupo.textContent = 'Grupo';
    document.body.append(grupo);
    montar();
    const dica = screen.getByRole('region', { name: 'Dica do treino' });
    expect(within(dica).getByText('Abra o grupo.')).toBeDefined();
    expect(within(dica).getByText('1 de 10')).toBeDefined();
    expect(document.querySelector('.tut-anel')).not.toBeNull();
    const breu = document.createElement('button');
    breu.textContent = 'Breu';
    document.body.append(breu);
    await waitFor(() => {
      expect(within(dica).getByText('Escolha o Breu.')).toBeDefined();
    });
  });

  it('traz o alvo para a vista uma vez (o fim de uma lista que rola), sem brigar com a rolagem', async () => {
    const grupo = document.createElement('button');
    grupo.textContent = 'Grupo';
    const rolar = vi.fn();
    grupo.scrollIntoView = rolar;
    document.body.append(grupo);
    montar();
    await new Promise((r) => setTimeout(r, 50));
    expect(rolar).toHaveBeenCalledTimes(1);
    expect(rolar).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  });

  it('sem nada na tela, dá a dica geral e não mostra o anel', () => {
    montar();
    expect(screen.getByText('Abra a barra.')).toBeDefined();
    expect(document.querySelector('.tut-anel')).toBeNull();
  });

  it('no mapa, o anel é redondo e fica em cima do ponto', () => {
    montar({
      passos: [{ ponto: { x: 100, y: 100 }, texto: 'Arraste a Rita.' }],
      pontoNaTela: (p) => ({ x: p.x + 50, y: p.y + 50, raio: 20 }),
    });
    expect(screen.getByText('Arraste a Rita.')).toBeDefined();
    const anel = document.querySelector<HTMLElement>('.tut-anel.redondo');
    expect(anel?.style.left).toBe('130px');
    expect(anel?.style.width).toBe('40px');
  });
});
