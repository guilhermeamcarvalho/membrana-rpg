// O service worker (client/public/sw.js) roda fora do bundle: o teste carrega o arquivo de verdade
// com um `self`, `caches` e `fetch` de mentira e confere o que ele responde e o que deixa passar.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const codigo = readFileSync(join(import.meta.dirname, '../../public/sw.js'), 'utf8');

type Ouvinte = (evento: unknown) => void;

function carregarSw() {
  const ouvintes = new Map<string, Ouvinte>();
  const guardados = new Map<string, Response>();
  const cache = {
    match: vi.fn((chave: Request | string) =>
      Promise.resolve(guardados.get(typeof chave === 'string' ? chave : chave.url)),
    ),
    put: vi.fn((chave: Request | string, resposta: Response) => {
      guardados.set(typeof chave === 'string' ? chave : chave.url, resposta);
      return Promise.resolve();
    }),
  };
  const caches = {
    open: vi.fn(() => Promise.resolve(cache)),
    keys: vi.fn(() => Promise.resolve([])),
    delete: vi.fn(() => Promise.resolve(true)),
  };
  const rede = vi.fn(() => Promise.resolve(new Response('da rede')));
  const self = {
    location: { origin: 'https://membrana.test' },
    addEventListener: (tipo: string, ouvinte: Ouvinte) => ouvintes.set(tipo, ouvinte),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  };
  // O arquivo é JavaScript puro, carregado como o navegador carregaria: num escopo próprio.
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const rodar = new Function('self', 'caches', 'fetch', codigo) as (...args: unknown[]) => void;
  rodar(self, caches, rede);

  function buscar(caminho: string, opcoes: { method?: string; mode?: string } = {}) {
    const respondeu = vi.fn();
    ouvintes.get('fetch')?.({
      request: {
        url: `https://membrana.test${caminho}`,
        method: opcoes.method ?? 'GET',
        mode: opcoes.mode ?? 'cors',
      },
      respondWith: respondeu,
    });
    return respondeu;
  }
  return { buscar, cache, rede };
}

describe('service worker do PWA', () => {
  it('nunca responde a API, a mesa ao vivo nem os uploads: vão direto à rede', () => {
    const { buscar } = carregarSw();
    for (const caminho of [
      '/api/campanhas/1',
      '/api/me',
      '/api/imagens/abc.webp',
      '/socket.io/?EIO=4&transport=polling',
    ]) {
      expect(buscar(caminho), caminho).not.toHaveBeenCalled();
    }
  });

  it('não mexe em pedidos que não são GET', () => {
    const { buscar } = carregarSw();
    expect(buscar('/assets/index-abc.js', { method: 'POST' })).not.toHaveBeenCalled();
  });

  it('serve do cache os arquivos estáticos (assets, fontes, ícones)', async () => {
    const { buscar, cache, rede } = carregarSw();
    for (const caminho of ['/assets/index-abc.js', '/fonts/x.woff2', '/icones/icone-192.png']) {
      const respondeu = buscar(caminho);
      expect(respondeu, caminho).toHaveBeenCalledOnce();
      await (respondeu.mock.calls[0]?.[0] as Promise<Response>);
    }
    expect(rede).toHaveBeenCalledTimes(3);
    expect(cache.put).toHaveBeenCalledTimes(3);
  });

  it('abre a página pela rede e só usa a guardada quando a rede cai', async () => {
    const { buscar, rede } = carregarSw();
    const primeira = buscar('/casos', { mode: 'navigate' });
    expect(await (primeira.mock.calls[0]?.[0] as Promise<Response>).then((r) => r.text())).toBe(
      'da rede',
    );
    rede.mockRejectedValueOnce(new TypeError('sem rede'));
    const semRede = buscar('/casos', { mode: 'navigate' });
    expect(await (semRede.mock.calls[0]?.[0] as Promise<Response>)).toBeInstanceOf(Response);
  });
});
