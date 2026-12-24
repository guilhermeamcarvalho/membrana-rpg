// O quadro de perícias de um ponto de interesse (Cap. 7): cada perícia que o ponto oferece, se o
// teste dela está oculto dos jogadores, e as informações que ela dá, cada uma com a sua DT. Serve o
// ponto da mesa (EditorPoi.tsx, com "revelar na mão") e o NPC investigável do Escudo, que guarda o
// quadro modelo que cada token dele recebe ao entrar no mapa (sem descobertas).
import { useState } from 'react';
import { PERICIAS_OP2, type InformacaoDoPoi, type PericiaDoPoi } from '@membrana/shared';
import { Button, Checkbox, Field, Icon, Input, Select, Tag, useConfirmacao } from '../ui/index.ts';
import '../pages/Escudo/escudo.css';
import { useSegredosDasInformacoes, type OrigemDaInformacao } from './segredosDaInformacao.ts';

const rotuloPericia = (id: string) => PERICIAS_OP2.find((p) => p.id === id)?.nome ?? id;

export function QuadroDePericias({
  pericias,
  informacoes,
  comDescoberta = false,
  origem,
  aoMudar,
}: {
  pericias: readonly PericiaDoPoi[];
  informacoes: readonly InformacaoDoPoi[];
  /** No ponto da mesa, cada informação se revela ou oculta na mão; no modelo do Escudo, não. */
  comDescoberta?: boolean;
  /** De onde vêm as informações: no Escudo, a informação ligada a um segredo mostra o segredo. */
  origem?: OrigemDaInformacao | undefined;
  aoMudar: (campos: {
    pericias?: PericiaDoPoi[];
    informacoes?: InformacaoDoPoi[];
  }) => void | Promise<void>;
}) {
  const [periciaDaInfo, setPericiaDaInfo] = useState<string>(pericias[0]?.periciaId ?? 'percepcao');
  const [novoNivel, setNovoNivel] = useState('6');
  const [novoTextoInfo, setNovoTextoInfo] = useState('');
  const { confirmar, janela } = useConfirmacao();
  const segredosDe = useSegredosDasInformacoes();

  /** Oferece a perícia sem informação nenhuma: a pista falsa, que só gasta o tempo do grupo. */
  function adicionarPericiaSemInfo() {
    if (pericias.some((p) => p.periciaId === periciaDaInfo)) return;
    void aoMudar({ pericias: [...pericias, { periciaId: periciaDaInfo }] });
  }

  /** Esconde o teste da perícia dos jogadores (ou revela): eles não veem o teste nem o que ele dá. */
  function alternarPericiaOculta(periciaId: string) {
    void aoMudar({
      pericias: pericias.map((p) =>
        p.periciaId !== periciaId ? p : p.oculta ? { periciaId } : { periciaId, oculta: true },
      ),
    });
  }

  function adicionarInfo() {
    const texto = novoTextoInfo.trim();
    const nivel = Number.parseInt(novoNivel, 10);
    if (!texto || !Number.isFinite(nivel) || nivel < 1 || nivel > 30) return;
    const proximas: InformacaoDoPoi[] = [
      ...informacoes,
      {
        id: `inf_${String(Date.now())}`,
        periciaId: periciaDaInfo,
        nivel,
        texto,
        descoberta: false,
      },
    ];
    setNovoTextoInfo('');
    void aoMudar({ informacoes: proximas });
  }

  // As informações de cada perícia, da menor DT para a maior.
  const infosPorPericia = pericias.map((p) => ({
    periciaId: p.periciaId,
    oculta: p.oculta === true,
    infos: informacoes.filter((i) => i.periciaId === p.periciaId).sort((a, b) => a.nivel - b.nivel),
  }));

  function alternarDescoberta(infoId: string) {
    void aoMudar({
      informacoes: informacoes.map((info) =>
        info.id === infoId ? { ...info, descoberta: !info.descoberta } : info,
      ),
    });
  }

  return (
    <>
      {janela}
      <div className="escudo-poi-bloco" aria-label="Perícias e informações">
        <span className="lab">Perícias e informações ({informacoes.length})</span>
        <span className="small muted">
          O que cada perícia revela neste ponto. Investigar rola o teste de graça; Examinar (perícia
          d6+) custa 1 PD e dá sem rolar as informações com DT até a face do dado do jogador.
          {comDescoberta && ' Marque a caixa para revelar ou ocultar na mão.'} Uma perícia sem
          informação é pista falsa: o jogador pode tentar, mas não acha nada.
        </span>
        {infosPorPericia.length > 0 && (
          <div className="escudo-poi-lista">
            {infosPorPericia.map(({ periciaId, oculta, infos }) => (
              <div
                key={periciaId}
                className="escudo-poi-grupo"
                aria-label={`Perícia ${rotuloPericia(periciaId)}`}
              >
                <div className="row between" style={{ gap: 8 }}>
                  <span className="small">
                    <b>{rotuloPericia(periciaId)}</b>{' '}
                    <span className="muted">
                      ·{' '}
                      {infos.length === 0
                        ? 'sem informação (pista falsa)'
                        : `${String(infos.length)} ${infos.length === 1 ? 'informação' : 'informações'}`}
                    </span>
                  </span>
                  <Checkbox
                    label={<span className="small">Teste oculto</span>}
                    aria-label={`Ocultar dos jogadores o teste de ${rotuloPericia(periciaId)}`}
                    checked={oculta}
                    onChange={() => {
                      alternarPericiaOculta(periciaId);
                    }}
                  />
                  {/* Com informação, a perícia fica: tire as informações dela antes. */}
                  {infos.length === 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Icon name="close" size="sm" />}
                      aria-label={`Remover perícia ${rotuloPericia(periciaId)}`}
                      onClick={() => {
                        confirmar({
                          titulo: `Remover a perícia ${rotuloPericia(periciaId)}?`,
                          mensagem: 'A perícia sai deste ponto de interesse.',
                          rotulo: 'Remover',
                          aoConfirmar: () =>
                            aoMudar({
                              pericias: pericias.filter((p) => p.periciaId !== periciaId),
                            }),
                        });
                      }}
                    />
                  )}
                </div>
                {infos.map((info) => (
                  <div key={info.id} className="escudo-poi-info row between">
                    <div className="row grow" style={{ gap: 8, minWidth: 0 }}>
                      <Tag {...(info.descoberta && { tone: 'green' as const })}>
                        DT {info.nivel}
                      </Tag>
                      {comDescoberta ? (
                        <Checkbox
                          label={
                            <span>
                              {info.texto}{' '}
                              <span className="small muted">
                                ({info.descoberta ? 'revelada' : 'oculta'})
                              </span>
                            </span>
                          }
                          checked={Boolean(info.descoberta)}
                          onChange={() => {
                            alternarDescoberta(info.id);
                          }}
                        />
                      ) : (
                        <span>{info.texto}</span>
                      )}
                      {origem &&
                        segredosDe(origem, info.id).map((titulo) => (
                          <Tag key={titulo} tone="gold">
                            → {titulo}
                          </Tag>
                        ))}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Icon name="close" size="sm" />}
                      aria-label="Remover informação"
                      onClick={() => {
                        confirmar({
                          titulo: 'Remover a informação?',
                          mensagem: `“${info.texto}” sai deste ponto de interesse.`,
                          rotulo: 'Remover',
                          aoConfirmar: () =>
                            aoMudar({
                              informacoes: informacoes.filter((i) => i.id !== info.id),
                            }),
                        });
                      }}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        {/* Um grupo, e não um <form>: o quadro também mora dentro do formulário do NPC, e o envio
            de um form aninhado subiria até ele. Enter num campo adiciona a informação. */}
        <div
          className="escudo-poi-form"
          role="group"
          aria-label="Nova informação"
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return;
            e.preventDefault();
            adicionarInfo();
          }}
        >
          <Field label="Perícia" className="escudo-poi-texto">
            <Select
              aria-label="Perícia da informação"
              value={periciaDaInfo}
              onChange={(e) => {
                setPericiaDaInfo(e.target.value);
              }}
            >
              {PERICIAS_OP2.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="DT" className="escudo-poi-dt">
            <Input
              type="number"
              min={1}
              max={30}
              value={novoNivel}
              onChange={(e) => {
                setNovoNivel(e.target.value);
              }}
            />
          </Field>
          <Field label="O que descobrem" className="escudo-poi-texto">
            <Input
              placeholder="Ex.: O gravador tem fita de 1998…"
              value={novoTextoInfo}
              onChange={(e) => {
                setNovoTextoInfo(e.target.value);
              }}
            />
          </Field>
          <div className="row" style={{ gap: 6 }}>
            <Button size="sm" onClick={adicionarInfo}>
              + Info
            </Button>
            <Button
              size="sm"
              variant="ghost"
              title="Oferece a perícia sem informação: o jogador tenta e não acha nada"
              disabled={pericias.some((p) => p.periciaId === periciaDaInfo)}
              onClick={adicionarPericiaSemInfo}
            >
              + Sem informação
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
