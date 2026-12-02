// Passo 4 da criação: perícias. Todas começam em d4; 7 passos no nível 1 (8 no nível 2),
// sem passar do limite da criação (d8) nem dos passos do nível. A ocupação sugere duas perícias.
import {
  ATRIBUTOS_OP2,
  DADOS,
  LIMITE_DE_PERICIA,
  PERICIAS_OP2,
  avisosDaCriacao,
  ocupacaoConhecida,
  passosDePericiaParaNivel,
  passosEmPericias,
  type FichaOp2,
  type PericiaOp2,
} from '@membrana/shared';
import { Banner, Button, Die, Tag } from '../../ui/index.ts';
import { AvisosDaRegra } from './Atributos.tsx';

const faces = (dado: string) => Number(dado.slice(1));

export function Pericias({
  ficha,
  passos,
  mudar,
}: {
  ficha: FichaOp2;
  passos: Partial<Record<PericiaOp2, number>>;
  mudar: (passos: Partial<Record<PericiaOp2, number>>) => void;
}) {
  const sugeridas: readonly PericiaOp2[] = ocupacaoConhecida(ficha.ocupacao)?.pericias ?? [];
  const meta = passosDePericiaParaNivel(ficha.nivel);
  const usados = passosEmPericias(ficha.pericias, ficha.ocupacao);
  const restantes = meta - usados;
  const avisos = avisosDaCriacao(ficha).filter((a) => a.campo.startsWith('pericias'));

  return (
    <>
      <p className="small" role="status">
        <b>
          {usados} de {meta} passos usados.
        </b>{' '}
        Todas as perícias começam em d4 (máx. d8 na criação).
      </p>

      <div className="g3 criar-pericias">
        {ATRIBUTOS_OP2.map((a) => (
          <section key={a.id} className="col" aria-labelledby={`grupo-${a.id}`}>
            <span className="lab" id={`grupo-${a.id}`}>
              {a.nome}
            </span>
            <ul className="col criar-lista">
              {PERICIAS_OP2.filter((p) => p.atributo === a.id).map((p) => {
                const dado = ficha.pericias[p.id];
                const n = passos[p.id] ?? 0;
                const daOcupacao = sugeridas.includes(p.id);
                const noLimiteDoDado = DADOS.indexOf(dado) >= DADOS.indexOf(LIMITE_DE_PERICIA);
                const podeSubir = !noLimiteDoDado && restantes > 0;
                return (
                  <li key={p.id} className="criar-pericia">
                    <span className="grow">
                      <b>{p.nome}</b>
                      {daOcupacao && (
                        <>
                          {' '}
                          <Tag tone="gold">sugerida</Tag>
                        </>
                      )}
                    </span>
                    <Button
                      size="sm"
                      icon={<span aria-hidden="true">−</span>}
                      aria-label={`Baixar ${p.nome}`}
                      disabled={n === 0}
                      onClick={() => {
                        mudar({ ...passos, [p.id]: n - 1 });
                      }}
                    />
                    <Die type={dado} value={faces(dado)} role="pericia" />
                    <Button
                      size="sm"
                      icon={<span aria-hidden="true">+</span>}
                      aria-label={`Subir ${p.nome}`}
                      disabled={!podeSubir}
                      onClick={() => {
                        if (!podeSubir) return;
                        mudar({ ...passos, [p.id]: n + 1 });
                      }}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {restantes === 0 && avisos.length === 0 && (
        <Banner tone="ok">Todos os passos foram usados.</Banner>
      )}
      {restantes > 0 && (
        <Banner>
          {restantes === 1 ? 'Falta usar 1 passo.' : `Faltam usar ${String(restantes)} passos.`}
        </Banner>
      )}
      <AvisosDaRegra mensagens={avisos.map((a) => a.mensagem)} />
    </>
  );
}
