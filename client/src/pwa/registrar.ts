// PWA (4.14): registra o service worker de client/public/sw.js, só no build de produção. Em
// desenvolvimento, um cache dos arquivos atrapalharia o recarregamento do Vite.
export function registrarServiceWorker(
  prod: boolean = import.meta.env.PROD,
  navegador: Navigator = navigator,
) {
  if (!prod || !('serviceWorker' in navegador)) return;
  // Depois que a página carregou: o registro não disputa a rede com o primeiro desenho.
  window.addEventListener('load', () => {
    navegador.serviceWorker.register('/sw.js').catch(() => {
      // Sem service worker, o app funciona igual: só não fica instalável.
    });
  });
}
