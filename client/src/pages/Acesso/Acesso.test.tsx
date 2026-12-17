import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { Rotas } from '../../App.tsx';
import { SessaoProvider } from '../../auth/sessao.tsx';
import { ToastProvider } from '../../ui/index.ts';

type Resposta = { status: number; corpo?: unknown } | 'sem-rede';

/** Servidor falso: cada rota responde com o que o teste mandar, em fila. */
function servidor(rotas: Record<string, Resposta[]>) {
  const chamadas: { url: string; corpo: unknown }[] = [];
  let logado = false;
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    chamadas.push({
      url,
      corpo: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    if (url === '/api/me') {
      return Promise.resolve(
        logado
          ? new Response(JSON.stringify({ usuario: { id: 'usr_1', nome: 'Marta', email: null } }))
          : new Response(JSON.stringify({ erro: { codigo: 'NAO_AUTENTICADO' } }), { status: 401 }),
      );
    }
    if (url === '/api/auth/opcoes' && !rotas[url]) {
      return Promise.resolve(new Response('{"discord":true}'));
    }
    const fila = rotas[url];
    const proxima = fila && fila.length > 1 ? fila.shift() : fila?.[0];
    if (!proxima) return Promise.resolve(new Response('{}', { status: 404 }));
    if (proxima === 'sem-rede') return Promise.reject(new TypeError('Failed to fetch'));
    const precisaConfirmar =
      url === '/api/auth/cadastro' &&
      Boolean((proxima.corpo as { precisaConfirmar?: boolean } | undefined)?.precisaConfirmar);
    if (
      proxima.status < 300 &&
      url !== '/api/auth/opcoes' &&
      url !== '/api/auth/esqueci' &&
      url !== '/api/auth/reenviar-confirmacao' &&
      !precisaConfirmar
    ) {
      logado = true;
    }
    return Promise.resolve(
      proxima.status === 204
        ? new Response(null, { status: 204 })
        : new Response(JSON.stringify(proxima.corpo ?? {}), { status: proxima.status }),
    );
  });
  return chamadas;
}

function Endereco() {
  const local = useLocation();
  return <output data-testid="endereco">{local.pathname}</output>;
}

function abrir(caminho: string) {
  render(
    <ToastProvider>
      <SessaoProvider>
        <MemoryRouter initialEntries={[caminho]}>
          <Rotas />
          <Endereco />
        </MemoryRouter>
      </SessaoProvider>
    </ToastProvider>,
  );
}

const digitar = (rotulo: string | RegExp, valor: string) => {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Entrar', () => {
  it('o foco começa no primeiro campo', async () => {
    servidor({});
    abrir('/entrar');

    const email = await screen.findByLabelText('E-mail');
    expect(document.activeElement).toBe(email);
  });

  it('entra com e-mail e senha e vai para a Central', async () => {
    const chamadas = servidor({ '/api/auth/entrar': [{ status: 200, corpo: {} }] });
    abrir('/entrar');

    digitar('E-mail', 'marta@exemplo.com');
    digitar('Senha', 'mare-de-concreto');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(
      await screen.findByRole('heading', { name: /^(Bom dia|Boa tarde|Boa noite), Marta\.$/ }),
    ).toBeDefined();
    expect(chamadas.find((c) => c.url === '/api/auth/entrar')?.corpo).toEqual({
      email: 'marta@exemplo.com',
      senha: 'mare-de-concreto',
      manter: true,
    });
  });

  it('erro de credencial mostra o aviso com o limite de tentativas', async () => {
    servidor({
      '/api/auth/entrar': [
        {
          status: 401,
          corpo: { erro: { codigo: 'CREDENCIAIS', mensagem: 'E-mail ou senha não conferem.' } },
        },
      ],
    });
    abrir('/entrar');

    digitar('E-mail', 'marta@exemplo.com');
    digitar('Senha', 'errada');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    const aviso = await screen.findByRole('alert');
    expect(aviso.textContent).toContain('E-mail ou senha não conferem.');
    expect(aviso.textContent).toContain('Depois de 5 tentativas, espere 1 minuto.');
  });

  it('mostra aviso de e-mail confirmado e permite reenviar quando recebe 403 EMAIL_NAO_CONFIRMADO', async () => {
    const chamadas = servidor({
      '/api/auth/entrar': [
        {
          status: 403,
          corpo: {
            erro: {
              codigo: 'EMAIL_NAO_CONFIRMADO',
              mensagem: 'Confirme seu e-mail antes de entrar.',
            },
          },
        },
      ],
      '/api/auth/reenviar-confirmacao': [{ status: 204 }],
    });
    abrir('/entrar?email=confirmado');

    expect(
      await screen.findByText('E-mail confirmado! Agora você já pode entrar na sua conta.'),
    ).toBeDefined();

    digitar('E-mail', 'marta@exemplo.com');
    digitar('Senha', 'mare-de-concreto');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Confirme seu e-mail antes de entrar.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reenviar e-mail de confirmação' }));
    expect(await screen.findByText(/Enviamos um novo link de confirmação/)).toBeDefined();
    expect(chamadas.find((c) => c.url === '/api/auth/reenviar-confirmacao')?.corpo).toEqual({
      email: 'marta@exemplo.com',
    });
  });

  it('erro de rede mostra o aviso com "tentar de novo", que reenvia', async () => {
    servidor({ '/api/auth/entrar': ['sem-rede', { status: 200, corpo: {} }] });
    abrir('/entrar');

    digitar('E-mail', 'marta@exemplo.com');
    digitar('Senha', 'mare-de-concreto');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Sem conexão');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(
      await screen.findByRole('heading', { name: /^(Bom dia|Boa tarde|Boa noite), Marta\.$/ }),
    ).toBeDefined();
  });

  it('mostrar senha troca o campo para texto', async () => {
    servidor({});
    abrir('/entrar');

    const senha = await screen.findByLabelText('Senha');
    expect(senha.getAttribute('type')).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(senha.getAttribute('type')).toBe('text');
  });

  it('"Esqueci a senha" troca para Recuperar senha, explica que o mestre redefine e volta ao login', async () => {
    servidor({});
    abrir('/entrar');

    fireEvent.click(await screen.findByRole('button', { name: /Esqueci/ }));

    expect(screen.getByRole('heading', { name: 'Recuperar senha' })).toBeDefined();
    expect(screen.queryByLabelText('Senha')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Entrar' })).toBeNull();
    expect(screen.getByText(/Peça ao mestre/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar para o login' }));
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeDefined();
    expect(screen.getByLabelText('Senha')).toBeDefined();
  });

  it('com SMTP, "Esqueci a senha" pré-preenche o e-mail, envia o link e permite voltar ao login', async () => {
    const chamadas = servidor({
      '/api/auth/opcoes': [{ status: 200, corpo: { discord: false, recuperarSenha: true } }],
      '/api/auth/esqueci': [{ status: 200 }],
    });
    abrir('/entrar');

    digitar('E-mail', 'marta@exemplo.com');
    fireEvent.click(await screen.findByRole('button', { name: /Esqueci/ }));

    expect(screen.getByRole('heading', { name: 'Recuperar senha' })).toBeDefined();
    expect(screen.queryByText(/Peça ao mestre/)).toBeNull();
    expect(screen.queryByLabelText('Senha')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Entrar' })).toBeNull();

    const campo = screen.getByLabelText<HTMLInputElement>('E-mail da conta');
    expect(campo.value).toBe('marta@exemplo.com');
    expect(document.activeElement).not.toBe(campo);

    fireEvent.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(
      await screen.findByText(
        'Link enviado para marta@exemplo.com. Verifique sua caixa de entrada e spam.',
      ),
    ).toBeDefined();
    expect(chamadas.find((c) => c.url === '/api/auth/esqueci')?.corpo).toEqual({
      email: 'marta@exemplo.com',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Voltar para o login' }));
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeDefined();
    expect(screen.getByLabelText('Senha')).toBeDefined();
  });

  it('em Recuperar senha, e-mail sem conta mostra o aviso no campo e não diz que enviou', async () => {
    servidor({
      '/api/auth/opcoes': [{ status: 200, corpo: { discord: false, recuperarSenha: true } }],
      '/api/auth/esqueci': [
        {
          status: 404,
          corpo: {
            erro: {
              codigo: 'EMAIL_SEM_CONTA',
              mensagem: 'Não há conta com este e-mail.',
              campos: {
                email: 'Não há conta com este e-mail. Confira o endereço ou crie uma conta.',
              },
            },
          },
        },
      ],
    });
    abrir('/entrar');

    fireEvent.click(await screen.findByRole('button', { name: /Esqueci/ }));
    digitar('E-mail da conta', 'ninguem@exemplo.com');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(
      await screen.findByText(
        'Não há conta com este e-mail. Confira o endereço ou crie uma conta.',
      ),
    ).toBeDefined();
    expect(screen.queryByText(/Link enviado/)).toBeNull();
  });

  it('em Recuperar senha com e-mail vazio, foca o campo e só libera Enviar link com e-mail válido', async () => {
    servidor({
      '/api/auth/opcoes': [{ status: 200, corpo: { discord: false, recuperarSenha: true } }],
    });
    abrir('/entrar');

    fireEvent.click(await screen.findByRole('button', { name: /Esqueci/ }));

    const campo = screen.getByLabelText<HTMLInputElement>('E-mail da conta');
    expect(document.activeElement).toBe(campo);
    const botao = screen.getByRole('button', { name: 'Enviar link' });
    expect(botao.hasAttribute('disabled')).toBe(true);

    fireEvent.change(campo, { target: { value: 'nao-e-email' } });
    expect(botao.hasAttribute('disabled')).toBe(true);

    fireEvent.change(campo, { target: { value: 'marta@exemplo.com' } });
    expect(botao.hasAttribute('disabled')).toBe(false);
  });

  it('leva para Criar conta', async () => {
    servidor({});
    abrir('/entrar');

    fireEvent.click(await screen.findByRole('link', { name: 'Criar conta' }));

    await waitFor(() => {
      expect(screen.getByTestId('endereco').textContent).toBe('/criar-conta');
    });
  });
});

describe('Criar conta', () => {
  async function preencher(senha = 'mare-de-concreto-7', confirmacao = senha) {
    digitar('Nome que aparece na mesa', 'Marta Quintela');
    digitar('E-mail', 'marta@exemplo.com');
    digitar('Senha', senha);
    digitar('Confirmar senha', confirmacao);
    await Promise.resolve();
  }

  it('o foco começa no nome', async () => {
    servidor({});
    abrir('/criar-conta');

    const nome = await screen.findByLabelText('Nome que aparece na mesa');
    expect(document.activeElement).toBe(nome);
  });

  it('o botão só libera com senha de 10+ e o aceite', async () => {
    servidor({});
    abrir('/criar-conta');
    const botao = await screen.findByRole('button', { name: 'Criar conta' });

    await preencher('curta');
    expect(botao.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/Senha fraca: use pelo menos 10 caracteres/)).toBeDefined();

    digitar('Senha', 'mare-de-concreto-7');
    digitar('Confirmar senha', 'outra-senha-diferente');
    expect(screen.getByText('Senha boa')).toBeDefined();
    expect(screen.getByText('As duas senhas não são iguais.')).toBeDefined();

    fireEvent.click(screen.getByRole('checkbox'));
    expect(botao.hasAttribute('disabled')).toBe(true);

    digitar('Confirmar senha', 'mare-de-concreto-7');
    expect(screen.queryByText('As duas senhas não são iguais.')).toBeNull();
    expect(botao.hasAttribute('disabled')).toBe(false);
  });

  it('e-mail já usado mostra o erro no campo e-mail', async () => {
    servidor({
      '/api/auth/cadastro': [
        {
          status: 409,
          corpo: {
            erro: {
              codigo: 'EMAIL_EM_USO',
              mensagem: 'Este e-mail já tem conta.',
              campos: { email: 'Este e-mail já tem conta. Entre com ele ou com o Discord.' },
            },
          },
        },
      ],
    });
    abrir('/criar-conta');
    await screen.findByLabelText('E-mail');
    await preencher();
    fireEvent.click(screen.getByRole('checkbox'));

    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    const email = screen.getByLabelText('E-mail');
    await waitFor(() => {
      expect(email.getAttribute('aria-invalid')).toBe('true');
    });
    const descricao = document.getElementById(email.getAttribute('aria-describedby') ?? '');
    expect(descricao?.textContent).toContain('Este e-mail já tem conta');
  });

  it('cadastro certo entra direto na Central', async () => {
    const chamadas = servidor({ '/api/auth/cadastro': [{ status: 201, corpo: {} }] });
    abrir('/criar-conta');
    await screen.findByLabelText('E-mail');
    await preencher();
    fireEvent.click(screen.getByRole('checkbox'));

    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(
      await screen.findByRole('heading', { name: /^(Bom dia|Boa tarde|Boa noite), Marta\.$/ }),
    ).toBeDefined();
    expect(chamadas.find((c) => c.url === '/api/auth/cadastro')?.corpo).toMatchObject({
      nome: 'Marta Quintela',
      aceite: true,
    });
  });

  it('quando exige confirmação, mostra tela de confirmar e-mail sem entrar e permite reenviar', async () => {
    const chamadas = servidor({
      '/api/auth/cadastro': [{ status: 201, corpo: { precisaConfirmar: true } }],
      '/api/auth/reenviar-confirmacao': [{ status: 204 }],
    });
    abrir('/criar-conta');
    await screen.findByLabelText('E-mail');
    await preencher();
    fireEvent.click(screen.getByRole('checkbox'));

    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByRole('heading', { name: 'Confirme seu e-mail' })).toBeDefined();
    expect(screen.getByTestId('endereco').textContent).toBe('/criar-conta');
    expect(screen.getByRole('link', { name: 'Ir para o login' }).getAttribute('href')).toBe(
      '/entrar',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reenviar e-mail de confirmação' }));
    expect(await screen.findByText(/Enviamos outro link de confirmação/)).toBeDefined();
    expect(chamadas.find((c) => c.url === '/api/auth/reenviar-confirmacao')?.corpo).toEqual({
      email: 'marta@exemplo.com',
    });
  });
});

describe('Redefinir senha', () => {
  it('confere as duas senhas, troca e entra na Central', async () => {
    const chamadas = servidor({
      '/api/auth/redefinir': [{ status: 200, corpo: { usuario: { id: 'usr_1', nome: 'Marta' } } }],
    });
    abrir('/redefinir-senha?token=codigo-do-link');

    const salvar = await screen.findByRole('button', { name: 'Salvar e entrar' });
    digitar('Senha nova', 'torre-de-radio-77');
    digitar('Repita a senha nova', 'torre-de-radio-7');
    expect(screen.getByText('As duas senhas não são iguais.')).toBeDefined();
    expect((salvar as HTMLButtonElement).disabled).toBe(true);

    digitar('Repita a senha nova', 'torre-de-radio-77');
    fireEvent.click(salvar);

    await waitFor(() => {
      expect(screen.getByTestId('endereco').textContent).toBe('/');
    });
    expect(chamadas.find((c) => c.url === '/api/auth/redefinir')?.corpo).toEqual({
      token: 'codigo-do-link',
      senha: 'torre-de-radio-77',
    });
  });

  it('link vencido ou usado: diz o que fazer', async () => {
    servidor({
      '/api/auth/redefinir': [
        {
          status: 400,
          corpo: {
            erro: {
              codigo: 'LINK_INVALIDO',
              mensagem: 'Este link venceu ou já foi usado. Peça outro em "Esqueci a senha".',
            },
          },
        },
      ],
    });
    abrir('/redefinir-senha?token=velho');

    digitar('Senha nova', 'torre-de-radio-77');
    digitar('Repita a senha nova', 'torre-de-radio-77');
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar e entrar' }));

    expect(await screen.findByText(/Este link venceu ou já foi usado/)).toBeDefined();
  });

  it('sem o código no endereço, nem mostra o formulário', async () => {
    servidor({});
    abrir('/redefinir-senha');
    expect(await screen.findByText(/Este endereço está incompleto/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Salvar e entrar' })).toBeNull();
  });
});
