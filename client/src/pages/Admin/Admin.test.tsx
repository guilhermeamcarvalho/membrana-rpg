import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { CasoNoAdmin, PessoaNoAdmin, SistemaNoAdmin } from '@membrana/shared';
import { abrir, json, MARTA, servidor, type Respostas } from '../../teste/apoio.tsx';

afterEach(() => {
  cleanup();
});

const ADMIN = { ...MARTA, admin: true };

const pessoa = (campos: Partial<PessoaNoAdmin>): PessoaNoAdmin => ({
  id: 'usr_x',
  nome: 'Alguém',
  email: 'alguem@exemplo.com',
  entradas: ['email'],
  criadaEm: '2026-11-02T12:00:00Z',
  ultimoAcessoEm: null,
  bloqueadaEm: null,
  admin: false,
  demo: false,
  casos: { mestre: 0, jogador: 0 },
  sessoes: 0,
  ...campos,
});

const PESSOAS: PessoaNoAdmin[] = [
  pessoa({ id: MARTA.id, nome: 'Marta', email: MARTA.email, admin: true, sessoes: 1 }),
  pessoa({
    id: 'usr_rui',
    nome: 'Rui Batista',
    email: 'rui@exemplo.com',
    entradas: ['discord', 'email'],
    sessoes: 2,
    casos: { mestre: 1, jogador: 2 },
  }),
  pessoa({ id: 'usr_caio', nome: 'Caio', email: null, entradas: ['discord'] }),
  pessoa({ id: 'usr_demo', nome: 'Mestre da demo', email: 'mestre@demo.membrana.app', demo: true }),
];

function montar(rotas: Respostas = {}, caminho = '/admin') {
  const chamadas = servidor({
    'GET /api/me': json(200, { usuario: ADMIN }),
    'GET /api/me/personagens': json(200, { personagens: [] }),
    'GET /api/campanhas': json(200, { campanhas: [] }),
    'GET /api/admin/pessoas': json(200, { pessoas: PESSOAS }),
    ...rotas,
  });
  abrir(caminho);
  return chamadas;
}

const cartao = async (nome: string) => {
  const lista = await screen.findByRole('list', { name: 'Pessoas' });
  const item = within(lista)
    .getAllByRole('listitem')
    .find((li) => within(li).queryByText(nome, { selector: 'b' }));
  if (!item) throw new Error(`sem o cartão de ${nome}`);
  return item;
};

describe('Administração', () => {
  it('para quem não é administrador, é "Página não encontrada", sem pedir nada ao servidor', async () => {
    const chamadas = servidor({ 'GET /api/campanhas': json(200, { campanhas: [] }) });
    abrir('/admin');
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeDefined();
    expect(chamadas.some((c) => c.url.startsWith('/api/admin'))).toBe(false);
    expect(screen.queryByRole('link', { name: 'Administração' })).toBeNull();
  });

  it('o menu mostra Administração só para o administrador', async () => {
    montar();
    expect(await screen.findByRole('heading', { name: 'Administração', level: 1 })).toBeDefined();
    // Computador: no menu de cima. A barra do celular não tem (no celular, o link fica no Perfil).
    const [menu, barraDoCelular] = screen.getAllByRole('navigation', { name: 'Principal' });
    expect(within(menu as HTMLElement).getByRole('link', { name: 'Administração' })).toBeDefined();
    expect(
      within(barraDoCelular as HTMLElement).queryByRole('link', { name: 'Administração' }),
    ).toBeNull();
  });

  it('no Perfil (o caminho do celular), o administrador tem o link para a página', async () => {
    montar({}, '/perfil');
    await screen.findByRole('heading', { name: 'Marta', level: 1 });
    const conteudo = screen.getByRole('main');
    expect(within(conteudo).getByRole('link', { name: 'Administração' }).getAttribute('href')).toBe(
      '/admin',
    );
  });

  it('lista as pessoas com as marcas, a entrada e as ações que valem para cada uma', async () => {
    montar();
    const marta = await cartao('Marta');
    expect(within(marta).getByText('Você')).toBeDefined();
    expect(within(marta).getByText('Administrador')).toBeDefined();
    // A própria conta não se desconecta nem se bloqueia.
    expect(within(marta).queryByRole('button', { name: /Encerrar|Bloquear/ })).toBeNull();

    const rui = await cartao('Rui Batista');
    expect(rui.textContent).toContain('E-mail e senha · Discord');
    expect(rui.textContent).toContain('Mestra 1 · joga 2');
    expect(rui.textContent).toContain('Em 2 aparelhos');
    expect(within(rui).getByRole('button', { name: 'Bloquear Rui Batista' })).toBeDefined();

    const caio = await cartao('Caio');
    expect(within(caio).getByRole('button', { name: 'Redefinir a senha de Caio' })).toHaveProperty(
      'disabled',
      true,
    );

    const demo = await cartao('Mestre da demo');
    expect(demo.textContent).toContain('As contas da demo não mudam por aqui.');
    expect(within(demo).queryByRole('button')).toBeNull();
  });

  it('a busca filtra por nome ou e-mail', async () => {
    montar();
    await cartao('Marta');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar pessoa por nome ou e-mail' }), {
      target: { value: 'rui@' },
    });
    const lista = screen.getByRole('list', { name: 'Pessoas' });
    expect(within(lista).getAllByRole('listitem')).toHaveLength(1);
  });

  it('redefinir senha pede confirmação e mostra a senha provisória', async () => {
    const chamadas = montar({
      'POST /api/admin/pessoas/usr_rui/senha': json(200, {
        nome: 'Rui Batista',
        email: 'rui@exemplo.com',
        senha: 'Kq7mW2xPa9Ht3n',
      }),
    });
    fireEvent.click(
      within(await cartao('Rui Batista')).getByRole('button', {
        name: 'Redefinir a senha de Rui Batista',
      }),
    );
    const confirmacao = screen.getByRole('dialog', {
      name: 'Gerar uma senha provisória para Rui Batista?',
    });
    fireEvent.click(within(confirmacao).getByRole('button', { name: 'Gerar senha' }));
    const janela = await screen.findByRole('dialog', { name: 'Senha provisória de Rui Batista' });
    expect(within(janela).getByLabelText('Senha provisória').textContent).toBe('Kq7mW2xPa9Ht3n');
    expect(chamadas.some((c) => c.metodo === 'POST' && c.url.endsWith('/senha'))).toBe(true);
  });

  it('bloquear pede confirmação, chama o servidor e relê a lista', async () => {
    let bloqueado = false;
    const chamadas = montar({
      'GET /api/admin/pessoas': () =>
        json(200, {
          pessoas: PESSOAS.map((p) =>
            p.id === 'usr_rui' && bloqueado ? { ...p, bloqueadaEm: '2026-12-28T12:00:00Z' } : p,
          ),
        }),
      'POST /api/admin/pessoas/usr_rui/bloquear': () => {
        bloqueado = true;
        return json(200, {});
      },
    });
    fireEvent.click(
      within(await cartao('Rui Batista')).getByRole('button', { name: 'Bloquear Rui Batista' }),
    );
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Bloquear Rui Batista?' })).getByRole('button', {
        name: 'Bloquear',
      }),
    );
    await waitFor(async () => {
      expect(within(await cartao('Rui Batista')).getByText('Bloqueada')).toBeDefined();
    });
    expect(
      within(await cartao('Rui Batista')).getByRole('button', { name: 'Desbloquear Rui Batista' }),
    ).toBeDefined();
    expect(chamadas.filter((c) => c.url === '/api/admin/pessoas')).toHaveLength(2);
  });

  it('a aba Casos mostra o conteúdo e a última sessão de cada caso', async () => {
    const caso: CasoNoAdmin = {
      id: 'cmp_1',
      numero: 17,
      nome: 'O Sinal de Santa Ermida',
      mestre: 'Marta',
      jogadores: 3,
      cenas: 4,
      personagens: 3,
      pistas: 1,
      ultimaSessaoEm: null,
      criadoEm: '2026-11-02T12:00:00Z',
      encerradoEm: null,
      demo: false,
    };
    montar({ 'GET /api/admin/casos': json(200, { casos: [caso] }) }, '/admin?aba=casos');
    const lista = await screen.findByRole('list', { name: 'Casos' });
    const item = within(lista).getByRole('listitem');
    expect(item.textContent).toContain('O Sinal de Santa Ermida');
    expect(item.textContent).toContain('4 cenas · 3 personagens · 1 pista');
    expect(item.textContent).toContain('Nenhuma ainda');
  });

  it('a aba Sistema avisa quando o backup está atrasado', async () => {
    const sistema: SistemaNoAdmin = {
      versao: 'abc1234',
      node: 'v26.13.1',
      ligadoDesde: '2026-12-27T10:00:00Z',
      smtp: false,
      discord: true,
      demo: true,
      bancoBytes: 5 * 1024 * 1024,
      uploads: { arquivos: 12, bytes: 3 * 1024 * 1024 },
      ultimoBackupEm: null,
    };
    montar({ 'GET /api/admin/sistema': json(200, sistema) }, '/admin?aba=sistema');
    expect(await screen.findByText('abc1234')).toBeDefined();
    expect(screen.getByText('5 MB')).toBeDefined();
    expect(screen.getByText('12 arquivos · 3 MB', { exact: false })).toBeDefined();
    expect(screen.getByText('Sem anotação', { exact: false })).toBeDefined();
    expect(screen.getByText('Atrasado: veja os logs do backup')).toBeDefined();
  });
});
