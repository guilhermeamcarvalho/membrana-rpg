// Simulação determinística pura em cannon-es (sem DOM/WebGL).
// Roda toda a trajetória física do arremesso em memória (~5-10 ms), descobre em qual face cada
// dado assentou e mapeia os rótulos das faces para bater exatamente com os valores sorteados.
import * as CANNON from 'cannon-es';
import { rngComSemente, type Rng } from '@membrana/shared';
import { criarFormaCannon, indiceFaceResultado, montarRotulosDasFaces } from './geometrias.ts';
import type { DadoSimulado3d, PedidoDado3d, QuadroCorpo3d, Simulacao3d } from './tipos.ts';

const PASSO_SEGUNDOS = 1 / 60;
const MAX_PASSOS = 210; // até 3,5 s simulados
const MIN_PASSOS = 30;
const PASSOS_ESTAVEIS = 8;
const VELOCIDADE_LINEAR_LIMITE = 0.08;
const VELOCIDADE_ANGULAR_LIMITE = 0.12;

export interface OpcoesSimulacao3d {
  larguraArena?: number;
  alturaArena?: number;
  semente?: number;
}

function faixa(rng: Rng, min: number, max: number): number {
  return min + rng() * (max - min);
}

function criarParede(
  mundo: CANNON.World,
  material: CANNON.Material,
  pos: [number, number, number],
  euler: [number, number, number],
) {
  const corpo = new CANNON.Body({ mass: 0, material });
  corpo.addShape(new CANNON.Plane());
  corpo.position.set(pos[0], pos[1], pos[2]);
  corpo.quaternion.setFromEuler(euler[0], euler[1], euler[2]);
  mundo.addBody(corpo);
}

export function simularRolagem3d(
  pedidos: readonly PedidoDado3d[],
  opcoes: OpcoesSimulacao3d = {},
): Simulacao3d {
  const larguraArena = opcoes.larguraArena ?? 9;
  const alturaArena = opcoes.alturaArena ?? 6;
  const rng: Rng =
    opcoes.semente !== undefined ? rngComSemente(opcoes.semente) : () => Math.random();

  const mundo = new CANNON.World();
  mundo.gravity.set(0, -28, 0);
  mundo.broadphase = new CANNON.SAPBroadphase(mundo);
  mundo.allowSleep = false;

  const matChao = new CANNON.Material('chao');
  const matDado = new CANNON.Material('dado');
  mundo.addContactMaterial(
    new CANNON.ContactMaterial(matChao, matDado, { friction: 0.45, restitution: 0.28 }),
  );
  mundo.addContactMaterial(
    new CANNON.ContactMaterial(matDado, matDado, { friction: 0.3, restitution: 0.4 }),
  );

  // Chão y = 0 e 4 paredes invisíveis mantendo todos os dados dentro da arena.
  const chao = new CANNON.Body({ mass: 0, material: matChao });
  chao.addShape(new CANNON.Plane());
  chao.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  mundo.addBody(chao);

  const meiaLarg = larguraArena / 2;
  const meiaAlt = alturaArena / 2;
  criarParede(mundo, matChao, [-meiaLarg, 0, 0], [0, Math.PI / 2, 0]);
  criarParede(mundo, matChao, [meiaLarg, 0, 0], [0, -Math.PI / 2, 0]);
  criarParede(mundo, matChao, [0, 0, -meiaAlt], [0, 0, 0]);
  criarParede(mundo, matChao, [0, 0, meiaAlt], [0, Math.PI, 0]);

  const daEsquerda = rng() < 0.5;
  const origemX = daEsquerda ? -meiaLarg * 0.62 : meiaLarg * 0.62;
  const direcaoX = daEsquerda ? 1 : -1;

  const entradas = pedidos.map((pedido, idx) => {
    const corpo = new CANNON.Body({
      mass: 1,
      material: matDado,
      linearDamping: 0.24,
      angularDamping: 0.28,
    });
    corpo.addShape(criarFormaCannon(pedido.tipo));

    const fila = Math.floor(idx / 4);
    const col = idx % 4;
    const zBase = (col - 1.5) * Math.min(1.15, alturaArena / 5);
    corpo.position.set(
      origemX - direcaoX * fila * 0.85 + faixa(rng, -0.25, 0.25),
      2.1 + fila * 0.7 + faixa(rng, 0, 0.45),
      Math.max(-meiaAlt * 0.7, Math.min(meiaAlt * 0.7, zBase + faixa(rng, -0.2, 0.2))),
    );
    corpo.quaternion.setFromEuler(
      faixa(rng, 0, Math.PI * 2),
      faixa(rng, 0, Math.PI * 2),
      faixa(rng, 0, Math.PI * 2),
    );
    corpo.velocity.set(
      direcaoX * faixa(rng, 4.8, 7.5),
      faixa(rng, -1.5, 0.5),
      faixa(rng, -2.0, 2.0),
    );
    corpo.angularVelocity.set(faixa(rng, -12, 12), faixa(rng, -12, 12), faixa(rng, -12, 12));
    mundo.addBody(corpo);
    return { pedido, corpo, quadros: [] as QuadroCorpo3d[], estavaNoChao: false };
  });

  const capturarQuadro = (corpo: CANNON.Body): QuadroCorpo3d => ({
    x: corpo.position.x,
    y: corpo.position.y,
    z: corpo.position.z,
    qx: corpo.quaternion.x,
    qy: corpo.quaternion.y,
    qz: corpo.quaternion.z,
    qw: corpo.quaternion.w,
  });

  for (const item of entradas) {
    item.quadros.push(capturarQuadro(item.corpo));
  }

  const instantesImpactoMs: number[] = [];
  let passosEstaveis = 0;

  for (let passo = 1; passo <= MAX_PASSOS; passo++) {
    mundo.step(PASSO_SEGUNDOS);

    let todosEstaveis = true;
    for (const item of entradas) {
      item.quadros.push(capturarQuadro(item.corpo));

      const tocandoChao = item.corpo.position.y < 0.85 && Math.abs(item.corpo.velocity.y) < 1.5;
      if (!item.estavaNoChao && item.corpo.position.y < 0.85) {
        item.estavaNoChao = true;
        if (instantesImpactoMs.length < 3) {
          instantesImpactoMs.push(Math.round(passo * PASSO_SEGUNDOS * 1000));
        }
      } else if (
        tocandoChao &&
        item.corpo.velocity.length() > 1.8 &&
        instantesImpactoMs.length < 3
      ) {
        const ultimo = instantesImpactoMs.at(-1) ?? -999;
        const agora = Math.round(passo * PASSO_SEGUNDOS * 1000);
        if (agora - ultimo > 140) instantesImpactoMs.push(agora);
      }

      if (
        item.corpo.velocity.length() > VELOCIDADE_LINEAR_LIMITE ||
        item.corpo.angularVelocity.length() > VELOCIDADE_ANGULAR_LIMITE
      ) {
        todosEstaveis = false;
      }
    }

    if (passo >= MIN_PASSOS) {
      passosEstaveis = todosEstaveis ? passosEstaveis + 1 : 0;
      if (passosEstaveis >= PASSOS_ESTAVEIS) break;
    }
  }

  const dados: DadoSimulado3d[] = entradas.map(({ pedido, corpo, quadros }) => {
    const q = {
      x: corpo.quaternion.x,
      y: corpo.quaternion.y,
      z: corpo.quaternion.z,
      w: corpo.quaternion.w,
    };
    const indiceFaceCaida = indiceFaceResultado(pedido.tipo, q);
    const rotulosDasFaces = montarRotulosDasFaces(pedido.tipo, indiceFaceCaida, pedido.valor);
    return {
      tipo: pedido.tipo,
      papel: pedido.papel,
      valorAlvo: pedido.valor,
      descartado: Boolean(pedido.descartado),
      rotulosDasFaces,
      indiceFaceCaida,
      quadros,
    };
  });

  const totalQuadros = entradas[0]?.quadros.length ?? 1;
  return {
    dados,
    duracaoMs: Math.round((totalQuadros - 1) * PASSO_SEGUNDOS * 1000),
    instantesImpactoMs,
    larguraArena,
    alturaArena,
  };
}
