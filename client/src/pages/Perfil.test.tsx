import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { abrir, json, MARTA, servidor } from '../teste/apoio.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Perfil: ligar o Discord', () => {
  it('com o Discord configurado, mostra o link que liga à conta logada', async () => {
    servidor({ 'GET /api/auth/opcoes': json(200, { discord: true }) });
    abrir('/perfil');

    const link = await screen.findByRole('link', { name: 'Ligar ao Discord' });
    expect(link.getAttribute('href')).toBe('/api/auth/discord?ligar=1&voltar=%2Fperfil');
  });

  it('sem o Discord configurado, não oferece ligar', async () => {
    servidor({ 'GET /api/auth/opcoes': json(200, { discord: false }) });
    abrir('/perfil');

    await screen.findByRole('heading', { name: 'Perfil' });
    expect(screen.queryByRole('link', { name: 'Ligar ao Discord' })).toBeNull();
  });

  it('avisa o resultado que o servidor mandou de volta', async () => {
    servidor({ 'GET /api/auth/opcoes': json(200, { discord: true }) });
    abrir('/perfil?discord=em-uso');

    expect(await screen.findByText('Esse Discord já está ligado a outra conta.')).toBeDefined();
  });
});

describe('Perfil: confirmar o e-mail', () => {
  it('com SMTP e o e-mail sem confirmar, oferece mandar o link de novo', async () => {
    const chamadas = servidor({
      'GET /api/me': json(200, { usuario: { ...MARTA, emailConfirmado: false } }),
      'GET /api/auth/opcoes': json(200, { discord: false, confirmacaoDeEmail: true }),
      'POST /api/auth/reenviar-confirmacao': json(204),
    });
    abrir('/perfil');

    expect(await screen.findByText('E-mail não confirmado')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Mandar de novo' }));
    expect(await screen.findByText('Mandamos o link de novo')).toBeDefined();
    expect(chamadas.some((c) => c.url === '/api/auth/reenviar-confirmacao')).toBe(true);
  });

  it('confirmado ou sem SMTP, não pede nada', async () => {
    servidor({
      'GET /api/me': json(200, { usuario: { ...MARTA, emailConfirmado: true } }),
      'GET /api/auth/opcoes': json(200, { discord: false, confirmacaoDeEmail: true }),
    });
    abrir('/perfil');
    await screen.findByRole('heading', { name: 'Perfil' });
    expect(screen.queryByText('E-mail não confirmado')).toBeNull();
  });

  it('avisa quando o link do e-mail confirmou ou venceu', async () => {
    servidor({ 'GET /api/auth/opcoes': json(200, { discord: false, confirmacaoDeEmail: true }) });
    abrir('/perfil?email=confirmado');
    expect(await screen.findByText('E-mail confirmado. Obrigado!')).toBeDefined();
  });
});
