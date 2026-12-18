// Texturas Canvas 2D em cache e materiais leves para os 4 estilos de dados do Perfil.
// Todas as cores vêm dos tokens CSS (--dado-atr-bg/fg, --dado-per-bg/fg, --dado-bon-bg/fg).
import * as THREE from 'three';
import type { EstiloDeDados } from '@membrana/shared';
import { cantosDaFaceD4 } from './geometrias.ts';
import type { PapelDado3d, TipoDado3d } from './tipos.ts';

interface PaletaDoPapel {
  bg: string;
  fg: string;
}

interface AcabamentoDado {
  shininess: number;
  specular: number;
}

const ACABAMENTO_POR_ESTILO: Record<EstiloDeDados, AcabamentoDado> = {
  classico: { shininess: 48, specular: 0x444444 },
  osso: { shininess: 14, specular: 0x222222 },
  obsidiana: { shininess: 95, specular: 0x777777 },
  membrana: { shininess: 68, specular: 0x555555 },
};

const cacheTexturas = new Map<string, THREE.CanvasTexture>();

function lerPaletaDoCss(papel: PapelDado3d, elemento?: HTMLElement | null): PaletaDoPapel {
  const alvo = elemento ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!alvo || typeof getComputedStyle !== 'function') {
    return { bg: 'rgb(159, 42, 29)', fg: 'rgb(255, 255, 255)' };
  }
  const estilo = getComputedStyle(alvo);
  const prefixo = papel === 'atributo' ? 'atr' : papel === 'pericia' ? 'per' : 'bon';
  const bg =
    estilo.getPropertyValue(`--dado-${prefixo}-bg`).trim() ||
    estilo.getPropertyValue('--red').trim() ||
    'rgb(159, 42, 29)';
  const fg =
    estilo.getPropertyValue(`--dado-${prefixo}-fg`).trim() ||
    estilo.getPropertyValue('--white').trim() ||
    'rgb(255, 255, 255)';
  return { bg, fg };
}

function precisaSublinhar(numero: number, tipo: TipoDado3d): boolean {
  if (tipo === 'd4' || tipo === 'd8') return false;
  return numero === 6 || numero === 9;
}

function criarTexturaFace(
  tipo: TipoDado3d,
  rotuloTexto: string,
  paleta: PaletaDoPapel,
  estilo: EstiloDeDados,
): THREE.CanvasTexture {
  const chave = `${tipo}|${estilo}|${paleta.bg}|${paleta.fg}|${rotuloTexto}`;
  const existente = cacheTexturas.get(chave);
  if (existente) return existente;

  const tamanho = 128;
  const canvas = document.createElement('canvas');
  canvas.width = tamanho;
  canvas.height = tamanho;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = paleta.bg;
    ctx.fillRect(0, 0, tamanho, tamanho);

    // Sombra suave na borda da faceta para destacar arestas dos poliedros.
    const grad = ctx.createRadialGradient(
      tamanho / 2,
      tamanho / 2,
      tamanho * 0.12,
      tamanho / 2,
      tamanho / 2,
      tamanho * 0.72,
    );
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    grad.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, tamanho, tamanho);

    ctx.fillStyle = paleta.fg;
    ctx.strokeStyle = paleta.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (tipo === 'd4') {
      const [c0, c1, c2] = rotuloTexto.split(',');
      // Posições UV invertidas no canvas (y = (1 - v) * tamanho) e direções a partir do centro.
      const cantos: readonly { x: number; y: number; valor: string }[] = [
        { x: tamanho * 0.5, y: tamanho * 0.29, valor: c0 ?? '1' },
        { x: tamanho * 0.28, y: tamanho * 0.67, valor: c1 ?? '2' },
        { x: tamanho * 0.72, y: tamanho * 0.67, valor: c2 ?? '3' },
      ];
      const cx = tamanho * 0.5;
      const cy = tamanho * 0.54;
      ctx.font = '700 22px system-ui, sans-serif';
      for (const canto of cantos) {
        const angulo = Math.atan2(canto.y - cy, canto.x - cx) + Math.PI / 2;
        ctx.save();
        ctx.translate(canto.x, canto.y);
        ctx.rotate(angulo);
        ctx.fillText(canto.valor, 0, 0);
        ctx.restore();
      }
    } else {
      const num = Number(rotuloTexto);
      const fontePx = tipo === 'd20' ? 38 : tipo === 'd12' || tipo === 'd10' ? 42 : 52;
      ctx.font = `700 ${String(fontePx)}px system-ui, sans-serif`;
      const yTexto = tipo === 'd10' ? tamanho * 0.54 : tamanho * 0.51;
      ctx.fillText(rotuloTexto, tamanho / 2, yTexto);

      if (precisaSublinhar(num, tipo)) {
        const larguraBarra = fontePx * 0.42;
        const yBarra = yTexto + fontePx * 0.42;
        ctx.lineWidth = Math.max(2, Math.round(fontePx * 0.08));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tamanho / 2 - larguraBarra / 2, yBarra);
        ctx.lineTo(tamanho / 2 + larguraBarra / 2, yBarra);
        ctx.stroke();
      }
    }
  }

  const textura = new THREE.CanvasTexture(canvas);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = 2;
  textura.needsUpdate = true;
  cacheTexturas.set(chave, textura);
  return textura;
}

/** Cria a lista de materiais (1 por grupo/face) já com o mapeamento determinístico aplicado. */
export function criarMateriaisDoDado(
  tipo: TipoDado3d,
  papel: PapelDado3d,
  estilo: EstiloDeDados,
  rotulosDasFaces: readonly number[],
  descartado: boolean,
  elementoRef?: HTMLElement | null,
): THREE.MeshPhongMaterial[] {
  const paleta = lerPaletaDoCss(papel, elementoRef);
  const acabamento = ACABAMENTO_POR_ESTILO[estilo];
  return rotulosDasFaces.map((rotulo, fIdx) => {
    const texto = tipo === 'd4' ? cantosDaFaceD4(rotulosDasFaces, fIdx).join(',') : String(rotulo);
    const map = criarTexturaFace(tipo, texto, paleta, estilo);
    return new THREE.MeshPhongMaterial({
      map,
      shininess: acabamento.shininess,
      specular: acabamento.specular,
      transparent: descartado,
      opacity: 1,
    });
  });
}

export function limparCacheDeMateriais() {
  for (const textura of cacheTexturas.values()) {
    textura.dispose();
  }
  cacheTexturas.clear();
}
