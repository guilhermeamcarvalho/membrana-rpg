// Dados físicos de uma ameaça no ataque: o mestre rola na mão os dados do Escudo e digita um valor
// por dado. A soma, a RA e a RB saem aqui pela mesma regra do servidor (resolverTesteInformado);
// a ameaça não tem a tabela de falha crítica, então não há o passo do d8.
import { useId, useState } from 'react';
import {
  atributoDaPericia,
  dadosDoTeste,
  faces,
  nomeDaPericia,
  nomeDoAtributo,
  resolverTesteInformado,
  testeDeAmeaca,
  type FichaDeAmeaca,
  type PericiaOp2,
} from '@membrana/shared';
import { Banner, Button, Icon, Input, Modal, Tag } from '../ui/index.ts';
import { cx } from '../ui/cx.ts';

export function ModalDadosDaAmeaca({
  nome,
  ficha,
  periciaId,
  enviando = false,
  aoEnviar,
  aoCancelar,
}: {
  nome: string;
  ficha: FichaDeAmeaca;
  periciaId: PericiaOp2;
  enviando?: boolean;
  aoEnviar: (valores: number[]) => void;
  aoCancelar: () => void;
}) {
  const idBase = useId();
  const teste = testeDeAmeaca(ficha, periciaId, null);
  const atributo = atributoDaPericia(periciaId);
  const dados = dadosDoTeste(teste).map((d) => ({
    ...d,
    rotulo: d.papel === 'atributo' ? nomeDoAtributo(atributo) : nomeDaPericia(periciaId),
  }));
  const [valores, setValores] = useState<string[]>(() => dados.map(() => ''));

  const erros = valores.map((texto, i) => {
    const dado = dados[i];
    if (texto.trim() === '' || !dado) return null;
    const valor = Number(texto);
    const maximo = faces(dado.tipo);
    return Number.isInteger(valor) && valor >= 1 && valor <= maximo
      ? null
      : `O ${dado.tipo} vai de 1 a ${String(maximo)}. Confira o dado de ${dado.rotulo}.`;
  });
  const erro = erros.find((e) => e !== null) ?? null;
  const prontos = valores.every((t) => t.trim() !== '') && !erro;
  const resultado = prontos ? resolverTesteInformado(teste, valores.map(Number)) : null;

  return (
    <Modal
      open
      onClose={() => {
        if (!enviando) aoCancelar();
      }}
      title={
        <span className="row fisico-titulo">
          <Tag tone="red">Dados físicos</Tag>
          {nome} · {nomeDaPericia(periciaId)}
        </span>
      }
      closeLabel="Fechar sem enviar"
      footer={
        <>
          <Button variant="ghost" disabled={enviando} onClick={aoCancelar}>
            Cancelar · nada é enviado
          </Button>
          <Button
            variant="primary"
            loading={enviando}
            disabled={!resultado}
            onClick={() => {
              if (resultado) aoEnviar(valores.map(Number));
            }}
          >
            Enviar resultado
          </Button>
        </>
      }
    >
      <p className="fisico-intro">
        Role os dados do Escudo na mesa e digite o valor de cada um. A soma dos 3 maiores é o total;
        a RA e a RB dão o dano.
      </p>
      <div className="col fisico-painel">
        <div className="fisico-dados">
          {dados.map((d, i) => {
            const invalido = erros[i] !== null;
            return (
              <div key={i} className="fisico-dado">
                <span className={cx('dz lg', d.tipo, d.papel === 'pericia' && 'w')} aria-hidden>
                  {d.tipo}
                </span>
                <span className="lab">{d.rotulo}</span>
                <Input
                  className={cx('fisico-valor', invalido && 'erro')}
                  inputMode="numeric"
                  maxLength={2}
                  autoComplete="off"
                  aria-label={`Valor do ${d.tipo} de ${d.rotulo}`}
                  aria-invalid={invalido || undefined}
                  aria-describedby={invalido ? `${idBase}-erro` : undefined}
                  value={valores[i] ?? ''}
                  onChange={(e) => {
                    const novo = [...valores];
                    novo[i] = e.target.value;
                    setValores(novo);
                  }}
                />
              </div>
            );
          })}
        </div>
        {erro && (
          <span id={`${idBase}-erro`} className="ferr" role="alert">
            <Icon name="alert" size="sm" />
            {erro}
          </span>
        )}
        <div className="fisico-soma" role="status">
          {resultado ? (
            <>
              <span>
                RA {resultado.ra} · RB {resultado.rb}
              </span>
              <b>Total {resultado.total}</b>
            </>
          ) : (
            <>
              <span>Soma dos 3 maiores</span>
              <b>Aguardando os valores</b>
            </>
          )}
        </div>
        <Banner>Dois dados iguais a 6 ou mais dão sucesso crítico.</Banner>
      </div>
    </Modal>
  );
}
