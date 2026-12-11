// PV e PD de um participante na lista de iniciativa (issue 234). O mestre vê os números de todos e
// ajusta direto na barra: [−] 13/14 [+], um ponto por clique, ou clica no valor e digita "-5", "+4"
// ou o valor exato "8" (Enter ou sair do campo confirma, Esc cancela; fica entre 0 e o máximo). O
// jogador vê os números do próprio personagem e, dos outros, só o estado qualitativo (Ileso, Ferido,
// Machucado, Crítico, Caído) que a projeção manda. No card recolhido, só as barras finas.
import { useRef, useState } from 'react';
import {
  estadoDeSaude,
  NOMES_DO_ESTADO_DE_SAUDE,
  type ComandoDaMesa,
  type EstadoDeSaude,
  type ParticipanteDoCombate,
} from '@membrana/shared';
import { cx, Input } from '../../ui/index.ts';

const TOM_DA_SAUDE: Record<EstadoDeSaude, string> = {
  ileso: 'ok',
  ferido: 'ok',
  machucado: 'alerta',
  critico: 'perigo',
  caido: 'perigo',
};

/** A porcentagem de uma barra, entre 0 e 100. */
export const porcentagem = (atual: number, maximo: number) =>
  maximo <= 0 ? 0 : Math.round((Math.min(atual, maximo) / maximo) * 100);

/**
 * O valor novo de uma barra a partir do que o mestre digitou: "-5" e "+4" contam a partir do atual,
 * "8" é o valor exato. Sempre entre 0 e o máximo; texto que não é número dá null (nada muda).
 */
export function valorDigitado(texto: string, atual: number, maximo: number): number | null {
  const limpo = texto.trim().replace('−', '-');
  const relativo = /^([+-])\s*(\d+)$/.exec(limpo);
  let alvo: number;
  if (relativo) {
    const n = Number(relativo[2]);
    alvo = relativo[1] === '-' ? atual - n : atual + n;
  } else if (/^\d+$/.test(limpo)) {
    alvo = Number(limpo);
  } else {
    return null;
  }
  return Math.min(maximo, Math.max(0, alvo));
}

type Campo = 'pv' | 'pd';
const NOME_DO_CAMPO: Record<Campo, 'PV' | 'PD'> = { pv: 'PV', pd: 'PD' };

function Barra({
  campo,
  atual,
  maximo,
  classe,
  nome,
  fina = false,
  ajustar,
}: {
  campo: Campo;
  atual: number;
  maximo: number;
  classe: string;
  nome: string;
  fina?: boolean;
  /** Só o mestre: leva a barra ao valor pedido (o card manda dano ou cura da diferença). */
  ajustar?: ((para: number) => void) | undefined;
}) {
  const [editando, setEditando] = useState<string | null>(null);
  // Enter confirma e o campo some; o blur que vem junto não pode aplicar de novo.
  const resolvido = useRef(false);
  const rotulo = NOME_DO_CAMPO[campo];

  function abrir() {
    resolvido.current = false;
    setEditando(String(atual));
  }

  function cancelar() {
    resolvido.current = true;
    setEditando(null);
  }

  function confirmar() {
    if (editando === null || resolvido.current) return;
    resolvido.current = true;
    const para = valorDigitado(editando, atual, maximo);
    setEditando(null);
    if (para !== null && para !== atual) ajustar?.(para);
  }

  const medidor = (
    <span
      className="vida-barra-trilho"
      role="meter"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={maximo}
      aria-valuenow={atual}
      aria-valuetext={`${String(atual)} de ${String(maximo)} ${rotulo}`}
    >
      <span
        className="vida-barra-cheio"
        style={{ width: `${String(porcentagem(atual, maximo))}%` }}
      />
    </span>
  );

  // Recolhido: o rótulo e os números legíveis em cima, a barra fina de 4px embaixo.
  if (fina) {
    return (
      <div className={cx('vida-coluna', classe)}>
        <span className="vida-coluna-topo">
          <span className="vida-barra-rotulo">{rotulo}</span>
          <span className="vida-barra-numero">
            {atual}/{maximo}
          </span>
        </span>
        {medidor}
      </div>
    );
  }

  return (
    <div className={cx('vida-barra', classe, ajustar && 'com-ajuste')}>
      <span className="vida-barra-rotulo">{rotulo}</span>
      {medidor}
      {ajustar ? (
        <span className="vida-ajuste">
          <button
            type="button"
            className="vida-passo"
            aria-label={`Tirar 1 ${rotulo} de ${nome}`}
            disabled={atual <= 0}
            onClick={() => {
              ajustar(atual - 1);
            }}
          >
            −
          </button>
          {editando === null ? (
            <button
              type="button"
              className="vida-barra-numero vida-editar"
              aria-label={`Editar ${rotulo} de ${nome}: ${String(atual)} de ${String(maximo)}`}
              title="Clique e digite -5, +4 ou o valor exato"
              onClick={abrir}
            >
              {atual}/{maximo}
            </button>
          ) : (
            <Input
              className="xs vida-edicao"
              aria-label={`Novo ${rotulo} de ${nome}`}
              value={editando}
              autoFocus
              onFocus={(e) => {
                e.currentTarget.select();
              }}
              onChange={(e) => {
                setEditando(e.target.value);
              }}
              onKeyDown={(e) => {
                // A mesa não ouve as teclas digitadas aqui (Esc fecharia a gaveta, "-" afastaria).
                e.stopPropagation();
                if (e.key === 'Enter') {
                  e.preventDefault();
                  confirmar();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  cancelar();
                }
              }}
              onBlur={confirmar}
            />
          )}
          <button
            type="button"
            className="vida-passo"
            aria-label={`Somar 1 ${rotulo} a ${nome}`}
            disabled={atual >= maximo}
            onClick={() => {
              ajustar(atual + 1);
            }}
          >
            +
          </button>
        </span>
      ) : (
        <span className="vida-barra-numero">
          {atual}/{maximo}
        </span>
      )}
    </div>
  );
}

export function VidaNoCombate({
  participante: p,
  mestre,
  enviar,
  compacta = false,
}: {
  participante: ParticipanteDoCombate;
  mestre: boolean;
  enviar: (comando: ComandoDaMesa) => void;
  /** O card recolhido: só as barras finas, sem números nem ajustes. */
  compacta?: boolean;
}) {
  const temNumeros = p.pv !== undefined && p.pvMax !== undefined;

  if (!temNumeros) {
    if (!p.saude) return null;
    return (
      <span className={cx('vida-saude', TOM_DA_SAUDE[p.saude])}>
        {NOMES_DO_ESTADO_DE_SAUDE[p.saude]}
      </span>
    );
  }

  const temPd = p.pd !== undefined && p.pdMax !== undefined && p.pdMax > 0;
  const saude = estadoDeSaude(p.pv ?? 0, p.pvMax ?? 0);

  /** Leva o campo ao valor pedido: dano se desce, cura se sobe, só a diferença. */
  const ajustarPara = (tipo: Campo, atual: number) => (para: number) => {
    const delta = para - atual;
    if (delta === 0) return;
    enviar({
      type: delta < 0 ? 'combat.applyDamage' : 'combat.applyHeal',
      participanteId: p.id,
      valor: Math.min(999, Math.abs(delta)),
      tipo,
    });
  };
  const comAjuste = mestre && !compacta;

  return (
    <div className={cx('vida-no-combate', compacta ? 'compacta' : 'col')}>
      <Barra
        campo="pv"
        nome={p.nome}
        atual={p.pv ?? 0}
        maximo={p.pvMax ?? 0}
        classe={cx('pv', TOM_DA_SAUDE[saude])}
        fina={compacta}
        ajustar={comAjuste ? ajustarPara('pv', p.pv ?? 0) : undefined}
      />
      {temPd && (
        <Barra
          campo="pd"
          nome={p.nome}
          atual={p.pd ?? 0}
          maximo={p.pdMax ?? 0}
          classe="pd"
          fina={compacta}
          ajustar={comAjuste ? ajustarPara('pd', p.pd ?? 0) : undefined}
        />
      )}
    </div>
  );
}
