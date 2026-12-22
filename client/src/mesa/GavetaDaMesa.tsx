// A gaveta sobre a mesa (issue 246): a ficha de um personagem ou a ficha rápida de uma ameaça, na
// borda direita do palco. Não é modal: o mapa continua à vista e respondendo, e a conexão da mesa
// segue a mesma. Fecha no X ou com Esc.
import type {
  BlocoDoEscudo,
  CampanhaDetalhe,
  Personagem,
  PersonagemNaMesa,
} from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import { FichaCompleta } from '../pages/Ficha/Ficha.tsx';
import { Async, Skeleton, useCarga } from '../ui/index.ts';
import { temFicha } from './ameacas.ts';
import type { Gaveta } from './gaveta.ts';
import { GavetaDaMesa } from './MolduraDaGaveta.tsx';
import { AmeacaSemFicha, CartaoDeAmeaca } from './painel/FichasDoMestre.tsx';

/** A ficha completa do personagem, a mesma da página da Ficha, dentro da gaveta. */
export function FichaNaGaveta({
  personagemId,
  caso,
}: {
  personagemId: string;
  caso: CampanhaDetalhe | null;
}) {
  const url = `/api/personagens/${encodeURIComponent(personagemId)}`;
  const uso = useCarga(url, (signal) =>
    pedir<{ personagem: Personagem }>(url, { signal }).then((r) => r.personagem),
  );
  return (
    <Async
      uso={uso}
      falha="A ficha não carregou."
      esqueleto={
        <div className="col">
          <Skeleton />
          <Skeleton width="75%" />
        </div>
      }
    >
      {(personagem) => (
        <FichaCompleta key={personagem.id} inicial={personagem} caso={caso} noModal />
      )}
    </Async>
  );
}

/** A ficha rápida da ameaça do Escudo: atributos, PV, perícias, ataques, notas e a rolagem. */
export function AmeacaNaGaveta({
  ameaca,
  campanhaId,
}: {
  ameaca: BlocoDoEscudo;
  campanhaId: string;
}) {
  return temFicha(ameaca) ? (
    <CartaoDeAmeaca ameaca={ameaca} />
  ) : (
    <AmeacaSemFicha ameaca={ameaca} campanhaId={campanhaId} />
  );
}

export interface ConteudoDaGavetaDaMesaProps {
  gaveta: Gaveta;
  campanhaId: string;
  caso: CampanhaDetalhe | null;
  ameacas: readonly BlocoDoEscudo[];
  personagens: readonly PersonagemNaMesa[];
  aoFechar: () => void;
}

/** A gaveta aberta com o título e o conteúdo de cada tipo. */
export function ConteudoDaGavetaDaMesa({
  gaveta,
  campanhaId,
  caso,
  ameacas,
  personagens,
  aoFechar,
}: ConteudoDaGavetaDaMesaProps) {
  if (gaveta.tipo === 'ameaca') {
    const ameaca = ameacas.find((a) => a.id === gaveta.ameacaId);
    return (
      <GavetaDaMesa titulo={ameaca?.titulo ?? 'Ameaça'} aoFechar={aoFechar}>
        {ameaca ? (
          <AmeacaNaGaveta ameaca={ameaca} campanhaId={campanhaId} />
        ) : (
          <p className="small muted">Esta ameaça não está mais no Escudo.</p>
        )}
      </GavetaDaMesa>
    );
  }
  const nome = personagens.find((p) => p.id === gaveta.personagemId)?.nome;
  return (
    <GavetaDaMesa titulo={nome ? `Ficha · ${nome}` : 'Ficha'} aoFechar={aoFechar}>
      <FichaNaGaveta key={gaveta.personagemId} personagemId={gaveta.personagemId} caso={caso} />
    </GavetaDaMesa>
  );
}
