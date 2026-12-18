import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  fichaDoDavi,
  PREFERENCIAS_PADRAO,
  prepararTeste,
  testeDeAmeaca,
  type FichaDeAmeaca,
} from '@membrana/shared';
import { aplicarPreferencias } from '../app/preferencias.ts';
import { ProvedorDados3d } from '../dados3d/index.ts';
import { ModalDaRolagem } from './ModalDaRolagem.tsx';

// Sem o giro ("Animação dos dados" desligada no Perfil), o Rolar mostra o resultado na hora.
beforeEach(() => {
  aplicarPreferencias({ ...PREFERENCIAS_PADRAO, animacaoDosDados: false });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  aplicarPreferencias(PREFERENCIAS_PADRAO);
});

const LUTA_DA_DAVI = prepararTeste(fichaDoDavi(), { periciaId: 'luta', dt: null }).teste;

const ZUMBI: FichaDeAmeaca = {
  fisico: 'd8',
  mente: 'd4',
  emocao: 'd4',
  acrobacia: 'd4',
  luta: 'd10',
  pontaria: 'd4',
  pvMax: 12,
  rd: 1,
};

function abrir(props: Partial<Parameters<typeof ModalDaRolagem>[0]> = {}) {
  const aoEnviar = vi.fn();
  const aoCancelar = vi.fn();
  render(
    <ModalDaRolagem
      titulo="Davi · Luta"
      explicacao="Ataque com Faca contra o Zumbi."
      teste={LUTA_DA_DAVI}
      pedeFalhaCritica
      aoEnviar={aoEnviar}
      aoCancelar={aoCancelar}
      {...props}
    />,
  );
  return { aoEnviar, aoCancelar };
}

const informar = (rotulo: string, valor: string) => {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
};

describe('modal de rolagem', () => {
  it('conta o que vai rolar e começa com o Rolar em foco', () => {
    abrir();
    expect(screen.getByText('Ataque com Faca contra o Zumbi.')).toBeTruthy();
    expect(screen.getByLabelText('Valor do d8 de Físico')).toBeTruthy();
    expect(screen.getByLabelText('Valor do d8 de Luta')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rolar' }));
  });

  it('os valores digitados mostram a prévia e vão com a origem "mão"', () => {
    const { aoEnviar } = abrir();
    expect(screen.getByRole('button', { name: 'Enviar valores' })).toHaveProperty('disabled', true);
    informar('Valor do d8 de Físico', '7');
    informar('Valor do d8 de Luta', '3');
    expect(screen.getByRole('status').textContent).toMatch(/RA 7 · RB 3.*Total 10/);
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    expect(aoEnviar).toHaveBeenCalledWith({ valores: [7, 3], origem: 'mao' });
  });

  it('o valor fora do dado trava o envio', () => {
    abrir();
    informar('Valor do d8 de Físico', '9');
    informar('Valor do d8 de Luta', '3');
    expect(screen.getByRole('alert').textContent).toMatch(/d8 vai de 1 a 8/);
    expect(screen.getByRole('button', { name: 'Enviar valores' })).toHaveProperty('disabled', true);
  });

  it('Rolar sorteia e trava os valores até a pessoa conferir e enviar, com a origem "app"', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const { aoEnviar } = abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    expect(screen.getByLabelText('Valor do d8 de Físico')).toHaveProperty('value', '8');
    expect(screen.getByRole('status').textContent).toMatch(/Total 16/);
    // Nada vai sozinho, e não se rola de novo nem se mexe nos valores.
    expect(aoEnviar).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Rolar' })).toBeNull();
    expect(screen.getByLabelText('Valor do d8 de Físico')).toHaveProperty('disabled', true);
    const enviar = screen.getByRole('button', { name: 'Enviar resultado' });
    expect(document.activeElement).toBe(enviar);
    fireEvent.click(enviar);
    expect(aoEnviar).toHaveBeenCalledWith({ valores: [8, 8], origem: 'app' });
  });

  it('com a animação ligada, os dados giram antes de parar no resultado', () => {
    aplicarPreferencias({ ...PREFERENCIAS_PADRAO, animacaoDosDados: true });
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const { aoEnviar } = abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    // Girando: ainda sem total e sem o envio.
    expect(screen.getByRole('status').textContent).toMatch(/Rolando/);
    expect(screen.queryByRole('button', { name: 'Enviar resultado' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Rolar' })).toHaveProperty('disabled', true);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByLabelText('Valor do d8 de Físico')).toHaveProperty('value', '8');
    expect(screen.getByRole('status').textContent).toMatch(/Total 16/);
    const enviar = screen.getByRole('button', { name: 'Enviar resultado' });
    expect(document.activeElement).toBe(enviar);
    fireEvent.click(enviar);
    expect(aoEnviar).toHaveBeenCalledWith({ valores: [8, 8], origem: 'app' });
  });

  it('na falha crítica, o envio espera o d8 (e o d4), também rolados', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const { aoEnviar } = abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    expect(screen.getByText('Falha crítica')).toBeTruthy();
    expect(aoEnviar).not.toHaveBeenCalled();
    // d8 = 5 (perde d4 PV) e d4 = 3.
    random.mockReturnValue(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Rolar o d8' }));
    expect(screen.getByRole('button', { name: /^5: / }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    expect(aoEnviar).toHaveBeenCalledWith({
      valores: [1, 1],
      origem: 'app',
      falhaCritica: { d8: 5, d4: 3 },
    });
  });

  it('na falha crítica digitada, escolhe-se o d8 na tabela', () => {
    const { aoEnviar } = abrir();
    informar('Valor do d8 de Físico', '1');
    informar('Valor do d8 de Luta', '1');
    expect(screen.getByRole('button', { name: 'Enviar valores' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: /^2: / }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    expect(aoEnviar).toHaveBeenCalledWith({
      valores: [1, 1],
      origem: 'mao',
      falhaCritica: { d8: 2 },
    });
  });

  it('a ameaça não tem a tabela: a falha crítica não pede o d8', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { aoEnviar } = abrir({
      titulo: 'Zumbi · Luta',
      teste: testeDeAmeaca(ZUMBI, 'luta', null),
      pedeFalhaCritica: false,
    });
    expect(screen.getByLabelText('Valor do d10 de Luta')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    expect(screen.queryByText('Falha crítica')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    expect(aoEnviar).toHaveBeenCalledWith({ valores: [1, 1], origem: 'app' });
  });

  it('cancelar não envia nada', () => {
    const { aoEnviar, aoCancelar } = abrir();
    fireEvent.click(screen.getByRole('button', { name: /Cancelar · nada é enviado/ }));
    expect(aoCancelar).toHaveBeenCalled();
    expect(aoEnviar).not.toHaveBeenCalled();
  });

  const PRECISA = [{ tipo: 'd6' as const, origem: 'Arma Precisa', soNoCritico: true }];
  const D6_DA_PRECISA = 'Valor do d6 de Dano · Arma Precisa';

  it('Arma Precisa: o d6 só aparece no crítico e vai em "dano", fora do teste', () => {
    const { aoEnviar } = abrir({ dadosDeDano: PRECISA });
    informar('Valor do d8 de Físico', '7');
    informar('Valor do d8 de Luta', '3');
    // Sem crítico, nada de d6: envia só o teste.
    expect(screen.queryByLabelText(D6_DA_PRECISA)).toBeNull();
    informar('Valor do d8 de Luta', '8');
    informar('Valor do d8 de Físico', '8');
    expect(screen.getByText(/Crítico! A/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Enviar valores' })).toHaveProperty('disabled', true);
    informar(D6_DA_PRECISA, '9');
    expect(screen.getByRole('alert').textContent).toMatch(/O d6 vai de 1 a 6/);
    informar(D6_DA_PRECISA, '6');
    // O d6 de dano não entra no total do teste.
    expect(screen.getByRole('status').textContent).toMatch(/Total 16/);
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    expect(aoEnviar).toHaveBeenCalledWith({ valores: [8, 8], dano: [6], origem: 'mao' });
  });

  it('Arma Precisa sem crítico: envia só o teste', () => {
    const { aoEnviar } = abrir({ dadosDeDano: PRECISA });
    informar('Valor do d8 de Físico', '7');
    informar('Valor do d8 de Luta', '3');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    expect(aoEnviar).toHaveBeenCalledWith({ valores: [7, 3], origem: 'mao' });
  });

  it('Rolar com Arma Precisa: no crítico, o d6 vem rolado junto', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const { aoEnviar } = abrir({ dadosDeDano: PRECISA });
    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    expect(screen.getByLabelText(D6_DA_PRECISA)).toHaveProperty('value', '6');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    expect(aoEnviar).toHaveBeenCalledWith({ valores: [8, 8], dano: [6], origem: 'app' });
  });

  it('Rolar com Arma Precisa sem crítico: o d6 não vai', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { aoEnviar } = abrir({ dadosDeDano: PRECISA });
    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    expect(screen.queryByLabelText(D6_DA_PRECISA)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    expect(aoEnviar).toHaveBeenCalledWith({ valores: [5, 5], origem: 'app' });
  });

  it('rolados no app, os dados de dano também vão em "dano"', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const { aoEnviar } = abrir({ dadosDeDano: [{ tipo: 'd6', origem: 'Disparo letal' }] });
    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    expect(aoEnviar).toHaveBeenCalledWith({ valores: [8, 8], dano: [6], origem: 'app' });
  });

  it('3D no modo "mapa" esmaece o modal enquanto rola no palco e volta ao assentar', async () => {
    aplicarPreferencias({
      ...PREFERENCIAS_PADRAO,
      animacaoDosDados: true,
      rolagemNoModal3d: 'mapa',
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => ({})) as unknown as HTMLCanvasElement['getContext'],
    );
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    vi.useFakeTimers();

    const aoEnviar = vi.fn();
    render(
      <ProvedorDados3d>
        <ModalDaRolagem
          titulo="Davi · Luta"
          explicacao="Ataque com Faca."
          teste={LUTA_DA_DAVI}
          pedeFalhaCritica
          aoEnviar={aoEnviar}
          aoCancelar={vi.fn()}
        />
      </ProvedorDados3d>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    expect(document.querySelector('.scrim.esmaecido')).not.toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/Rolando/);

    await act(async () => {
      vi.advanceTimersByTime(4600);
      await Promise.resolve();
    });

    expect(document.querySelector('.scrim.esmaecido')).toBeNull();
    expect(screen.getByLabelText('Valor do d8 de Físico')).toHaveProperty('value', '8');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    expect(aoEnviar).toHaveBeenCalledWith({ valores: [8, 8], origem: 'app' });
  });

  it('3D no modo "bandeja" não esmaece o modal e trava os valores após concluir', async () => {
    aplicarPreferencias({
      ...PREFERENCIAS_PADRAO,
      animacaoDosDados: true,
      rolagemNoModal3d: 'bandeja',
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => ({})) as unknown as HTMLCanvasElement['getContext'],
    );
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    vi.useFakeTimers();

    const { aoEnviar } = abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    expect(document.querySelector('.scrim.esmaecido')).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/Rolando/);

    await act(async () => {
      vi.advanceTimersByTime(4600);
      await Promise.resolve();
    });

    expect(screen.getByLabelText('Valor do d8 de Físico')).toHaveProperty('value', '8');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    expect(aoEnviar).toHaveBeenCalledWith({ valores: [8, 8], origem: 'app' });
  });

  it('falha crítica em 3D aguarda assentamento do d8/d4 antes de liberar envio', async () => {
    aplicarPreferencias({
      ...PREFERENCIAS_PADRAO,
      animacaoDosDados: true,
      rolagemNoModal3d: 'bandeja',
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => ({})) as unknown as HTMLCanvasElement['getContext'],
    );
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    vi.useFakeTimers();

    const { aoEnviar } = abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    await act(async () => {
      vi.advanceTimersByTime(4600);
      await Promise.resolve();
    });

    expect(screen.getByText('Falha crítica')).toBeTruthy();
    random.mockReturnValue(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Rolar o d8' }));
    expect(screen.getByRole('button', { name: 'Rolar o d8' })).toHaveProperty('disabled', true);

    await act(async () => {
      vi.advanceTimersByTime(4600);
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    expect(aoEnviar).toHaveBeenCalledWith({
      valores: [1, 1],
      origem: 'app',
      falhaCritica: { d8: 5, d4: 3 },
    });
  });
});
