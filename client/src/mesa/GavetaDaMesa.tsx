// A gaveta sobre a mesa (issue 246): a ficha de um personagem, a ficha rápida de uma ameaça ou o
// mini-Escudo, na borda direita do palco. Não é modal: o mapa continua à vista e respondendo, e a
// conexão da mesa segue a mesma. Fecha no X, com Esc ou com a mesma tecla que abriu (C ou E).
import type {
  BlocoDoEscudo,
  CampanhaDetalhe,
  ComandoDaMesa,
  Personagem,
  PersonagemNaMesa,
  PistaNaMesa,
  RespostaDoComando,
} from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import { FichaCompleta } from '../pages/Ficha/Ficha.tsx';
import { Async, Button, Icon, Skeleton, useCarga } from '../ui/index.ts';
import { temFicha } from './ameacas.ts';
import type { Gaveta } from './gaveta.ts';
import { MiniEscudo } from './MiniEscudo.tsx';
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
  /** A versão de cada ficha (para a entrega de itens do mini-Escudo). */
  versaoPersonagens?: Readonly<Record<string, number>>;
  /** As pistas da cena, para a aba Pistas do mini-Escudo. */
  pistas: readonly PistaNaMesa[];
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  /** Do mini-Escudo para a ficha de uma ameaça, na mesma gaveta. */
  aoAbrir: (gaveta: Gaveta) => void;
  aoFechar: () => void;
  aoAbrirItens: () => void;
  /** Mostra a pista no mapa. */
  aoAbrirPista?: (pistaId: string) => void;
}

/** A gaveta aberta com o título e o conteúdo de cada tipo. */
export function ConteudoDaGavetaDaMesa({
  gaveta,
  campanhaId,
  caso,
  ameacas,
  personagens,
  versaoPersonagens = {},
  pistas,
  enviar,
  aoAbrir,
  aoFechar,
  aoAbrirItens,
  aoAbrirPista,
}: ConteudoDaGavetaDaMesaProps) {
  if (gaveta.tipo === 'escudo') {
    return (
      <MiniEscudo
        campanhaId={campanhaId}
        personagens={personagens}
        versoes={versaoPersonagens}
        pistas={pistas}
        enviar={enviar}
        aoFechar={aoFechar}
        aoAbrirAmeaca={(ameacaId) => {
          aoAbrir({ tipo: 'ameaca', ameacaId });
        }}
        aoAbrirItens={aoAbrirItens}
        {...(aoAbrirPista && { aoAbrirPista })}
      />
    );
  }
  if (gaveta.tipo === 'ameaca') {
    const ameaca = ameacas.find((a) => a.id === gaveta.ameacaId);
    return (
      <GavetaDaMesa titulo={ameaca?.titulo ?? 'Ameaça'} aoFechar={aoFechar}>
        <div className="col" style={{ gap: 12 }}>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="back" size="sm" />}
            onClick={() => {
              aoAbrir({ tipo: 'escudo' });
            }}
          >
            Voltar ao Escudo
          </Button>
          {ameaca ? (
            <AmeacaNaGaveta ameaca={ameaca} campanhaId={campanhaId} />
          ) : (
            <p className="small muted">Esta ameaça não está mais no Escudo.</p>
          )}
        </div>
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
