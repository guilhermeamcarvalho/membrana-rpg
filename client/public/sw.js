// Service worker do PWA (4.14): guarda só os arquivos estáticos do app (o JavaScript e o CSS com
// hash, as fontes e os ícones) e a página inicial, para abrir rápido e instalar no celular.
// A API, a mesa ao vivo e os uploads NUNCA passam pelo cache: vão sempre direto à rede.
/* global self, caches, fetch, URL */
const VERSAO = 'membrana-estaticos-v1';

/** Arquivos com hash no nome ou que quase nunca mudam: primeiro o cache, depois a rede. */
const ESTATICOS = ['/assets/', '/fonts/', '/icones/'];
const SOLTOS = ['/favicon.ico', '/favicon.svg', '/apple-touch-icon.png', '/manifest.webmanifest'];

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      for (const nome of await caches.keys()) {
        if (nome !== VERSAO) await caches.delete(nome);
      }
      await self.clients.claim();
    })(),
  );
});

/** Só o que é do próprio app e é estático; nada de /api, /socket.io ou arquivos enviados. */
function ehEstatico(url) {
  return ESTATICOS.some((p) => url.pathname.startsWith(p)) || SOLTOS.includes(url.pathname);
}

async function primeiroOCache(pedido) {
  const cache = await caches.open(VERSAO);
  const guardada = await cache.match(pedido);
  if (guardada) return guardada;
  const resposta = await fetch(pedido);
  if (resposta.ok) await cache.put(pedido, resposta.clone());
  return resposta;
}

/** Páginas: sempre a rede (o app novo depois de um deploy); sem rede, a última página aberta. */
async function primeiroARede(pedido) {
  const cache = await caches.open(VERSAO);
  try {
    const resposta = await fetch(pedido);
    if (resposta.ok) await cache.put('/', resposta.clone());
    return resposta;
  } catch (erro) {
    const guardada = await cache.match('/');
    if (guardada) return guardada;
    throw erro;
  }
}

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;
  if (pedido.mode === 'navigate') {
    evento.respondWith(primeiroARede(pedido));
    return;
  }
  if (ehEstatico(url)) evento.respondWith(primeiroOCache(pedido));
});
