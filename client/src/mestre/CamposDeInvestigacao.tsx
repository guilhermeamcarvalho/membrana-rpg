// NPC investigável, preparado no Escudo (e na aba NPCs da mesa): a caixa que liga a investigação, a
// descrição lida para a cena e o quadro de perícias modelo. Cada token do NPC que entra no mapa
// ganha um ponto de interesse com uma cópia deste quadro, que o mestre ainda ajusta na cena.
import { periciasDoPoi, type InvestigacaoDoNpc } from '@membrana/shared';
import { Checkbox, Field, Textarea } from '../ui/index.ts';
import { QuadroDePericias } from './QuadroDePericias.tsx';
import type { OrigemDaInformacao } from './segredosDaInformacao.ts';

const VAZIA: InvestigacaoDoNpc = { descricao: '', pericias: [], informacoes: [] };

export function CamposDeInvestigacao({
  investigacao,
  origem,
  aoMudar,
}: {
  /** Nulo: o NPC não é investigável. */
  investigacao: InvestigacaoDoNpc | null;
  /** O NPC já salvo: no Escudo, a informação ligada a um segredo mostra o segredo. */
  origem?: OrigemDaInformacao | undefined;
  aoMudar: (investigacao: InvestigacaoDoNpc | null) => void;
}) {
  return (
    <div className="col" style={{ gap: 10 }}>
      <Checkbox
        label="Investigável (ponto de interesse)"
        checked={investigacao !== null}
        onChange={(e) => {
          aoMudar(e.target.checked ? VAZIA : null);
        }}
      />
      {investigacao && (
        <>
          <span className="small muted">
            Cada token deste NPC entra no mapa com um &quot;?&quot; para os jogadores investigarem a
            pessoa, com uma cópia do que você preparar aqui. Na cena, o que ele sabe ainda pode
            mudar em &quot;Editar investigação&quot;, no clique direito do token.
          </span>
          <Field label="Descrição para cena">
            <Textarea
              rows={2}
              maxLength={5000}
              placeholder="O que os jogadores percebem ao abordar o NPC."
              value={investigacao.descricao}
              onChange={(e) => {
                aoMudar({ ...investigacao, descricao: e.target.value });
              }}
            />
          </Field>
          <QuadroDePericias
            pericias={investigacao.pericias}
            informacoes={investigacao.informacoes}
            origem={origem}
            aoMudar={({ pericias, informacoes }) => {
              const infos = informacoes ?? investigacao.informacoes;
              // Toda perícia de informação entra na lista, como no ponto da mesa (issue 193).
              aoMudar({
                ...investigacao,
                informacoes: infos,
                pericias: periciasDoPoi(pericias ?? investigacao.pericias, infos),
              });
            }}
          />
        </>
      )}
    </div>
  );
}

/** O quadro que o token leva ao entrar no mapa: as notas do NPC viram o contexto do mestre. */
export function investigacaoParaOToken(npc: {
  texto: string;
  investigacao?: InvestigacaoDoNpc | null | undefined;
}) {
  return npc.investigacao
    ? { investigacao: { ...npc.investigacao, contextoMestre: npc.texto.slice(0, 5000) } }
    : {};
}
