import { afterEach, describe, expect, it } from 'vitest';
import { acharAlvo, passoDaVez, type PassoDoTutorial } from './alvo.ts';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('acharAlvo', () => {
  it('pelo seletor CSS', () => {
    document.body.innerHTML = '<header class="mesa-topo">Topo</header>';
    expect(acharAlvo({ css: '.mesa-topo' })?.textContent).toBe('Topo');
    expect(acharAlvo({ css: '.nada' })).toBeNull();
  });

  it('pelo papel e pelo nome (aria-label ou texto), inteiro ou pelo começo', () => {
    document.body.innerHTML = `
      <button>Escudo</button>
      <button aria-label="Tirar 1 PV de Rita">−</button>
      <div role="tab">Pistas <span>2</span></div>`;
    expect(acharAlvo({ papel: 'button', nome: 'Escudo' })?.textContent).toBe('Escudo');
    expect(acharAlvo({ papel: 'button', nome: 'Esc' })).toBeNull();
    expect(acharAlvo({ papel: 'button', nome: 'Tirar 1 PV de ', parcial: true })).not.toBeNull();
    expect(acharAlvo({ papel: 'tab', nome: 'Pistas', parcial: true })).not.toBeNull();
    expect(acharAlvo({ papel: 'tab', nome: 'Pistas' })).toBeNull();
  });

  it('só dentro de uma área, e nunca no que está escondido', () => {
    document.body.innerHTML = `
      <div class="a"><div role="tab">Pistas</div></div>
      <div class="gaveta"><div role="tab" id="certa">Pistas</div></div>
      <div hidden><button>Oculto</button></div>`;
    expect(acharAlvo({ papel: 'tab', nome: 'Pistas', dentro: '.gaveta' })?.id).toBe('certa');
    expect(acharAlvo({ papel: 'button', nome: 'Oculto' })).toBeNull();
  });
});

describe('passoDaVez', () => {
  const passos: PassoDoTutorial[] = [
    { alvo: { papel: 'button', nome: 'Grupo' }, texto: 'abra o grupo' },
    { alvo: { papel: 'button', nome: 'Breu' }, texto: 'escolha o breu' },
  ];

  it('o passo mais adiantado que está na tela', () => {
    document.body.innerHTML = '<button>Grupo</button>';
    expect(passoDaVez(passos)?.passo.texto).toBe('abra o grupo');
    document.body.innerHTML = '<button>Grupo</button><button>Breu</button>';
    expect(passoDaVez(passos)?.passo.texto).toBe('escolha o breu');
  });

  it('um ponto do mapa vale quando o mapa sabe onde ele está na tela', () => {
    const noMapa: PassoDoTutorial[] = [{ ponto: { x: 10, y: 20 }, texto: 'arraste' }];
    expect(passoDaVez(noMapa)).toBeNull();
    const achado = passoDaVez(noMapa, (p) => ({ x: p.x * 2, y: p.y * 2, raio: 30 }));
    expect(achado?.retangulo).toEqual({ x: -10, y: 10, largura: 60, altura: 60 });
  });

  it('nada na tela: nenhum passo', () => {
    expect(passoDaVez(passos)).toBeNull();
  });

  it('um passo que requer outra coisa na tela só vale com ela à vista', () => {
    const naMira: PassoDoTutorial[] = [
      { alvo: { papel: 'button', nome: 'Atacar' }, texto: 'mire' },
      {
        ponto: { x: 10, y: 20 },
        requer: { papel: 'button', nome: 'Cancelar mira' },
        texto: 'clique no alvo',
      },
    ];
    const ponto = (p: { x: number; y: number }) => ({ ...p, raio: 10 });
    document.body.innerHTML = '<button>Atacar</button>';
    expect(passoDaVez(naMira, ponto)?.passo.texto).toBe('mire');
    document.body.innerHTML = '<button>Cancelar mira</button>';
    expect(passoDaVez(naMira, ponto)?.passo.texto).toBe('clique no alvo');
  });
});
