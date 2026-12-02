import { describe, expect, it, vi } from 'vitest';
import { registrarServiceWorker } from './registrar.ts';

describe('registrarServiceWorker', () => {
  it('registra o /sw.js em produção, depois da página carregar', () => {
    const register = vi.fn(() => Promise.resolve());
    const navegador = { serviceWorker: { register } } as unknown as Navigator;
    registrarServiceWorker(true, navegador);
    expect(register).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('load'));
    expect(register).toHaveBeenCalledWith('/sw.js');
  });

  it('não registra em desenvolvimento', () => {
    const register = vi.fn(() => Promise.resolve());
    registrarServiceWorker(false, { serviceWorker: { register } } as unknown as Navigator);
    window.dispatchEvent(new Event('load'));
    expect(register).not.toHaveBeenCalled();
  });
});
