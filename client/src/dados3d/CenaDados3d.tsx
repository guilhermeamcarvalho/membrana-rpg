// Cena Three.js transparente que reproduz a simulação física pré-calculada dos dados 3D.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { estiloDadosGuardado, tocarSom } from '../app/preferencias.ts';
import { cx } from '../ui/cx.ts';
import { criarGeometriaThree } from './geometrias.ts';
import { criarMateriaisDoDado } from './materiais.ts';
import { simularRolagem3d } from './simulacao.ts';
import type { PropsBandejaDados3d, TipoDado3d } from './tipos.ts';
import './dados3d.css';

const TEMPO_POS_PARADA_MS = 950;
const TEMPO_FADE_MS = 350;

export default function CenaDados3d({
  dados,
  chave,
  estilo,
  modo = 'bandeja',
  tocarSons = true,
  rotulo,
  secreta = false,
  aoAssentar,
  aoTerminar,
}: PropsBandejaDados3d) {
  const caixaRef = useRef<HTMLDivElement>(null);
  const aoAssentarRef = useRef(aoAssentar);
  const aoTerminarRef = useRef(aoTerminar);

  useEffect(() => {
    aoAssentarRef.current = aoAssentar;
  }, [aoAssentar]);

  useEffect(() => {
    aoTerminarRef.current = aoTerminar;
  }, [aoTerminar]);

  const estiloAtivo = estilo ?? estiloDadosGuardado();

  useEffect(() => {
    const caixa = caixaRef.current;
    if (!caixa || dados.length === 0) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let observador: ResizeObserver | null = null;
    const geometriasPorTipo = new Map<TipoDado3d, THREE.BufferGeometry>();
    const materiaisParaLimpar: THREE.Material[] = [];
    let geoChao: THREE.PlaneGeometry | null = null;
    let matChao: THREE.ShadowMaterial | null = null;
    const timers: number[] = [];
    let rafId = 0;
    let encerrado = false;

    const limpar = () => {
      if (encerrado) return;
      encerrado = true;
      window.cancelAnimationFrame(rafId);
      for (const t of timers) window.clearTimeout(t);
      observador?.disconnect();
      renderer?.domElement.remove();
      for (const geo of geometriasPorTipo.values()) geo.dispose();
      geoChao?.dispose();
      matChao?.dispose();
      for (const mat of materiaisParaLimpar) mat.dispose();
      try {
        renderer?.forceContextLoss();
      } catch {
        // Contexto já liberado ou perdido.
      }
      renderer?.dispose();
    };

    const falharSemQuebrar = () => {
      limpar();
      const id = window.setTimeout(() => {
        aoAssentarRef.current?.();
        aoTerminarRef.current?.();
      }, 0);
      timers.push(id);
    };

    try {
      const larguraPx = Math.max(caixa.clientWidth, 320);
      const alturaPx = Math.max(caixa.clientHeight, modo === 'bandeja' ? 180 : 320);
      const proporcao = larguraPx / alturaPx;
      const alturaArena = modo === 'bandeja' ? 4.6 : 6.4;
      const larguraArena = Math.max(5.5, alturaArena * proporcao);

      const sim = simularRolagem3d(dados, { larguraArena, alturaArena });

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(larguraPx, alturaPx, false);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.domElement.className = 'dados3d-canvas';

      const aoPerderContexto = (e: Event) => {
        e.preventDefault();
        falharSemQuebrar();
      };
      renderer.domElement.addEventListener('webglcontextlost', aoPerderContexto);
      caixa.append(renderer.domElement);

      const cena = new THREE.Scene();

      // Câmera quase de topo (levemente inclinada) para leitura fácil de todas as faces.
      const fov = 34;
      const distancia = alturaArena / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const camera = new THREE.PerspectiveCamera(fov, proporcao, 0.1, 100);
      camera.position.set(0, distancia * 1.06, alturaArena * 0.24);
      camera.lookAt(0, 0, 0);

      const css = getComputedStyle(caixa);
      const corAmbiente = css.getPropertyValue('--text').trim() || 0xfff4e6;
      const corPrincipal = css.getPropertyValue('--red-pale').trim() || 0xffe4c4;
      const corRecorte = css.getPropertyValue('--blue-hi').trim() || 0x9cb4d8;

      const luzAmbiente = new THREE.AmbientLight(corAmbiente, 1.15);
      cena.add(luzAmbiente);

      const luzPrincipal = new THREE.DirectionalLight(corPrincipal, 1.65);
      luzPrincipal.position.set(4.5, 11, 4.5);
      luzPrincipal.castShadow = true;
      luzPrincipal.shadow.mapSize.set(512, 512);
      luzPrincipal.shadow.camera.near = 2;
      luzPrincipal.shadow.camera.far = 26;
      const margem = Math.max(larguraArena, alturaArena) * 0.65;
      luzPrincipal.shadow.camera.left = -margem;
      luzPrincipal.shadow.camera.right = margem;
      luzPrincipal.shadow.camera.top = margem;
      luzPrincipal.shadow.camera.bottom = -margem;
      luzPrincipal.shadow.bias = -0.001;
      cena.add(luzPrincipal);

      const luzRecorte = new THREE.DirectionalLight(corRecorte, 0.55);
      luzRecorte.position.set(-5, 6, -4);
      cena.add(luzRecorte);

      geoChao = new THREE.PlaneGeometry(larguraArena * 2, alturaArena * 2);
      matChao = new THREE.ShadowMaterial({ opacity: 0.36 });
      const chao = new THREE.Mesh(geoChao, matChao);
      chao.rotation.x = -Math.PI / 2;
      chao.receiveShadow = true;
      cena.add(chao);

      const malhas = sim.dados.map((d) => {
        let geo = geometriasPorTipo.get(d.tipo);
        if (!geo) {
          geo = criarGeometriaThree(d.tipo);
          geometriasPorTipo.set(d.tipo, geo);
        }
        const mats = criarMateriaisDoDado(
          d.tipo,
          d.papel,
          estiloAtivo,
          d.rotulosDasFaces,
          d.descartado,
          caixa,
        );
        for (const m of mats) materiaisParaLimpar.push(m);
        const malha = new THREE.Mesh(geo, mats);
        malha.castShadow = true;
        malha.receiveShadow = true;
        cena.add(malha);
        return { sim: d, malha, mats };
      });

      let finalizou = false;

      observador =
        typeof ResizeObserver === 'function'
          ? new ResizeObserver(() => {
              if (encerrado) return;
              const w = Math.max(caixa.clientWidth, 1);
              const h = Math.max(caixa.clientHeight, 1);
              camera.aspect = w / h;
              camera.updateProjectionMatrix();
              renderer?.setSize(w, h, false);
              if (finalizou) renderer?.render(cena, camera);
            })
          : null;
      observador?.observe(caixa);

      if (tocarSons) {
        for (const instante of sim.instantesImpactoMs) {
          timers.push(
            window.setTimeout(() => {
              tocarSom('dado');
            }, instante),
          );
        }
      }

      const qA = new THREE.Quaternion();
      const qB = new THREE.Quaternion();
      let inicioMs: number | null = null;

      const aplicarQuadro = (decorridoMs: number) => {
        const passoReal = (decorridoMs / 1000) * 60;
        const idxA = Math.min(Math.floor(passoReal), (malhas[0]?.sim.quadros.length ?? 1) - 1);
        const idxB = Math.min(idxA + 1, (malhas[0]?.sim.quadros.length ?? 1) - 1);
        const t = passoReal - idxA;

        for (const { sim: d, malha } of malhas) {
          const a = d.quadros[idxA];
          const b = d.quadros[idxB] ?? a;
          if (!a || !b) continue;
          malha.position.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
          qA.set(a.qx, a.qy, a.qz, a.qw);
          qB.set(b.qx, b.qy, b.qz, b.qw);
          malha.quaternion.slerpQuaternions(qA, qB, t);
        }
      };

      const canvasEl = renderer.domElement;
      const rendererAtivo = renderer;

      const quadro = (agora: number) => {
        if (encerrado) return;
        try {
          inicioMs ??= agora;
          const decorrido = agora - inicioMs;
          aplicarQuadro(Math.min(decorrido, sim.duracaoMs));
          rendererAtivo.render(cena, camera);

          if (decorrido < sim.duracaoMs) {
            rafId = window.requestAnimationFrame(quadro);
            return;
          }

          if (!finalizou) {
            finalizou = true;
            for (const item of malhas) {
              if (!item.sim.descartado) continue;
              for (const mat of item.mats) mat.opacity = 0.48;
            }
            rendererAtivo.render(cena, camera);
            aoAssentarRef.current?.();
            if (modo === 'sobreposicao') {
              timers.push(
                window.setTimeout(() => {
                  canvasEl.classList.add('saindo');
                  timers.push(
                    window.setTimeout(() => {
                      aoTerminarRef.current?.();
                    }, TEMPO_FADE_MS),
                  );
                }, TEMPO_POS_PARADA_MS),
              );
            } else {
              aoTerminarRef.current?.();
            }
          }
        } catch {
          falharSemQuebrar();
        }
      };

      rafId = window.requestAnimationFrame(quadro);

      return () => {
        rendererAtivo.domElement.removeEventListener('webglcontextlost', aoPerderContexto);
        limpar();
      };
    } catch {
      falharSemQuebrar();
      return limpar;
    }
    // `dados` muda junto de `chave`; `chave` identifica uma rolagem única.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, estiloAtivo, modo, tocarSons]);

  return (
    <div
      ref={caixaRef}
      className={cx('dados3d-caixa', modo)}
      data-estilo-dados={estiloAtivo}
      aria-hidden="true"
    >
      {rotulo && <div className={cx('dados3d-rotulo', secreta && 'secreta')}>{rotulo}</div>}
    </div>
  );
}
