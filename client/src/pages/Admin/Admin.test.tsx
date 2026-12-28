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
    sessoes: 5,
    casos: { mestre: 1, jogador: 2 },
  }),
  pessoa({ id: 'usr_caio', nome: 'Caio', email: null, entradas: ['discord'] }),
  pessoa({ id: 'usr_demo', nome: 'Mestre da demo', email: 'mestre@demo.membrana.app', demo: true }),
  pessoa({ id: 'usr_ze', nome: 'Zé Sem Porta', email: null, entradas: [], sessoes: 1 }),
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
  const lista = await screen.findByRole('list', { name: 'Usuários' });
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

  it('lista os usuários com as marcas, a entrada e só as ações que valem para cada um', async () => {
    montar();
    const marta = await cartao('Marta');
    expect(within(marta).getByText('Você')).toBeDefined();
    expect(within(marta).getByText('Administrador')).toBeDefined();
    // A própria conta não se desconecta nem se bloqueia.
    expect(within(marta).queryByRole('button', { name: /Desconectar|Bloquear/ })).toBeNull();

    const rui = await cartao('Rui Batista');
    expect(rui.textContent).toContain('E-mail e senha · Discord');
    expect(rui.textContent).toContain('Mestra 1 · joga 2');
    // Muitos aparelhos ganham destaque.
    expect(within(rui).getByTitle(/Muitos aparelhos/).textContent).toContain('Em 5 aparelhos');
    // As do dia a dia primeiro; a que tranca a conta por último.
    expect(
      within(rui)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual([
      'Redefinir a senha de Rui Batista',
      'Desconectar Rui Batista de todos os aparelhos',
      'Bloquear Rui Batista',
    ]);
    expect(within(await cartao('Marta')).queryByTitle(/Muitos aparelhos/)).toBeNull();

    const caio = await cartao('Caio');
    // Só entra pelo Discord e não tem aparelho conectado: nem senha nem sessão para mexer.
    expect(
      within(caio)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Bloquear Caio']);

    const demo = await cartao('Mestre da demo');
    expect(demo.textContent).toContain('As contas da demo não mudam por aqui.');
    expect(within(demo).queryByRole('button')).toBeNull();

    // Sem forma de entrar: não há senha para trocar nem sessão para encerrar; bloquear ainda vale.
    const ze = await cartao('Zé Sem Porta');
    expect(ze.textContent).toContain('Sem forma de entrar');
    expect(within(ze).queryByRole('button', { name: /Redefinir|Desconectar/ })).toBeNull();
    expect(within(ze).getByRole('button', { name: 'Bloquear Zé Sem Porta' })).toBeDefined();
  });

  it('o resumo e os filtros rápidos, com a conta de cada filtro', async () => {
    montar();
    await cartao('Marta');
    expect(screen.getByLabelText('Resumo dos usuários').textContent).toContain(
      '4 usuários reais · 3 conectados agora',
    );
    const filtros = screen.getByRole('group', { name: 'Filtrar usuários' });
    const filtro = (nome: string) =>
      within(filtros).getByRole('button', { name: new RegExp(`^${nome}`) });
    expect(filtro('Todos').getAttribute('aria-pressed')).toBe('true');
    expect(filtro('Todos').textContent).toBe('Todos5');
    expect(filtro('Bloqueados').textContent).toBe('Bloqueados0');

    const nomes = () =>
      within(screen.getByRole('list', { name: 'Usuários' }))
        .getAllByRole('listitem')
        .map((li) => li.querySelector('b')?.textContent);
    fireEvent.click(filtro('Demo'));
    expect(filtro('Demo').getAttribute('aria-pressed')).toBe('true');
    expect(nomes()).toEqual(['Mestre da demo']);
    fireEvent.click(filtro('Admins'));
    expect(nomes()).toEqual(['Marta']);
    fireEvent.click(filtro('Reais'));
    expect(nomes()).not.toContain('Mestre da demo');
    expect(nomes()).toHaveLength(4);
    fireEvent.click(filtro('Bloqueados'));
    expect(screen.getByText('Nenhum usuário neste filtro.')).toBeDefined();
  });

  it('a busca filtra por nome ou e-mail', async () => {
    montar();
    await cartao('Marta');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar usuário por nome ou e-mail' }), {
      target: { value: 'rui@' },
    });
    const lista = screen.getByRole('list', { name: 'Usuários' });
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
      expect(within(await cartao('Rui Batista')).getByText('Bloqueado')).toBeDefined();
    });
    expect(
      within(await cartao('Rui Batista')).getByRole('button', { name: 'Desbloquear Rui Batista' }),
    ).toBeDefined();
    expect(chamadas.filter((c) => c.url === '/api/admin/pessoas')).toHaveLength(2);
  });

  it('a aba Casos mostra o código, a atividade, o conteúdo e abre o dossiê dos casos do administrador', async () => {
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
      meuPapel: 'mestre',
    };
    const alheio: CasoNoAdmin = {
      ...caso,
      id: 'cmp_2',
      numero: 2,
      nome: 'A Casa da Rua Doze',
      mestre: 'Rui Batista',
      ultimaSessaoEm: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      meuPapel: null,
    };
    montar({ 'GET /api/admin/casos': json(200, { casos: [caso, alheio] }) }, '/admin?aba=casos');
    const lista = await screen.findByRole('list', { name: 'Casos' });
    const [meu, outro] = within(lista).getAllByRole('listitem') as [HTMLElement, HTMLElement];
    expect(within(meu).getByText('O Sinal de Santa Ermida', { selector: 'b' })).toBeDefined();
    expect(within(meu).getByText('Nº 017')).toBeDefined();
    expect(meu.textContent).toContain('4 cenas · 3 personagens · 1 pista');
    expect(meu.textContent).toContain('Nenhuma ainda');
    expect(within(meu).getByText('Sem sessões')).toBeDefined();
    expect(
      within(meu)
        .getByRole('link', { name: 'Abrir o dossiê de O Sinal de Santa Ermida' })
        .getAttribute('href'),
    ).toBe('/casos/cmp_1');

    expect(within(outro).getByText('Ativo')).toBeDefined();
    expect(within(outro).queryByRole('link')).toBeNull();
    expect(outro.textContent).toContain('Você não está neste caso');
    expect(screen.getByLabelText('Resumo dos casos').textContent).toContain(
      '2 casos · 1 ativo · 0 encerrados',
    );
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
    expect(screen.getByLabelText('Resumo do sistema').textContent).toContain('Backup atrasado');
  });
});
