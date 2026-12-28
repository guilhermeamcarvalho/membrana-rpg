// O seletor de cena do Escudo: seguir a cena da mesa (ao vivo) ou escolher qualquer cena do caso
// para olhar e preparar, sem abri-la na mesa. As salas, os pontos e as pistas do mapa seguem a
// cena escolhida; o resto do Escudo é do caso inteiro.
import { Button, Field, Icon, Select } from '../../ui/index.ts';

export interface CenaDoCaso {
  id: string;
  nome: string;
  /** A cena de dentro da qual esta fica (issue 229). */
  parentMapId?: string | null;
}

/** As cenas na ordem do seletor: cada uma seguida das de dentro dela, com a profundidade. */
export function cenasEmArvore(mapas: readonly CenaDoCaso[]): { cena: CenaDoCaso; nivel: number }[] {
  const ids = new Set(mapas.map((m) => m.id));
  const filhas = new Map<string | null, CenaDoCaso[]>();
  for (const m of mapas) {
    // Sem a de cima na lista (apagada), a cena fica na raiz.
    const pai = m.parentMapId && ids.has(m.parentMapId) ? m.parentMapId : null;
    filhas.set(pai, [...(filhas.get(pai) ?? []), m]);
  }
  const saida: { cena: CenaDoCaso; nivel: number }[] = [];
  const vistas = new Set<string>();
  const visitar = (pai: string | null, nivel: number) => {
    for (const cena of filhas.get(pai) ?? []) {
      if (vistas.has(cena.id)) continue;
      vistas.add(cena.id);
      saida.push({ cena, nivel });
      visitar(cena.id, nivel + 1);
    }
  };
  visitar(null, 0);
  // Um ciclo (que o banco não deveria ter) não esconde nenhuma cena.
  for (const cena of mapas) if (!vistas.has(cena.id)) saida.push({ cena, nivel: 0 });
  return saida;
}

export function SeletorDeCena({
  mapas,
  escolhida,
  cenaDaMesa,
  aoEscolher,
}: {
  mapas: readonly CenaDoCaso[];
  /** A cena escolhida; nula: segue a da mesa. */
  escolhida: string | null;
  cenaDaMesa: string | null;
  aoEscolher: (cena: string | null) => void;
}) {
  if (mapas.length === 0) return null;
  return (
    <div className="escudo-cena">
      <Field label="Cena">
        <Select
          value={escolhida ?? ''}
          onChange={(e) => {
            aoEscolher(e.target.value || null);
          }}
        >
          <option value="">Cena da mesa (ao vivo)</option>
          {cenasEmArvore(mapas).map(({ cena, nivel }) => (
            <option key={cena.id} value={cena.id}>
              {'— '.repeat(nivel)}
              {cena.nome}
              {cena.id === cenaDaMesa ? ' · na mesa' : ''}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

/** A faixa de quando a cena escolhida não está na mesa: o que se faz aqui não chega aos jogadores. */
export function FaixaDaCenaFechada({ nome, aoVoltar }: { nome: string; aoVoltar: () => void }) {
  return (
    <div className="banner escudo-cena-fechada" role="status">
      <Icon name="eyeoff" size="sm" />
      <span>Preparando «{nome}», fora da mesa. Os jogadores só veem quando a cena abrir.</span>
      <Button size="sm" variant="ghost" onClick={aoVoltar}>
        Voltar à cena da mesa
      </Button>
    </div>
  );
}
