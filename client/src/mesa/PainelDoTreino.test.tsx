// O treino na mesa (de mestre e de jogador): a apresentação na primeira vez, a missão da vez com o apontador
// (anel e balão), a barra com o progresso e a lista, e os botões Recomeçar e Sair do treino.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { BREU_DO_TREINO, type PapelDoTreino, type VisaoDaMesa } from '@membrana/shared';
import { json, servidor } from '../teste/apoio.tsx';
import { ToastProvider } from '../ui/index.ts';
import { CHAVE_DA_APRESENTACAO, PainelDoTreino } from './PainelDoTreino.tsx';
import { TAREFAS_DO_JOGADOR, TAREFAS_DO_MESTRE } from './treino.ts';

const TOTAL = String(TAREFAS_DO_MESTRE.length);

beforeEach(() => {
  localStorage.setItem(CHAVE_DA_APRESENTACAO, '1');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const VISAO: VisaoDaMesa = {
  papel: 'mestre',
  mapa: null,
  tokens: [],
  props: [],
  breu: [...BREU_DO_TREINO],
  nevoa: 0,
  nevoaAreas: [],
  pois: [],
  passagens: [],
  pistas: [],
  inventario: [],
  trilha: null,
};

function Endereco() {
  const local = useLocation();
  return <output data-testid="endereco">{local.pathname}</output>;
}

function montar(escudoAberto = false, papel: PapelDoTreino = 'mestre') {
  const tela = (aberto: boolean) => (
    <ToastProvider>
      <MemoryRouter initialEntries={['/campanhas/cmp_t/mesa']}>
        <PainelDoTreino
          papel={papel}
          campanhaId="cmp_t"
          visao={VISAO}
          eventos={[]}
          meuId="usr_1"
          // O mestre abre o Escudo (numa nova guia); quem joga, a ficha (no modal do topo).
          gaveta={null}
          escudoAberto={aberto && papel === 'mestre'}
          fichaAberta={aberto && papel === 'jogador'}
        />
        <Endereco />
      </MemoryRouter>
    </ToastProvider>
  );
  const r = render(tela(escudoAberto));
  return {
    trocar: (aberto: boolean) => {
      r.rerender(tela(aberto));
    },
  };
}

const barra = () => screen.getByRole('region', { name: /^Treino de / });
const dica = () => screen.getByRole('region', { name: 'Dica do treino' });
/** Uma opção do menu ⋯ da barra. */
function opcao(nome: string) {
  fireEvent.click(within(barra()).getByRole('button', { name: 'Opções do treino' }));
  const papel = nome === 'Dicas na tela' ? 'menuitemcheckbox' : 'menuitem';
  fireEvent.click(screen.getByRole(papel, { name: nome }));
}
function abrirLista() {
  fireEvent.click(within(barra()).getByRole('button', { name: 'Tarefas' }));
}
const tarefa = (titulo: string) => within(barra()).getByText(titulo).closest('li') as HTMLElement;

describe('apresentação da mesa', () => {
  it('abre sozinha na primeira vez e não volta depois de vista', () => {
    localStorage.clear();
    montar();
    const janela = screen.getByRole('dialog', { name: 'Bem-vindo à mesa' });
    fireEvent.click(within(janela).getByRole('button', { name: 'Pular' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    montar();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Rever a apresentação traz a volta de novo', () => {
    montar();
    opcao('Rever a apresentação');
    expect(screen.getByRole('dialog', { name: 'Bem-vindo à mesa' })).toBeDefined();
  });

  it('enquanto ela está aberta, a dica da missão espera', () => {
    localStorage.clear();
    montar();
    expect(screen.queryByRole('region', { name: 'Dica do treino' })).toBeNull();
  });
});

describe('missão da vez', () => {
  it('o balão diz a missão, o passo e o porquê', () => {
    montar();
    expect(within(dica()).getByText(`1 de ${TOTAL}`)).toBeDefined();
    expect(within(dica()).getByText('Abra o Escudo')).toBeDefined();
    const porQue = within(dica()).getByRole('link', { name: /por que isso/i });
    expect(porQue.getAttribute('href')).toBe('/arquivo?secao=como-mestrar&entrada=o-escudo');
    expect(porQue.getAttribute('target')).toBe('_blank');
  });

  it('com o botão na tela, o balão diz exatamente onde clicar e o anel aparece', () => {
    // O Escudo do topo é um link para a nova guia.
    const botao = document.createElement('a');
    botao.href = '/campanhas/cmp_t/escudo';
    botao.textContent = 'Escudo';
    document.body.append(botao);
    montar();
    expect(within(dica()).getByText(/Clique em Escudo, no topo/)).toBeDefined();
    expect(document.querySelector('.tut-anel')).not.toBeNull();
    botao.remove();
  });

  it('feita, comemora na própria faixa (sem aviso por cima do chat) e passa para a próxima', async () => {
    const { trocar } = montar();
    trocar(true);
    expect(await within(barra()).findByText('Feito: Abra o Escudo')).toBeDefined();
    expect(screen.getAllByText('Feito: Abra o Escudo')).toHaveLength(1);
    expect(within(dica()).getByText('Narre a abertura')).toBeDefined();
    expect(within(barra()).getByText(`1 de ${TOTAL}`)).toBeDefined();
    trocar(false);
    abrirLista();
    expect(within(tarefa('Abra o Escudo')).getByText('Feita:')).toBeDefined();
  });

  it('Pular tarefa passa para a próxima e marca como pulada', () => {
    montar();
    fireEvent.click(within(dica()).getByRole('button', { name: 'Pular tarefa' }));
    expect(within(dica()).getByText('Narre a abertura')).toBeDefined();
    abrirLista();
    expect(within(tarefa('Abra o Escudo')).getByText('Pulada:')).toBeDefined();
  });

  it('lembra o que já foi feito ao voltar à mesa', () => {
    montar(true);
    cleanup();
    montar(false);
    expect(within(dica()).getByText('Narre a abertura')).toBeDefined();
  });

  it('Dicas na tela, no menu, tira e traz de volta o balão', () => {
    montar();
    opcao('Dicas na tela');
    expect(screen.queryByRole('region', { name: 'Dica do treino' })).toBeNull();
    opcao('Dicas na tela');
    expect(dica()).toBeDefined();
  });
});

describe('barra do treino', () => {
  it('mostra a missão da vez, o progresso e, aberta, a lista com o porquê de cada tarefa', () => {
    montar();
    expect(within(barra()).getByText(`0 de ${TOTAL}`)).toBeDefined();
    expect(within(barra()).getByText('Missão 1')).toBeDefined();
    expect(within(barra()).getByText('Abra o Escudo')).toBeDefined();
    expect(within(barra()).queryByRole('list')).toBeNull();
    abrirLista();
    expect(within(barra()).getAllByRole('listitem').length).toBe(TAREFAS_DO_MESTRE.length);
    const porQue = within(tarefa('Narre a abertura')).getByRole('link', { name: /por que isso/i });
    expect(porQue.getAttribute('href')).toBe(
      '/arquivo?secao=como-mestrar&entrada=conduzir-a-investigacao',
    );
    const botao = within(barra()).getByRole('button', { name: 'Tarefas' });
    expect(botao.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(botao);
    expect(within(barra()).queryByRole('list')).toBeNull();
  });

  it('Recomeçar cria um treino novo, do zero, e vai para a mesa dele', async () => {
    const chamadas = servidor({ 'POST /api/treino': json(201, { campanhaId: 'cmp_novo' }) });
    montar(true);
    opcao('Recomeçar');
    fireEvent.click(await screen.findByRole('button', { name: 'Recomeçar o treino' }));
    await waitFor(() => {
      expect(screen.getByTestId('endereco').textContent).toBe('/campanhas/cmp_novo/mesa');
    });
    expect(chamadas).toContainEqual({
      metodo: 'POST',
      url: '/api/treino',
      corpo: { papel: 'mestre' },
    });
    expect(localStorage.getItem('membrana:treino:cmp_t')).toBeNull();
  });

  it('Sair do treino apaga o caso e volta para a Central', async () => {
    const chamadas = servidor({ 'DELETE /api/treino/cmp_t': json(204) });
    montar(true);
    opcao('Sair do treino');
    fireEvent.click(await screen.findByRole('button', { name: 'Sair e apagar' }));
    await waitFor(() => {
      expect(screen.getByTestId('endereco').textContent).toBe('/');
    });
    expect(chamadas.some((c) => c.metodo === 'DELETE')).toBe(true);
    expect(localStorage.getItem('membrana:treino:cmp_t')).toBeNull();
  });

  it('se o servidor falhar, avisa e fica na mesa', async () => {
    servidor({
      'DELETE /api/treino/cmp_t': json(500, { erro: { codigo: 'X', mensagem: 'Deu ruim.' } }),
    });
    montar();
    opcao('Sair do treino');
    fireEvent.click(await screen.findByRole('button', { name: 'Sair e apagar' }));
    expect(await screen.findByText('Deu ruim.')).toBeDefined();
    expect(screen.getByTestId('endereco').textContent).toBe('/campanhas/cmp_t/mesa');
  });
});

describe('treino de jogador', () => {
  const TOTAL_DO_JOGADOR = String(TAREFAS_DO_JOGADOR.length);

  it('tem a própria apresentação: ver a do mestre não a pula', () => {
    montar(false, 'jogador');
    expect(screen.getByRole('dialog', { name: 'Bem-vindo à mesa' })).toBeDefined();
    expect(screen.getByText(/Você joga com a Rita Paiva/)).toBeDefined();
  });

  it('as missões são as do jogador, e o porquê vai para o guia Como jogar', () => {
    localStorage.setItem(`${CHAVE_DA_APRESENTACAO}:jogador`, '1');
    montar(false, 'jogador');
    expect(screen.getByRole('heading', { name: 'Treino de jogador' })).toBeDefined();
    const dica = screen.getByRole('region', { name: 'Dica do treino' });
    expect(within(dica).getByText(`1 de ${TOTAL_DO_JOGADOR}`)).toBeDefined();
    expect(within(dica).getByText('Abra a ficha da Rita')).toBeDefined();
    expect(within(dica).getByRole('link', { name: 'Por que isso?' }).getAttribute('href')).toMatch(
      /como-jogar/,
    );
  });

  it('abrir a ficha marca a primeira missão', async () => {
    localStorage.setItem(`${CHAVE_DA_APRESENTACAO}:jogador`, '1');
    montar(true, 'jogador');
    expect(await within(barra()).findByText('Feito: Abra a ficha da Rita')).toBeDefined();
  });

  it('Recomeçar cria outro treino de jogador', async () => {
    localStorage.setItem(`${CHAVE_DA_APRESENTACAO}:jogador`, '1');
    const chamadas = servidor({ 'POST /api/treino': json(201, { campanhaId: 'cmp_novo' }) });
    montar(false, 'jogador');
    opcao('Recomeçar');
    fireEvent.click(await screen.findByRole('button', { name: 'Recomeçar o treino' }));
    await waitFor(() => {
      expect(screen.getByTestId('endereco').textContent).toBe('/campanhas/cmp_novo/mesa');
    });
    expect(chamadas).toContainEqual({
      metodo: 'POST',
      url: '/api/treino',
      corpo: { papel: 'jogador' },
    });
  });
});
