import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // O Konva (o mapa da mesa) num arquivo só dele: o código da Mesa muda a cada deploy e o
          // Konva quase nunca, então o navegador continua com ele em cache. Só a Mesa o carrega.
          // Só o pacote `konva`, que não tem dependências: o react-konva traria o React junto, e
          // aí todas as páginas passariam a depender deste arquivo.
          groups: [{ name: 'konva', test: /[\\/]node_modules[\\/]konva[\\/]/ }],
        },
      },
    },
  },
  server: {
    // Em desenvolvimento, as chamadas a /api e a mesa ao vivo (WebSocket) vão para o Fastify.
    proxy: {
      '/api': 'http://127.0.0.1:3000',
      '/socket.io': { target: 'http://127.0.0.1:3000', ws: true },
    },
  },
});
