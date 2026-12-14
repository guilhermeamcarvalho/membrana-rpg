// Onde está cada coisa da interface, para o tutorial apontar: um seletor CSS, ou o papel e o nome
// que a pessoa (e o leitor de tela) vê, como "o botão Escudo". E, para o que é desenhado no mapa
// (canvas), um ponto do mapa que o palco converte para a tela.

export type Alvo =
  | { css: string }
  | {
      papel: 'button' | 'tab' | 'link' | 'combobox';
      /** O aria-label ou, sem ele, o texto. */
      nome: string;
      /** Basta o nome começar assim: "Tirar 1 PV de " serve para qualquer um. */
      parcial?: boolean;
      /** Só dentro desta área (seletor CSS), quando o mesmo nome existe em outro lugar. */
      dentro?: string;
    };

export interface Ponto {
  x: number;
  y: number;
}

export interface Retangulo {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

/** Um ponto do mapa na tela, com o raio da coisa que está lá. Nulo: o mapa ainda não está à vista. */
export type PontoNaTela = (ponto: Ponto) => (Ponto & { raio: number }) | null;

export interface PassoDoTutorial {
  alvo?: Alvo;
  /** Um ponto do mapa (um token, um ponto de interesse). */
  ponto?: Ponto;
  /** Só vale com isto na tela (como "Cancelar mira", ao apontar o alvo de um ataque). */
  requer?: Alvo;
  texto: string;
}

const SELETOR_DO_PAPEL: Record<Extract<Alvo, { papel: string }>['papel'], string> = {
  button: 'button, [role="button"]',
  tab: '[role="tab"]',
  link: 'a[href], [role="link"]',
  combobox: 'select, [role="combobox"]',
};

const escondido = (el: Element) => el.closest('[hidden], [aria-hidden="true"], [inert]') !== null;

const nomeDe = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent).trim();

/** Na tela de verdade, só o que tem tamanho; no teste (sem layout), qualquer um. */
const visivel = (el: Element) => el.getClientRects().length > 0;

function escolher(candidatos: Element[]): Element | null {
  return candidatos.find(visivel) ?? candidatos[0] ?? null;
}

export function acharAlvo(alvo: Alvo, raiz: ParentNode = document): Element | null {
  if ('css' in alvo) {
    return escolher([...raiz.querySelectorAll(alvo.css)].filter((el) => !escondido(el)));
  }
  const areas = alvo.dentro ? [...raiz.querySelectorAll(alvo.dentro)] : [raiz];
  const candidatos = areas
    .flatMap((area) => [...area.querySelectorAll(SELETOR_DO_PAPEL[alvo.papel])])
    .filter((el) => !escondido(el))
    .filter((el) => {
      const nome = nomeDe(el);
      return alvo.parcial ? nome.startsWith(alvo.nome) : nome === alvo.nome;
    });
  return escolher(candidatos);
}

function retanguloDe(el: Element): Retangulo {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, largura: r.width, altura: r.height };
}

/**
 * O passo a mostrar: o mais adiantado da lista que está na tela agora. A ordem dos passos é a
 * ordem do que a pessoa vai abrindo (o grupo, depois a ferramenta, depois o botão dentro dela).
 */
export function passoDaVez(
  passos: readonly PassoDoTutorial[],
  pontoNaTela?: PontoNaTela,
): { passo: PassoDoTutorial; retangulo: Retangulo; elemento?: Element } | null {
  for (let i = passos.length - 1; i >= 0; i--) {
    const passo = passos[i];
    if (!passo || (passo.requer && !acharAlvo(passo.requer))) continue;
    if (passo.alvo) {
      const el = acharAlvo(passo.alvo);
      if (el) return { passo, retangulo: retanguloDe(el), elemento: el };
    } else if (passo.ponto) {
      const naTela = pontoNaTela?.(passo.ponto);
      if (naTela) {
        return {
          passo,
          retangulo: {
            x: naTela.x - naTela.raio,
            y: naTela.y - naTela.raio,
            largura: naTela.raio * 2,
            altura: naTela.raio * 2,
          },
        };
      }
    }
  }
  return null;
}
