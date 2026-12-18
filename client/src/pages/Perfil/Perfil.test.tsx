import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { PREFERENCIAS_PADRAO } from '@membrana/shared';
import { abrir, endereco, json, MARTA, servidor } from '../../teste/apoio.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const perfilAberto = () => screen.findByRole('heading', { name: MARTA.nome, level: 1 });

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

    await perfilAberto();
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
    await perfilAberto();
    expect(screen.queryByText('E-mail não confirmado')).toBeNull();
  });

  it('avisa quando o link do e-mail confirmou ou venceu', async () => {
    servidor({ 'GET /api/auth/opcoes': json(200, { discord: false, confirmacaoDeEmail: true }) });
    abrir('/perfil?email=confirmado');
    expect(await screen.findByText('E-mail confirmado. Obrigado!')).toBeDefined();
  });
});

describe('Perfil: conta', () => {
  it('salva nome e e-mail; o novo nome aparece no topo', async () => {
    const chamadas = servidor({
      'PATCH /api/perfil': json(200, {
        usuario: { ...MARTA, nome: 'Marta Q.', preferencias: PREFERENCIAS_PADRAO },
      }),
    });
    abrir('/perfil');
    await perfilAberto();

    const salvar = screen.getByRole('button', { name: 'Salvar nome e e-mail' });
    expect((salvar as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Nome que aparece na mesa'), {
      target: { value: 'Marta Q.' },
    });
    fireEvent.click(salvar);

    expect(await screen.findByRole('heading', { name: 'Marta Q.', level: 1 })).toBeDefined();
    expect(chamadas.find((c) => c.metodo === 'PATCH')?.corpo).toEqual({ nome: 'Marta Q.' });
  });

  it('e-mail de outra conta aparece no campo', async () => {
    servidor({
      'PATCH /api/perfil': json(409, {
        erro: {
          codigo: 'EMAIL_EM_USO',
          mensagem: 'Confira os campos destacados.',
          campos: { email: 'Este e-mail já é de outra conta.' },
        },
      }),
    });
    abrir('/perfil');
    await perfilAberto();
    fireEvent.change(screen.getByLabelText('E-mail para avisos e para entrar'), {
      target: { value: 'iara@exemplo.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nome e e-mail' }));
    expect(await screen.findByText('Este e-mail já é de outra conta.')).toBeDefined();
  });
});

describe('Perfil: preferências', () => {
  it('cada preferência salva sozinha, só o que mudou', async () => {
    const chamadas = servidor({
      'PATCH /api/perfil': ({ corpo }) =>
        json(200, {
          usuario: {
            ...MARTA,
            preferencias: {
              ...PREFERENCIAS_PADRAO,
              ...(corpo as { preferencias: object }).preferencias,
            },
          },
        }),
    });
    abrir('/perfil');
    await perfilAberto();

    const animacao = screen.getByRole('switch', { name: 'Animação dos dados' });
    expect(animacao.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(animacao);
    await waitFor(() => {
      expect(animacao.getAttribute('aria-checked')).toBe('false');
    });

    const modo = screen.getByRole('group', { name: 'Como rolar os dados' });
    fireEvent.click(within(modo).getByRole('button', { name: 'Dados físicos' }));
    fireEvent.change(screen.getByLabelText('Fuso horário'), {
      target: { value: 'America/Manaus' },
    });

    await waitFor(() => {
      expect(chamadas.filter((c) => c.metodo === 'PATCH').map((c) => c.corpo)).toEqual([
        { preferencias: { animacaoDosDados: false } },
        { preferencias: { modoDados: 'fisico' } },
        { preferencias: { fuso: 'America/Manaus' } },
      ]);
    });
  });

  it('o tema papel vale na hora no app inteiro e fica salvo na conta (RF-82)', async () => {
    const chamadas = servidor({
      'PATCH /api/perfil': ({ corpo }) =>
        json(200, {
          usuario: {
            ...MARTA,
            preferencias: {
              ...PREFERENCIAS_PADRAO,
              ...(corpo as { preferencias: object }).preferencias,
            },
          },
        }),
    });
    abrir('/perfil');
    await perfilAberto();

    const tema = screen.getByRole('group', { name: 'Tema' });
    expect(within(tema).getByRole('button', { name: 'Escuro' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(within(tema).getByRole('button', { name: 'Papel' }));
    await waitFor(() => {
      expect(document.documentElement.dataset['tema']).toBe('papel');
    });
    expect(chamadas.filter((c) => c.metodo === 'PATCH').map((c) => c.corpo)).toEqual([
      { preferencias: { tema: 'papel' } },
    ]);

    fireEvent.click(within(tema).getByRole('button', { name: 'Escuro' }));
    await waitFor(() => {
      expect(document.documentElement.dataset['tema']).toBeUndefined();
    });
  });

  it('o estilo dos dados vale na hora e fica salvo na conta (RF-82)', async () => {
    const chamadas = servidor({
      'PATCH /api/perfil': ({ corpo }) =>
        json(200, {
          usuario: {
            ...MARTA,
            preferencias: {
              ...PREFERENCIAS_PADRAO,
              ...(corpo as { preferencias: object }).preferencias,
            },
          },
        }),
    });
    abrir('/perfil');
    await perfilAberto();

    const estilos = screen.getByRole('group', { name: 'Estilo dos dados' });
    const classico = within(estilos).getByRole('button', { name: /Clássico/ });
    const obsidiana = within(estilos).getByRole('button', { name: /Obsidiana/ });
    expect(classico.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(obsidiana);
    await waitFor(() => {
      expect(document.documentElement.dataset['estiloDados']).toBe('obsidiana');
    });
    expect(obsidiana.getAttribute('aria-pressed')).toBe('true');
    expect(chamadas.filter((c) => c.metodo === 'PATCH').map((c) => c.corpo)).toEqual([
      { preferencias: { estiloDados: 'obsidiana' } },
    ]);

    fireEvent.click(classico);
    await waitFor(() => {
      expect(document.documentElement.dataset['estiloDados']).toBeUndefined();
    });
  });

  it('preferências dos dados 3D salvam e ficam desabilitadas sem animação/3D', async () => {
    const chamadas = servidor({
      'PATCH /api/perfil': ({ corpo }) =>
        json(200, {
          usuario: {
            ...MARTA,
            preferencias: {
              ...PREFERENCIAS_PADRAO,
              ...(corpo as { preferencias: object }).preferencias,
            },
          },
        }),
    });
    abrir('/perfil');
    await perfilAberto();

    const verOutros = screen.getByRole('group', { name: 'Ver dados 3D na mesa' });
    const modoModal = screen.getByRole('group', { name: 'Rolagem 3D no modal' });
    const chave3d = screen.getByRole('switch', { name: 'Dados em 3D' });

    fireEvent.click(within(verOutros).getByRole('button', { name: 'Só os meus' }));
    fireEvent.click(within(modoModal).getByRole('button', { name: 'Bandeja no modal' }));
    fireEvent.click(chave3d);

    await waitFor(() => {
      expect(chamadas.filter((c) => c.metodo === 'PATCH').map((c) => c.corpo)).toEqual([
        { preferencias: { verDadosDosOutros: 'meus' } },
        { preferencias: { rolagemNoModal3d: 'bandeja' } },
        { preferencias: { dados3d: false } },
      ]);
    });

    await waitFor(() => {
      expect(
        within(verOutros).getByRole<HTMLButtonElement>('button', { name: 'Só os meus' }).disabled,
      ).toBe(true);
      expect(
        within(modoModal).getByRole<HTMLButtonElement>('button', { name: 'Bandeja no modal' })
          .disabled,
      ).toBe(true);
    });

    fireEvent.click(screen.getByRole('switch', { name: 'Transição entre cenas' }));
    await waitFor(() => {
      expect(chamadas.filter((c) => c.metodo === 'PATCH').at(-1)?.corpo).toEqual({
        preferencias: { transicaoDeCena: false },
      });
    });
  });

  it('se o servidor recusar, a preferência volta e avisa', async () => {
    servidor({
      'PATCH /api/perfil': json(500, { erro: { codigo: 'ERRO', mensagem: 'Falhou.' } }),
    });
    abrir('/perfil');
    await perfilAberto();

    const som = screen.getByRole('switch', { name: 'Som dos dados e avisos' });
    fireEvent.click(som);
    expect(await screen.findByText('Não deu para salvar a preferência')).toBeDefined();
    expect(som.getAttribute('aria-checked')).toBe('false');
  });
});

describe('Perfil: privacidade', () => {
  it('"Baixar" aponta para o arquivo com os dados da conta', async () => {
    servidor();
    abrir('/perfil');
    await perfilAberto();
    const link = screen.getByRole('link', { name: 'Baixar' });
    expect(link.getAttribute('href')).toBe('/api/perfil/dados');
    expect(link.hasAttribute('download')).toBe(true);
  });

  it('excluir pede o nome digitado; depois, a pessoa sai para a tela de entrar', async () => {
    let excluida = false;
    const chamadas = servidor({
      'GET /api/me': () =>
        excluida
          ? json(401, { erro: { codigo: 'NAO_AUTENTICADO', mensagem: 'Entre.' } })
          : json(200, { usuario: MARTA }),
      'DELETE /api/perfil': () => {
        excluida = true;
        return json(204);
      },
    });
    abrir('/perfil');
    await perfilAberto();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir conta' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Excluir conta' });
    const confirmar = within(dialogo).getByRole('button', { name: 'Excluir para sempre' });
    expect((confirmar as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(dialogo).getByLabelText('Digite seu nome para confirmar'), {
      target: { value: 'Marta' },
    });
    fireEvent.click(confirmar);

    await waitFor(() => {
      expect(endereco()).toMatch(/^\/entrar/);
    });
    expect(chamadas.find((c) => c.metodo === 'DELETE')?.corpo).toEqual({ nome: 'Marta' });
  });
});
