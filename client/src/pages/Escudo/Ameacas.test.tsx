import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { resolverTeste, type FichaDeAmeaca } from '@membrana/shared';
import { RoladorDeAmeaca, rolarTesteDeAmeaca } from './Ameacas.tsx';

afterEach(cleanup);

const FICHA_AMEACA: FichaDeAmeaca = {
  patamar: 'tenente',
  fisico: 'd8',
  mente: 'd6',
  emocao: 'd6',
  acrobacia: 'd8',
  luta: 'd10',
  pontaria: 'd6',
  percepcao: 'd8',
  furtividade: 'd6',
  vigor: 'd8',
  disciplina: 'd6',
  pvMax: 24,
  pdMax: 16,
  rd: 1,
  ataques: 'Garras (Luta · dano 6)',
};

const rngFixo = (valores: number[]) => {
  let i = 0;
  return () => valores[i++ % valores.length] ?? 0.5;
};

describe('Ameaças com a mesma regra dos jogadores (#94)', () => {
  it('rolarTesteDeAmeaca usa exatamente resolverTeste com os dados da ameaça', () => {
    const amostras = [0.75, 0.85];
    const resultadoAmeaca = rolarTesteDeAmeaca(FICHA_AMEACA, 'luta', 10, rngFixo(amostras));
    const resultadoDireto = resolverTeste(
      {
        atributo: 'd8',
        pericia: 'd10',
        extras: [],
        dt: 10,
        periciaId: 'luta',
      },
      rngFixo(amostras),
    );
    expect(resultadoAmeaca).toEqual(resultadoDireto);
  });

  it('perícias não listadas na ficha da ameaça usam d4 como padrão', () => {
    const amostras = [0.5, 0.5];
    const resultadoAmeaca = rolarTesteDeAmeaca(FICHA_AMEACA, 'ocultismo', 7, rngFixo(amostras));
    const resultadoDireto = resolverTeste(
      {
        atributo: 'd6',
        pericia: 'd4',
        extras: [],
        dt: 7,
        periciaId: 'ocultismo',
      },
      rngFixo(amostras),
    );
    expect(resultadoAmeaca).toEqual(resultadoDireto);
  });

  it('permite escolher perícia/DT e rolar em segredo na UI', () => {
    render(<RoladorDeAmeaca nome="Vulto" ficha={FICHA_AMEACA} />);

    fireEvent.change(screen.getByLabelText('Perícia da ameaça Vulto'), {
      target: { value: 'percepcao' },
    });
    // A DT começa vazia: sem ela, não rola.
    const dt = screen.getByLabelText<HTMLSelectElement>('DT da rolagem de Vulto');
    expect(dt.value).toBe('');
    const rolar = screen.getByRole('button', { name: 'Rolar em segredo' });
    expect(rolar.hasAttribute('disabled')).toBe(true);
    fireEvent.change(dt, { target: { value: '10' } });
    fireEvent.click(rolar);

    const status = screen.getByRole('status', { name: 'Resultado secreto de Vulto' });
    expect(within(status).getByText('Segredo')).toBeDefined();
    expect(within(status).getByText(/Percepção · Mente/)).toBeDefined();
    expect(within(status).getByText(/DT 10/)).toBeDefined();

    fireEvent.click(within(status).getByRole('button', { name: 'Limpar resultado de Vulto' }));
    expect(screen.queryByRole('status', { name: 'Resultado secreto de Vulto' })).toBeNull();
  });

  it('com dados físicos, o mestre informa os valores que rolou na mão', () => {
    render(<RoladorDeAmeaca nome="Vulto" ficha={FICHA_AMEACA} fisico />);

    // Luta: Físico d8 + Luta d10. Um valor fora do dado é recusado com o motivo.
    fireEvent.change(screen.getByLabelText('DT da rolagem de Vulto'), { target: { value: '10' } });
    expect(screen.queryByRole('button', { name: 'Rolar em segredo' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Valor do d8 (atributo) de Vulto'), {
      target: { value: '9' },
    });
    fireEvent.change(screen.getByLabelText('Valor do d10 (perícia) de Vulto'), {
      target: { value: '3' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar em segredo' }));
    expect(screen.getByRole('alert').textContent).toBe('O d8 vai de 1 a 8.');

    fireEvent.change(screen.getByLabelText('Valor do d8 (atributo) de Vulto'), {
      target: { value: '7' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar em segredo' }));
    const status = screen.getByRole('status', { name: 'Resultado secreto de Vulto' });
    expect(status.textContent).toContain('10 · Sucesso (DT 10)');
  });
});
