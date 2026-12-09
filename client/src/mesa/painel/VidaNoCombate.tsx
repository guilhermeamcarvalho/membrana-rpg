// PV e PD de um participante na lista de iniciativa (issue 234). O mestre vê os números de todos e tem
// os atalhos −PV, +PV, −PD e +PD; o jogador vê os números do próprio personagem e, dos outros, só
// o estado qualitativo (Ileso, Ferido, Machucado, Crítico, Caído) que a projeção manda.
import { useState } from 'react';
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

function Barra({
  rotulo,
  atual,
  maximo,
  classe,
}: {
  rotulo: 'PV' | 'PD';
  atual: number;
  maximo: number;
  classe: string;
}) {
  return (
    <div
      className={cx('vida-barra', classe)}
      role="meter"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={maximo}
      aria-valuenow={atual}
      aria-valuetext={`${String(atual)} de ${String(maximo)} ${rotulo}`}
    >
      <span className="vida-barra-rotulo">{rotulo}</span>
      <span className="vida-barra-trilho">
        <span
          className="vida-barra-cheio"
          style={{ width: `${String(porcentagem(atual, maximo))}%` }}
        />
      </span>
      <span className="vida-barra-numero">
        {atual}/{maximo}
      </span>
    </div>
  );
}

export function VidaNoCombate({
  participante: p,
  mestre,
  enviar,
}: {
  participante: ParticipanteDoCombate;
  mestre: boolean;
  enviar: (comando: ComandoDaMesa) => void;
}) {
  const [valor, setValor] = useState('1');
  const temNumeros = p.pv !== undefined && p.pvMax !== undefined;

  if (!temNumeros) {
    if (!p.saude) return null;
    return (
      <span className={cx('vida-saude', TOM_DA_SAUDE[p.saude])}>
        {NOMES_DO_ESTADO_DE_SAUDE[p.saude]}
      </span>
    );
  }

  const quanto = Number(valor);
  const valido = Number.isInteger(quanto) && quanto >= 1 && quanto <= 999;
  const temPd = p.pd !== undefined && p.pdMax !== undefined && p.pdMax > 0;
  const saude = estadoDeSaude(p.pv ?? 0, p.pvMax ?? 0);

  function ajustar(tipo: 'pv' | 'pd', dano: boolean) {
    if (!valido) return;
    enviar({
      type: dano ? 'combat.applyDamage' : 'combat.applyHeal',
      participanteId: p.id,
      valor: quanto,
      tipo,
    });
  }

  return (
    <div className="col vida-no-combate" style={{ gap: 3 }}>
      <Barra
        rotulo="PV"
        atual={p.pv ?? 0}
        maximo={p.pvMax ?? 0}
        classe={cx('pv', TOM_DA_SAUDE[saude])}
      />
      {temPd && <Barra rotulo="PD" atual={p.pd ?? 0} maximo={p.pdMax ?? 0} classe="pd" />}
      {mestre && (
        <div className="vida-atalhos">
          <Input
            className="xs vida-valor"
            type="number"
            min={1}
            max={999}
            value={valor}
            aria-label={`Quanto ajustar em ${p.nome}`}
            onChange={(e) => {
              setValor(e.target.value);
            }}
          />
          <button
            type="button"
            className="btn ghost sm vida-atalho"
            disabled={!valido}
            aria-label={`Dano em PV de ${p.nome}`}
            onClick={() => {
              ajustar('pv', true);
            }}
          >
            −PV
          </button>
          <button
            type="button"
            className="btn ghost sm vida-atalho"
            disabled={!valido}
            aria-label={`Curar PV de ${p.nome}`}
            onClick={() => {
              ajustar('pv', false);
            }}
          >
            +PV
          </button>
          {temPd && (
            <>
              <button
                type="button"
                className="btn ghost sm vida-atalho"
                disabled={!valido}
                aria-label={`Dano em PD de ${p.nome}`}
                onClick={() => {
                  ajustar('pd', true);
                }}
              >
                −PD
              </button>
              <button
                type="button"
                className="btn ghost sm vida-atalho"
                disabled={!valido}
                aria-label={`Recuperar PD de ${p.nome}`}
                onClick={() => {
                  ajustar('pd', false);
                }}
              >
                +PD
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
