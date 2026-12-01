// A névoa da Membrana sobre o palco: o mestre diz o quanto ela está densa e todos veem igual.
// É só visual. Não esconde token nem prop e não barra movimento (isso é o breu), e não pega clique.
// Vale na cena inteira (NevoaDaMembrana) ou em áreas do mapa (NevoaNasAreas): o mesmo desenho, o
// véu com as nuvens que derivam; na área, recortado no formato dela e com a borda esfumada.
import type { CSSProperties } from 'react';
import { NIVEL_MAXIMO_DA_NEVOA, type AreaDeNevoa, type FormaDoBreu } from '@membrana/shared';
import type { Camera } from './camera.ts';

/** Como o nível soa em palavras: vai no painel do mestre e para quem usa leitor de tela. */
export function descreverNevoa(nivel: number): string {
  if (nivel <= 0) return 'Sem névoa';
  if (nivel <= 33) return 'Névoa fina';
  if (nivel <= 66) return 'Névoa densa';
  return 'Névoa espessa: a Membrana está por um fio';
}

export function NevoaDaMembrana({ nivel }: { nivel: number }) {
  // Estado de uma versão antiga do servidor (sem o campo) também cai aqui.
  if (!(nivel > 0)) return null;
  return <Nuvens nivel={nivel} testId="nevoa" />;
}

/** O mesmo desenho da névoa da cena (mesa.css), no nível dado. */
function Nuvens({
  nivel,
  estilo,
  testId,
}: {
  nivel: number;
  estilo?: CSSProperties;
  testId?: string;
}) {
  const densidade = Math.min(nivel, NIVEL_MAXIMO_DA_NEVOA) / NIVEL_MAXIMO_DA_NEVOA;
  return (
    <div
      className="mesa-nevoa"
      role="img"
      aria-label={descreverNevoa(nivel)}
      data-testid={testId}
      style={{ ...estilo, '--nevoa': densidade } as CSSProperties}
    >
      <div className="mesa-nevoa-camada" />
      <div className="mesa-nevoa-camada funda" />
    </div>
  );
}

/** A caixa que contém a forma, em pixels do mapa. */
function caixaDa(forma: FormaDoBreu) {
  if (forma.tipo === 'retangulo') {
    return { x: forma.x, y: forma.y, largura: forma.largura, altura: forma.altura };
  }
  const xs = forma.pontos.map((p) => p.x);
  const ys = forma.pontos.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, largura: Math.max(...xs) - x, altura: Math.max(...ys) - y };
}

const porcento = (valor: number) => `${String(Math.round(valor * 10000) / 100)}%`;

/** O recorte do polígono, em porcentagem da caixa dele; o retângulo não precisa de recorte. */
function recorteDa(forma: FormaDoBreu, caixa: ReturnType<typeof caixaDa>): string | undefined {
  if (forma.tipo === 'retangulo') return undefined;
  const pontos = forma.pontos.map(
    (p) =>
      `${porcento(caixa.largura > 0 ? (p.x - caixa.x) / caixa.largura : 0)} ${porcento(caixa.altura > 0 ? (p.y - caixa.y) / caixa.altura : 0)}`,
  );
  return `polygon(${pontos.join(', ')})`;
}

/**
 * A névoa por área, sobre o mapa: cada área fica onde está no mapa (segue a câmera ao arrastar e
 * dar zoom), com o desenho da névoa da cena recortado no formato dela.
 */
export function NevoaNasAreas({ areas, camera }: { areas: AreaDeNevoa[]; camera: Camera }) {
  if (areas.length === 0) return null;
  return (
    <>
      {areas.map(({ id, forma, nivel }) => {
        const caixa = caixaDa(forma);
        const recorte = recorteDa(forma, caixa);
        return (
          <div
            key={id}
            className="mesa-nevoa-area"
            style={{
              left: camera.x + caixa.x * camera.escala,
              top: camera.y + caixa.y * camera.escala,
              width: caixa.largura * camera.escala,
              height: caixa.altura * camera.escala,
            }}
          >
            <Nuvens nivel={nivel} {...(recorte && { estilo: { clipPath: recorte } })} />
          </div>
        );
      })}
    </>
  );
}
