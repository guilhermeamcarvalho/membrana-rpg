// O que o personagem gasta numa rolagem (issue 236): o d4 do Ímpeto (a barra do perfil) e os dados das
// habilidades (Gambiarra, Em posição). Os mesmos chips no painel de testes, no ataque e na reação;
// quem confere de verdade é o servidor.
import {
  ehHabilidadePassiva,
  ELEMENTOS_OP2,
  habilidadesDaFicha,
  maximoDaBarraDePerfil,
  recursoDoPerfil,
  temImpeto,
  passosContraDanoMental,
  type FichaOp2,
  type PericiaOp2,
} from '@membrana/shared';
import { habilidadeDisponivel, previaDoTeste, type Armados } from '../pages/Ficha/extras.ts';
import { cx } from '../ui/index.ts';

/** Os chips do Ímpeto e das habilidades; com `pericias`, só as habilidades que valem nelas. */
export function ChipsDeGastos({
  ficha,
  pericias,
  armados,
  aoMudar,
}: {
  ficha: FichaOp2;
  pericias?: readonly PericiaOp2[];
  armados: Armados;
  aoMudar: (proximos: Armados) => void;
}) {
  const habilidades = habilidadesDaFicha(ficha).filter(
    (h) => !pericias || h.pericias.some((p) => pericias.includes(p)),
  );
  const afinidade =
    ficha.afinidade !== null && (!pericias || pericias.includes('ocultismo'))
      ? (ELEMENTOS_OP2.find((e) => e.id === ficha.afinidade)?.nome ?? ficha.afinidade)
      : null;
  // Contra dano mental: Mente sã (Intuitivo 1) e o NEX 7 (Cap. 5), +1 passo cada.
  const contraDanoMental = passosContraDanoMental(ficha);
  const menteSa = contraDanoMental.length > 0 && (!pericias || pericias.includes('disciplina'));
  if (!temImpeto(ficha) && habilidades.length === 0 && afinidade === null && !menteSa) return null;
  return (
    <div className="row wrapx prontos-categorias">
      {temImpeto(ficha) && (
        <button
          key="impeto"
          type="button"
          className={cx('chip', armados.impeto && 'on')}
          aria-pressed={armados.impeto}
          disabled={ficha.impeto < 1}
          onClick={() => {
            aoMudar({ ...armados, impeto: !armados.impeto });
          }}
        >
          {recursoDoPerfil(ficha.perfil).nome} +d4 ({ficha.impeto}/{maximoDaBarraDePerfil(ficha)})
        </button>
      )}
      {habilidades.map((hab) => {
        if (ehHabilidadePassiva(hab)) {
          return (
            <span key={hab.id} className="chip on">
              {hab.nome} +{hab.dado} · sempre ativa
            </span>
          );
        }
        const ligada = armados.habilidades.includes(hab.id);
        return (
          <button
            key={hab.id}
            type="button"
            className={cx('chip', ligada && 'on')}
            aria-pressed={ligada}
            disabled={!habilidadeDisponivel(ficha, hab)}
            onClick={() => {
              aoMudar({
                ...armados,
                habilidades: ligada
                  ? armados.habilidades.filter((h) => h !== hab.id)
                  : [...armados.habilidades, hab.id],
              });
            }}
          >
            {hab.nome} +{hab.dado}
          </button>
        );
      })}
      {afinidade !== null && (
        <button
          key="afinidade"
          type="button"
          className={cx('chip', armados.afinidade && 'on')}
          aria-pressed={armados.afinidade === true}
          title="Ocultismo para entender coisas do elemento (Cap. 6)"
          onClick={() => {
            aoMudar({ ...armados, afinidade: !armados.afinidade });
          }}
        >
          Afinidade ({afinidade}) +1 passo
        </button>
      )}
      {menteSa && (
        <button
          key="mente-sa"
          type="button"
          className={cx('chip', armados.menteSa && 'on')}
          aria-pressed={armados.menteSa === true}
          title={`Disciplina contra dano mental (${contraDanoMental.map((p) => p.origem).join(' e ')}, Cap. 5)`}
          onClick={() => {
            aoMudar({ ...armados, menteSa: !armados.menteSa });
          }}
        >
          Contra dano mental +{contraDanoMental.length}{' '}
          {contraDanoMental.length > 1 ? 'passos' : 'passo'}
        </button>
      )}
    </div>
  );
}

/** O que vai no comando para uma rolagem desta perícia: só o que vale nela, sem campos vazios. */
export function gastosDaRolagem(
  ficha: FichaOp2 | null | undefined,
  periciaId: PericiaOp2 | null,
  armados: Armados,
): { impeto?: true; habilidades?: string[] } {
  if (!ficha || !periciaId) return {};
  const { pedido } = previaDoTeste(ficha, periciaId, { ajuda: null, armados });
  return {
    ...(pedido.impeto && { impeto: true }),
    ...(pedido.habilidades?.length && { habilidades: [...pedido.habilidades] }),
  };
}
