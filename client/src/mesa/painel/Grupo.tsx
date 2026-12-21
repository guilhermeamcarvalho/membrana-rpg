// Painel Grupo do mestre na barra esquerda da mesa (#96): PV e PD reais de cada ficha do grupo,
// sussurro rápido para qualquer jogador, pedir teste a todos (perícia e DT), dano emocional em
// todos (-d4/-d6 PD) e descanso (+2 PD).
import { useEffect, useState } from 'react';
import {
  nomeDaPericia,
  PERICIAS_OP2,
  type ComandoDaMesa,
  type Membro,
  type PericiaOp2,
  type Personagem,
  type PersonagemNaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import { pedir } from '../../auth/api.ts';
import { primeiroNome } from '../../personagens/formatos.ts';
import { Button, Icon, Input, Meter, Select, useToast } from '../../ui/index.ts';
import { SeletorDeDt } from '../SeletorDeDt.tsx';
import { BotaoReunir, CenaDoJogador, ChaveDoGrupoDividido } from '../GrupoDividido.tsx';

import type { DivisaoDoGrupo } from '../divisaoDoGrupo.ts';

export interface PainelGrupoProps {
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  online: readonly string[];
  versaoPersonagens: Readonly<Record<string, number>>;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  /** Sem ele, o painel não mostra o grupo dividido. */
  divisao?: DivisaoDoGrupo;
}

interface RecursosReais {
  pv: number;
  pvMax: number;
  pd: number;
  pdMax: number;
}

export function Grupo({
  membros,
  personagens,
  online,
  versaoPersonagens,
  enviar,
  divisao,
}: PainelGrupoProps) {
  const avisos = useToast();
  const [recursos, setRecursos] = useState<Record<string, RecursosReais>>({});
  const [periciaId, setPericiaId] = useState<PericiaOp2>('percepcao');
  // Começa sem DT: o mestre escolhe a de cada pedido.
  const [dt, setDt] = useState<number | null>(null);
  const [enviandoAcao, setEnviandoAcao] = useState(false);
  const [sussurroPara, setSussurroPara] = useState<string | null>(null);
  const [textoSussurro, setTextoSussurro] = useState('');

  const ids = personagens.map((p) => p.id);
  const assinaturaVersoes = ids
    .map((id) => `${id}:${String(versaoPersonagens[id] ?? 0)}`)
    .join(',');

  useEffect(() => {
    if (ids.length === 0) return;
    let ativo = true;
    const controller = new AbortController();
    void Promise.allSettled(
      ids.map((id) =>
        pedir<{ personagem: Personagem }>(`/api/personagens/${encodeURIComponent(id)}`, {
          signal: controller.signal,
        }).then((r) => r.personagem),
      ),
    ).then((respostas) => {
      if (!ativo) return;
      const mapa: Record<string, RecursosReais> = {};
      for (const res of respostas) {
        if (res.status !== 'fulfilled') continue;
        const p = res.value;
        mapa[p.id] = {
          pv: p.ficha.pv,
          pvMax: p.ficha.pvMax,
          pd: p.ficha.pd,
          pdMax: p.ficha.pdMax,
        };
      }
      setRecursos((atual) => ({ ...atual, ...mapa }));
    });
    return () => {
      ativo = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assinaturaVersoes]);

  async function pedirTesteATodos() {
    if (dt === null) return;
    setEnviandoAcao(true);
    const r = await enviar({ type: 'group.requestTest', periciaId, dt });
    setEnviandoAcao(false);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para pedir o teste', text: r.motivo });
      return;
    }
    avisos.show({
      type: 'ok',
      title: `Teste de ${nomeDaPericia(periciaId)} pedido`,
      text: `DT ${String(dt)} enviada para os jogadores conectados.`,
    });
  }

  async function ajustarPdDoGrupo(modo: 'd4' | 'd6' | 'descanso') {
    setEnviandoAcao(true);
    const r = await enviar({ type: 'group.adjustPd', modo });
    setEnviandoAcao(false);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para aplicar ao grupo', text: r.motivo });
    }
  }

  async function enviarSussurro(destinatarioId: string) {
    const texto = textoSussurro.trim();
    if (!texto) return;
    setEnviandoAcao(true);
    const r = await enviar({ type: 'chat.send', texto, para: destinatarioId });
    setEnviandoAcao(false);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para sussurrar', text: r.motivo });
      return;
    }
    setTextoSussurro('');
    setSussurroPara(null);
  }

  const nomeDoJogador = (donoId: string) => membros.find((m) => m.id === donoId)?.nome ?? 'Jogador';

  return (
    <div className="col mesa-grupo-mestre">
      {divisao && <ChaveDoGrupoDividido ligado={divisao.ligado} enviar={enviar} />}
      {divisao?.ligado && divisao.alguemFora && <BotaoReunir enviar={enviar} />}
      {/* Lista do grupo com PV/PD reais (número e barra) e sussurro */}
      <section className="col mesa-bloco" aria-label="Fichas do grupo" style={{ gap: 6 }}>
        <span className="lab">Grupo (PV · PD reais)</span>
        {personagens.length === 0 ? (
          <p className="small muted">Nenhum personagem em uso no caso ainda.</p>
        ) : (
          <div className="col" style={{ gap: 6 }}>
            {personagens.map((p) => {
              const rec = recursos[p.id];
              const estaOnline = online.includes(p.donoId);
              const sussurrando = sussurroPara === p.donoId;
              // Sussurro é para gente na mesa: só se o dono da ficha é jogador do caso (não um NPC
              // do mestre).
              const temJogador = membros.some((m) => m.id === p.donoId && m.papel === 'jogador');
              return (
                <div key={p.id} className="col grupo-card">
                  <div className="row between" style={{ gap: 6, alignItems: 'center' }}>
                    <div className="row" style={{ gap: 6, minWidth: 0, alignItems: 'center' }}>
                      <span
                        className={`dot ${estaOnline ? 'g' : ''}`}
                        role="img"
                        aria-label={estaOnline ? 'Jogador na mesa agora' : 'Jogador fora da mesa'}
                        title={
                          estaOnline
                            ? 'Verde: o jogador está na mesa agora'
                            : 'Vermelho: o jogador não está na mesa'
                        }
                      />
                      <b className="small" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {primeiroNome(p.nome)}
                      </b>
                    </div>
                    {temJogador && (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Icon name="chat" size="sm" />}
                        aria-label={`Sussurrar para ${p.nome}`}
                        title={`Sussurro: mensagem secreta só para ${nomeDoJogador(p.donoId)}`}
                        onClick={() => {
                          setSussurroPara(sussurrando ? null : p.donoId);
                          setTextoSussurro('');
                        }}
                      />
                    )}
                  </div>
                  <div className="row between small tabular">
                    <span className="red">
                      PV {rec ? `${String(rec.pv)}/${String(rec.pvMax)}` : '—'}
                    </span>
                    <span className="blue">
                      PD {rec ? `${String(rec.pd)}/${String(rec.pdMax)}` : '—'}
                    </span>
                  </div>
                  {rec && (
                    <div className="col grupo-barras">
                      <Meter value={rec.pv} max={rec.pvMax} label={`PV de ${p.nome}`} />
                      <Meter value={rec.pd} max={rec.pdMax} label={`PD de ${p.nome}`} kind="pd" />
                    </div>
                  )}
                  {temJogador && divisao?.ligado && (
                    <CenaDoJogador
                      nome={primeiroNome(p.nome)}
                      usuarioId={p.donoId}
                      cenaId={divisao.cenaDe(p.donoId)}
                      nomeDaCena={divisao.nomeDaCena}
                      minhaCena={divisao.minhaCena}
                      enviar={enviar}
                    />
                  )}
                  {temJogador && sussurrando && (
                    <form
                      className="row"
                      style={{ gap: 4, marginTop: 4 }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        void enviarSussurro(p.donoId);
                      }}
                    >
                      <Input
                        aria-label={`Mensagem secreta para ${p.nome}`}
                        placeholder={`Sussurro para ${primeiroNome(p.nome)}…`}
                        value={textoSussurro}
                        onChange={(e) => {
                          setTextoSussurro(e.target.value);
                        }}
                      />
                      <Button
                        size="sm"
                        variant="primary"
                        type="submit"
                        disabled={!textoSussurro.trim() || enviandoAcao}
                      >
                        Enviar
                      </Button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Ações rápidas em grupo */}
      <section className="col mesa-bloco" aria-label="Ações de grupo do mestre" style={{ gap: 6 }}>
        <span className="lab">Pedir teste a todos</span>
        <div className="col" style={{ gap: 6 }}>
          <Select
            aria-label="Perícia do teste em grupo"
            value={periciaId}
            onChange={(e) => {
              setPericiaId(e.target.value as PericiaOp2);
            }}
          >
            {PERICIAS_OP2.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </Select>
          <div className="row" style={{ gap: 6 }}>
            <SeletorDeDt valor={dt} aoMudar={setDt} rotulo="DT do teste em grupo" />
            <Button
              size="sm"
              variant="primary"
              disabled={enviandoAcao || dt === null}
              title={dt === null ? 'Escolha a DT antes de pedir o teste' : undefined}
              onClick={() => void pedirTesteATodos()}
            >
              Pedir a todos
            </Button>
          </div>
        </div>
      </section>

      <section className="col mesa-bloco" aria-label="Dano mental e descanso" style={{ gap: 6 }}>
        <span className="lab">Dano mental e descanso</span>
        <div className="grupo-acoes-pd">
          <Button
            size="sm"
            variant="secondary"
            disabled={enviandoAcao || personagens.length === 0}
            onClick={() => void ajustarPdDoGrupo('d4')}
          >
            −d4 PD
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={enviandoAcao || personagens.length === 0}
            onClick={() => void ajustarPdDoGrupo('d6')}
          >
            −d6 PD
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="grupo-descanso"
            icon={<Icon name="heart" size="sm" />}
            disabled={enviandoAcao || personagens.length === 0}
            onClick={() => void ajustarPdDoGrupo('descanso')}
          >
            Descanso (+2 PD)
          </Button>
        </div>
      </section>
    </div>
  );
}
