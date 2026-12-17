// Editor da estrutura do item (issue 239): ações, cargas, efeitos passivos e maldição. Vale no
// cadastro do Escudo e na edição do item na ficha. Fica recolhido: o item simples (nome, espaços,
// descrição) continua rápido de criar, e quem quer mais abre "Ações, cargas e efeitos".
import type { ReactNode } from 'react';
import {
  ALCANCES_DO_ITEM,
  CONDICOES_OP2,
  DADOS,
  ELEMENTOS_OP2,
  itemVestido,
  MAX_ACOES_DO_ITEM,
  NOMES_DAS_PROPRIEDADES,
  NOMES_DAS_RECARGAS,
  NOMES_DOS_ALCANCES,
  NOMES_DOS_TIPOS_DE_ACAO,
  PERICIAS_OP2,
  PROPRIEDADES_DE_ARMA,
  RECARGAS_DO_ITEM,
  type AcaoDoItem,
  type AlcanceDoItem,
  type CargasDoItem,
  type Dado,
  type EstruturaDoItem,
  type MaldicaoDoItem,
  type PassivoDoItem,
  type PericiaOp2,
  type PropriedadeDeArma,
  type RecargaDoItem,
  type TipoDeAcaoDoItem,
  ELEMENTOS_DOS_COMPONENTES,
  type ElementoDosComponentes,
} from '@membrana/shared';
import { Button, Checkbox, Field, Icon, Input, Select, Textarea } from '../ui/index.ts';
import './itens.css';

type Erros = Readonly<Record<string, string>>;

/** Número de um campo; vazio vira `undefined` (o campo é opcional). */
const numero = (texto: string) => (texto.trim() === '' ? undefined : Number(texto));
const textoDe = (n: number | undefined) => (n === undefined ? '' : String(n));

const TIPOS: TipoDeAcaoDoItem[] = ['atacar', 'curar', 'efeito', 'rolar', 'alternar'];

/** Uma ação nova do tipo, com o nome que já tinha. */
function acaoNova(tipo: TipoDeAcaoDoItem, nome: string): AcaoDoItem {
  switch (tipo) {
    case 'atacar':
      return { tipo, nome, pericia: 'luta', alcance: 'corpo-a-corpo', dano: 'RA' };
    case 'curar':
      return { tipo, nome, recurso: 'pv', formula: 'd6+2', alvo: 'aliado', consomeCarga: true };
    case 'efeito':
      return { tipo, nome, alvo: 'unico', consomeCarga: true };
    case 'rolar':
      return { tipo, nome, expressao: 'd4' };
    case 'alternar':
      return { tipo, nome };
  }
}

const NOME_PADRAO: Record<TipoDeAcaoDoItem, string> = {
  atacar: 'Golpe',
  curar: 'Usar',
  efeito: 'Usar',
  rolar: 'Bônus',
  alternar: 'Ligar / Desligar',
};

/** Tira uma chave opcional do objeto (para `exactOptionalPropertyTypes`). */
function sem<T extends object, K extends keyof T>(objeto: T, chave: K): Omit<T, K> {
  return Object.fromEntries(Object.entries(objeto).filter(([k]) => k !== chave)) as Omit<T, K>;
}

function SeletorDePericia({
  valor,
  aoMudar,
  rotulo,
  opcional = false,
}: {
  valor: string | undefined;
  aoMudar: (id: PericiaOp2 | undefined) => void;
  rotulo: string;
  opcional?: boolean;
}) {
  return (
    <Select
      aria-label={rotulo}
      value={valor ?? ''}
      onChange={(e) => {
        aoMudar(e.target.value ? (e.target.value as PericiaOp2) : undefined);
      }}
    >
      {opcional && <option value="">Nenhuma</option>}
      {PERICIAS_OP2.map((p) => (
        <option key={p.id} value={p.id}>
          {p.nome}
        </option>
      ))}
    </Select>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <fieldset className="col item-estrutura-grupo">
      <legend className="lab">{titulo}</legend>
      {children}
    </fieldset>
  );
}

/* ---------- Uma ação ---------- */

function CamposDaAcao({
  acao,
  erros,
  prefixo,
  aoMudar,
}: {
  acao: AcaoDoItem;
  erros: Erros;
  prefixo: string;
  aoMudar: (acao: AcaoDoItem) => void;
}) {
  const erro = (campo: string) => erros[`${prefixo}.${campo}`];
  const gastaCarga = (
    <Checkbox
      label="Gasta 1 carga"
      checked={'consomeCarga' in acao && acao.consomeCarga === true}
      onChange={(e) => {
        // A rajada esvazia a arma: sem gastar carga, deixa de ser rajada.
        if (acao.tipo === 'atacar' && !e.target.checked) {
          aoMudar({ ...sem(acao, 'rajada'), consomeCarga: false });
        } else if (acao.tipo === 'atacar' || acao.tipo === 'curar' || acao.tipo === 'efeito') {
          aoMudar({ ...acao, consomeCarga: e.target.checked });
        }
      }}
    />
  );

  switch (acao.tipo) {
    case 'atacar':
      return (
        <>
          <div className="row wrapx item-estrutura-linha">
            <Field label="Perícia" error={erro('pericia')}>
              <Select
                value={acao.pericia}
                onChange={(e) => {
                  aoMudar({ ...acao, pericia: e.target.value as 'luta' | 'pontaria' });
                }}
              >
                <option value="luta">Luta</option>
                <option value="pontaria">Pontaria</option>
              </Select>
            </Field>
            <Field label="Alcance" error={erro('alcance')}>
              <Select
                value={acao.alcance}
                onChange={(e) => {
                  aoMudar({ ...acao, alcance: e.target.value as AlcanceDoItem });
                }}
              >
                {ALCANCES_DO_ITEM.map((a) => (
                  <option key={a} value={a}>
                    {NOMES_DOS_ALCANCES[a]}
                  </option>
                ))}
              </Select>
            </Field>
            {/* O Sonífero não causa dano (Cap. 3): o campo some. */}
            {!acao.propriedades?.includes('sonifero') && (
              <Field label="Dano" error={erro('dano')}>
                <Input
                  maxLength={20}
                  style={{ width: 90 }}
                  placeholder="RA+2"
                  value={acao.dano ?? ''}
                  onChange={(e) => {
                    aoMudar(e.target.value ? { ...acao, dano: e.target.value } : sem(acao, 'dano'));
                  }}
                />
              </Field>
            )}
            <Field label="Elemento">
              <Select
                value={acao.elemento ?? ''}
                onChange={(e) => {
                  aoMudar(
                    e.target.value ? { ...acao, elemento: e.target.value } : sem(acao, 'elemento'),
                  );
                }}
              >
                <option value="">Nenhum</option>
                {ELEMENTOS_OP2.map((el) => (
                  <option key={el.id} value={el.id}>
                    {el.nome}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="row wrapx item-estrutura-propriedades" aria-label="Propriedades">
            {PROPRIEDADES_DE_ARMA.map((p) => {
              const marcadas = acao.propriedades ?? [];
              return (
                <Checkbox
                  key={p}
                  label={NOMES_DAS_PROPRIEDADES[p]}
                  checked={marcadas.includes(p)}
                  onChange={(e) => {
                    const novas: PropriedadeDeArma[] = e.target.checked
                      ? [...marcadas, p]
                      : marcadas.filter((x) => x !== p);
                    let nova: AcaoDoItem & { tipo: 'atacar' } =
                      novas.length > 0
                        ? { ...acao, propriedades: novas }
                        : sem(acao, 'propriedades');
                    // Sonífero não tem dano; sem Automática, não há rajada.
                    if (p === 'sonifero' && e.target.checked) nova = sem(nova, 'dano');
                    if (p === 'sonifero' && !e.target.checked) nova = { ...nova, dano: 'RA' };
                    if (p === 'automatica' && !e.target.checked) nova = sem(nova, 'rajada');
                    aoMudar(nova);
                  }}
                />
              );
            })}
          </div>
          {gastaCarga}
          {acao.propriedades?.includes('automatica') && (
            // O editor já marca a carga e tira a rajada sem Automática: o esquema não tem o que recusar.
            <Checkbox
              label="É a rajada (+d6 no ataque; esvazia a arma)"
              checked={acao.rajada === true}
              onChange={(e) => {
                aoMudar(
                  e.target.checked
                    ? { ...acao, rajada: true, consomeCarga: true }
                    : sem(acao, 'rajada'),
                );
              }}
            />
          )}
        </>
      );

    case 'curar':
      return (
        <>
          <div className="row wrapx item-estrutura-linha">
            <Field label="Recupera" error={erro('recurso')}>
              <Select
                value={acao.recurso}
                onChange={(e) => {
                  const recurso = e.target.value as 'pv' | 'pd' | 'acordar';
                  aoMudar(
                    recurso === 'acordar'
                      ? { ...sem(acao, 'formula'), recurso }
                      : { ...acao, recurso, formula: acao.formula ?? 'd6+2' },
                  );
                }}
              >
                <option value="pv">PV</option>
                <option value="pd">PD</option>
                <option value="acordar">Acordar (volta a 1 PV)</option>
              </Select>
            </Field>
            {acao.recurso !== 'acordar' && (
              <Field label="Quanto" error={erro('formula')}>
                <Input
                  maxLength={20}
                  style={{ width: 90 }}
                  placeholder="d6+2"
                  value={acao.formula ?? ''}
                  onChange={(e) => {
                    // Vazio é "não disse quanto": o schema pede a fórmula com a mensagem certa.
                    aoMudar(
                      e.target.value ? { ...acao, formula: e.target.value } : sem(acao, 'formula'),
                    );
                  }}
                />
              </Field>
            )}
            <Field label="Em quem">
              <Select
                value={acao.alvo}
                onChange={(e) => {
                  aoMudar({ ...acao, alvo: e.target.value as 'si' | 'aliado' });
                }}
              >
                <option value="si">Só em quem usa</option>
                <option value="aliado">Em quem usa ou num aliado</option>
              </Select>
            </Field>
          </div>
          <Checkbox
            label="Um teste melhora a cura"
            checked={acao.melhoria !== undefined}
            onChange={(e) => {
              aoMudar(
                e.target.checked
                  ? { ...acao, melhoria: { periciaId: 'medicina', dt: 7, formula: '2d6+2' } }
                  : sem(acao, 'melhoria'),
              );
            }}
          />
          {acao.melhoria && (
            <div className="row wrapx item-estrutura-linha">
              <Field label="Perícia do teste">
                <SeletorDePericia
                  rotulo="Perícia do teste"
                  valor={acao.melhoria.periciaId}
                  aoMudar={(periciaId) => {
                    if (acao.melhoria && periciaId) {
                      aoMudar({ ...acao, melhoria: { ...acao.melhoria, periciaId } });
                    }
                  }}
                />
              </Field>
              <Field label="DT" error={erro('melhoria.dt')}>
                <Input
                  type="number"
                  style={{ width: 70 }}
                  value={textoDe(acao.melhoria.dt)}
                  onChange={(e) => {
                    if (acao.melhoria) {
                      aoMudar({
                        ...acao,
                        melhoria: { ...acao.melhoria, dt: Number(e.target.value) },
                      });
                    }
                  }}
                />
              </Field>
              <Field label="Cura com o teste" error={erro('melhoria.formula')}>
                <Input
                  maxLength={20}
                  style={{ width: 90 }}
                  value={acao.melhoria.formula}
                  onChange={(e) => {
                    if (acao.melhoria) {
                      aoMudar({
                        ...acao,
                        melhoria: { ...acao.melhoria, formula: e.target.value },
                      });
                    }
                  }}
                />
              </Field>
            </div>
          )}
          {gastaCarga}
        </>
      );

    case 'efeito':
      return (
        <>
          <div className="row wrapx item-estrutura-linha">
            <Field label="Alvo">
              <Select
                value={acao.alvo}
                onChange={(e) => {
                  const alvo = e.target.value as 'unico' | 'area';
                  aoMudar(
                    alvo === 'area'
                      ? { ...acao, alvo, raioQuadrados: acao.raioQuadrados ?? 3 }
                      : { ...sem(acao, 'raioQuadrados'), alvo },
                  );
                }}
              >
                <option value="unico">Um alvo</option>
                <option value="area">Área</option>
              </Select>
            </Field>
            <Field label="Alcance">
              <Select
                value={acao.alcance ?? ''}
                onChange={(e) => {
                  aoMudar(
                    e.target.value
                      ? { ...acao, alcance: e.target.value as AlcanceDoItem }
                      : sem(acao, 'alcance'),
                  );
                }}
              >
                <option value="">Não diz</option>
                {ALCANCES_DO_ITEM.map((a) => (
                  <option key={a} value={a}>
                    {NOMES_DOS_ALCANCES[a]}
                  </option>
                ))}
              </Select>
            </Field>
            {acao.alvo === 'area' && (
              <Field label="Raio (quadrados)" error={erro('raioQuadrados')}>
                <Input
                  type="number"
                  style={{ width: 70 }}
                  value={textoDe(acao.raioQuadrados)}
                  onChange={(e) => {
                    const raio = numero(e.target.value);
                    aoMudar(
                      raio === undefined
                        ? sem(acao, 'raioQuadrados')
                        : { ...acao, raioQuadrados: raio },
                    );
                  }}
                />
              </Field>
            )}
            <Field label="Dano (opcional)" error={erro('dano')}>
              <Input
                maxLength={20}
                style={{ width: 90 }}
                placeholder="3d6"
                value={acao.dano ?? ''}
                onChange={(e) => {
                  aoMudar(e.target.value ? { ...acao, dano: e.target.value } : sem(acao, 'dano'));
                }}
              />
            </Field>
          </div>
          <Checkbox
            label="O alvo faz um teste para resistir"
            checked={acao.resistencia !== undefined}
            onChange={(e) => {
              aoMudar(
                e.target.checked
                  ? { ...acao, resistencia: { periciaId: 'vigor', dt: 10 } }
                  : sem(acao, 'resistencia'),
              );
            }}
          />
          {acao.resistencia && (
            <div className="row wrapx item-estrutura-linha">
              <Field label="Perícia para resistir">
                <SeletorDePericia
                  rotulo="Perícia para resistir"
                  valor={acao.resistencia.periciaId}
                  aoMudar={(periciaId) => {
                    if (acao.resistencia && periciaId) {
                      aoMudar({ ...acao, resistencia: { ...acao.resistencia, periciaId } });
                    }
                  }}
                />
              </Field>
              <Field label="DT" error={erro('resistencia.dt')}>
                <Input
                  type="number"
                  style={{ width: 70 }}
                  value={textoDe(acao.resistencia.dt)}
                  onChange={(e) => {
                    if (acao.resistencia) {
                      aoMudar({
                        ...acao,
                        resistencia: { ...acao.resistencia, dt: Number(e.target.value) },
                      });
                    }
                  }}
                />
              </Field>
              <Checkbox
                label="Passar reduz o dano à metade"
                checked={acao.resistencia.metade === true}
                onChange={(e) => {
                  if (acao.resistencia) {
                    aoMudar({
                      ...acao,
                      resistencia: { ...acao.resistencia, metade: e.target.checked },
                    });
                  }
                }}
              />
            </div>
          )}
          <div className="row wrapx item-estrutura-linha">
            <Field label="Condição">
              <Select
                value={acao.condicao?.condicaoId ?? ''}
                onChange={(e) => {
                  aoMudar(
                    e.target.value
                      ? {
                          ...acao,
                          condicao: { ...acao.condicao, condicaoId: e.target.value },
                        }
                      : sem(acao, 'condicao'),
                  );
                }}
              >
                <option value="">Nenhuma</option>
                {CONDICOES_OP2.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </Select>
            </Field>
            {acao.condicao && (
              <Field label="Por quanto tempo">
                <Input
                  maxLength={40}
                  placeholder="d4 rodadas"
                  value={acao.condicao.duracao ?? ''}
                  onChange={(e) => {
                    if (acao.condicao) {
                      aoMudar({
                        ...acao,
                        condicao: e.target.value
                          ? { ...acao.condicao, duracao: e.target.value }
                          : sem(acao.condicao, 'duracao'),
                      });
                    }
                  }}
                />
              </Field>
            )}
          </div>
          {gastaCarga}
        </>
      );

    case 'rolar':
      return (
        <Field label="Dado" error={erro('expressao')}>
          <Input
            maxLength={20}
            style={{ width: 110 }}
            placeholder="d8, 2d6+1"
            value={acao.expressao}
            onChange={(e) => {
              aoMudar({ ...acao, expressao: e.target.value });
            }}
          />
        </Field>
      );

    case 'alternar':
      return (
        <p className="small muted">
          Um botão de ligar e desligar na mesa (acender a lanterna, ligar o rádio).
        </p>
      );
  }
}

function Acoes({
  acoes,
  erros,
  aoMudar,
}: {
  acoes: readonly AcaoDoItem[];
  erros: Erros;
  aoMudar: (acoes: AcaoDoItem[]) => void;
}) {
  const trocar = (i: number, acao: AcaoDoItem) => {
    aoMudar(acoes.map((a, j) => (j === i ? acao : a)));
  };
  return (
    <Grupo titulo="Ações">
      <p className="small muted">
        O que o item faz na mesa: atacar, curar, um efeito, rolar um dado ou ligar e desligar.
      </p>
      {acoes.map((acao, i) => {
        const numeroDaAcao = String(i + 1);
        const prefixo = `acoes.${String(i)}`;
        return (
          <div
            key={i}
            role="group"
            className="col item-estrutura-acao"
            aria-label={`Ação ${numeroDaAcao}`}
          >
            <div className="row wrapx item-estrutura-linha">
              <Field label="Tipo">
                <Select
                  value={acao.tipo}
                  onChange={(e) => {
                    trocar(i, acaoNova(e.target.value as TipoDeAcaoDoItem, acao.nome));
                  }}
                >
                  {TIPOS.map((t) => (
                    <option key={t} value={t}>
                      {NOMES_DOS_TIPOS_DE_ACAO[t]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Nome da ação" error={erros[`${prefixo}.nome`]} className="grow">
                <Input
                  maxLength={40}
                  value={acao.nome}
                  onChange={(e) => {
                    trocar(i, { ...acao, nome: e.target.value });
                  }}
                />
              </Field>
              <Button
                size="sm"
                variant="ghost"
                icon={<Icon name="close" size="sm" />}
                aria-label={`Tirar a ação ${numeroDaAcao}`}
                onClick={() => {
                  aoMudar(acoes.filter((_, j) => j !== i));
                }}
              />
            </div>
            <CamposDaAcao
              acao={acao}
              erros={erros}
              prefixo={prefixo}
              aoMudar={(nova) => {
                trocar(i, nova);
              }}
            />
          </div>
        );
      })}
      {erros['acoes'] && (
        <span className="small red" role="alert">
          {erros['acoes']}
        </span>
      )}
      <Button
        size="sm"
        icon={<Icon name="plus" size="sm" />}
        disabled={acoes.length >= MAX_ACOES_DO_ITEM}
        onClick={() => {
          aoMudar([...acoes, acaoNova('atacar', NOME_PADRAO.atacar)]);
        }}
      >
        Adicionar ação
      </Button>
    </Grupo>
  );
}

/* ---------- Cargas, passivo e maldição ---------- */

function Cargas({
  cargas,
  erros,
  aoMudar,
}: {
  cargas: CargasDoItem | undefined;
  erros: Erros;
  aoMudar: (cargas: CargasDoItem | undefined) => void;
}) {
  return (
    <Grupo titulo="Cargas">
      <Checkbox
        label="Tem cargas (usos, munição)"
        checked={cargas !== undefined}
        onChange={(e) => {
          aoMudar(e.target.checked ? { atual: 1, maxima: 1, recarga: 'consumivel' } : undefined);
        }}
      />
      {cargas && (
        <div className="row wrapx item-estrutura-linha">
          <Field label="Agora" error={erros['cargas.atual']}>
            <Input
              type="number"
              style={{ width: 70 }}
              value={String(cargas.atual)}
              onChange={(e) => {
                aoMudar({ ...cargas, atual: Number(e.target.value) });
              }}
            />
          </Field>
          <Field label="Máximo" error={erros['cargas.maxima']}>
            <Input
              type="number"
              style={{ width: 70 }}
              value={String(cargas.maxima)}
              onChange={(e) => {
                aoMudar({ ...cargas, maxima: Number(e.target.value) });
              }}
            />
          </Field>
          <Field label="Recarga">
            <Select
              value={cargas.recarga ?? ''}
              onChange={(e) => {
                aoMudar(
                  e.target.value
                    ? { ...cargas, recarga: e.target.value as RecargaDoItem }
                    : sem(cargas, 'recarga'),
                );
              }}
            >
              <option value="">Não diz</option>
              {RECARGAS_DO_ITEM.map((r) => (
                <option key={r} value={r}>
                  {NOMES_DAS_RECARGAS[r]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
    </Grupo>
  );
}

function Passivo({
  passivo,
  erros,
  aoMudar,
}: {
  passivo: PassivoDoItem;
  erros: Erros;
  aoMudar: (passivo: PassivoDoItem) => void;
}) {
  const penalidades = passivo.penalidades ?? [];
  return (
    <Grupo titulo="Efeitos passivos">
      <p className="small muted">Valem enquanto o item está com o personagem.</p>
      <div className="row wrapx item-estrutura-linha">
        <Field label="Proteção (redução de dano)" error={erros['passivo.protecao']}>
          <Input
            type="number"
            min={0}
            max={10}
            style={{ width: 70 }}
            value={textoDe(passivo.protecao)}
            onChange={(e) => {
              const valor = numero(e.target.value);
              aoMudar(
                valor === undefined ? sem(passivo, 'protecao') : { ...passivo, protecao: valor },
              );
            }}
          />
        </Field>
        <Field label="Luz (quadrados)" error={erros['passivo.luzQuadrados']}>
          <Input
            type="number"
            min={1}
            max={60}
            style={{ width: 70 }}
            value={textoDe(passivo.luzQuadrados)}
            onChange={(e) => {
              const valor = numero(e.target.value);
              aoMudar(
                valor === undefined
                  ? sem(passivo, 'luzQuadrados')
                  : { ...passivo, luzQuadrados: valor },
              );
            }}
          />
        </Field>
      </div>
      <Checkbox
        label="É escudo (1 de proteção, 3 ao Bloquear)"
        checked={passivo.escudo === true}
        onChange={(e) => {
          aoMudar({ ...passivo, escudo: e.target.checked });
        }}
      />
      <div className="row wrapx item-estrutura-linha">
        <Field label="Bônus em perícia">
          <SeletorDePericia
            rotulo="Bônus em perícia"
            opcional
            valor={passivo.bonusPericia?.periciaId}
            aoMudar={(periciaId) => {
              aoMudar(
                periciaId
                  ? {
                      ...passivo,
                      bonusPericia: { periciaId, dado: passivo.bonusPericia?.dado ?? 'd4' },
                    }
                  : sem(passivo, 'bonusPericia'),
              );
            }}
          />
        </Field>
        {passivo.bonusPericia && (
          <Field label="Dado do bônus">
            <Select
              value={passivo.bonusPericia.dado}
              onChange={(e) => {
                if (passivo.bonusPericia) {
                  aoMudar({
                    ...passivo,
                    bonusPericia: { ...passivo.bonusPericia, dado: e.target.value as Dado },
                  });
                }
              }}
            >
              {DADOS.map((d) => (
                <option key={d} value={d}>
                  +{d}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>
      {penalidades.map((pen, i) => (
        <div key={i} className="row wrapx item-estrutura-linha">
          <Field label={`Penalidade ${String(i + 1)}`}>
            <SeletorDePericia
              rotulo={`Perícia da penalidade ${String(i + 1)}`}
              valor={pen.periciaId}
              aoMudar={(periciaId) => {
                if (periciaId) {
                  aoMudar({
                    ...passivo,
                    penalidades: penalidades.map((p, j) => (j === i ? { ...p, periciaId } : p)),
                  });
                }
              }}
            />
          </Field>
          <Field label="Passos">
            <Select
              value={String(pen.passos)}
              onChange={(e) => {
                aoMudar({
                  ...passivo,
                  penalidades: penalidades.map((p, j) =>
                    j === i ? { ...p, passos: Number(e.target.value) } : p,
                  ),
                });
              }}
            >
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  −{n}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="close" size="sm" />}
            aria-label={`Tirar a penalidade ${String(i + 1)}`}
            onClick={() => {
              aoMudar({ ...passivo, penalidades: penalidades.filter((_, j) => j !== i) });
            }}
          />
        </div>
      ))}
      <Button
        size="sm"
        variant="ghost"
        icon={<Icon name="plus" size="sm" />}
        disabled={penalidades.length >= 6}
        onClick={() => {
          aoMudar({
            ...passivo,
            penalidades: [...penalidades, { periciaId: 'furtividade', passos: 1 }],
          });
        }}
      >
        Adicionar penalidade
      </Button>
    </Grupo>
  );
}

function Maldicao({
  maldicao,
  erros,
  aoMudar,
}: {
  maldicao: MaldicaoDoItem | undefined;
  erros: Erros;
  aoMudar: (maldicao: MaldicaoDoItem | undefined) => void;
}) {
  return (
    <Grupo titulo="Maldição">
      <Checkbox
        label="Item amaldiçoado"
        checked={maldicao !== undefined}
        onChange={(e) => {
          aoMudar(e.target.checked ? { gatilho: 'ao-usar', descricao: '' } : undefined);
        }}
      />
      {maldicao && (
        <>
          <div className="row wrapx item-estrutura-linha">
            <Field label="Quando pesa">
              <Select
                value={maldicao.gatilho}
                onChange={(e) => {
                  aoMudar({
                    ...maldicao,
                    gatilho: e.target.value as MaldicaoDoItem['gatilho'],
                  });
                }}
              >
                <option value="ao-usar">A cada uso</option>
                <option value="fim-da-cena">No fim da cena</option>
              </Select>
            </Field>
            <Field label="Teste para resistir">
              <SeletorDePericia
                rotulo="Teste para resistir à maldição"
                opcional
                valor={maldicao.periciaId}
                aoMudar={(periciaId) => {
                  aoMudar(periciaId ? { ...maldicao, periciaId } : sem(maldicao, 'periciaId'));
                }}
              />
            </Field>
            <Field label="DT" error={erros['maldicao.dt']}>
              <Input
                type="number"
                style={{ width: 70 }}
                value={textoDe(maldicao.dt)}
                onChange={(e) => {
                  const dt = numero(e.target.value);
                  aoMudar(dt === undefined ? sem(maldicao, 'dt') : { ...maldicao, dt });
                }}
              />
            </Field>
            <Field label="Dano em PD" error={erros['maldicao.danoPd']}>
              <Input
                type="number"
                style={{ width: 70 }}
                value={textoDe(maldicao.danoPd)}
                onChange={(e) => {
                  const danoPd = numero(e.target.value);
                  aoMudar(danoPd === undefined ? sem(maldicao, 'danoPd') : { ...maldicao, danoPd });
                }}
              />
            </Field>
          </div>
          <Field label="O que a maldição faz" error={erros['maldicao.descricao']}>
            <Textarea
              rows={2}
              maxLength={300}
              value={maldicao.descricao}
              onChange={(e) => {
                aoMudar({ ...maldicao, descricao: e.target.value });
              }}
            />
          </Field>
        </>
      )}
    </Grupo>
  );
}

/* ---------- O editor ---------- */

/** Quantas partes da estrutura o item tem, para o resumo do bloco recolhido. */
function contar(e: EstruturaDoItem): number {
  return (
    (e.acoes?.length ?? 0) +
    (e.cargas ? 1 : 0) +
    (e.passivo && Object.keys(e.passivo).length > 0 ? 1 : 0) +
    (e.maldicao ? 1 : 0)
  );
}

export function EditorDaEstrutura({
  valor,
  erros = {},
  aoMudar,
}: {
  valor: EstruturaDoItem;
  /** Os erros por campo, como o schema os dá ("acoes.0.dano", "cargas.atual"). */
  erros?: Erros;
  aoMudar: (valor: EstruturaDoItem) => void;
}) {
  const total = contar(valor);
  // Abre sozinho quando o item já tem estrutura ou quando há erro dentro dela.
  const temErro = Object.keys(erros).some((c) => /^(acoes|cargas|passivo|maldicao)\b/.test(c));
  return (
    <>
      {/* Vestido ou empunhado (Cap. 3): só 4 vestidos dão benefício ao mesmo tempo. */}
      <Checkbox
        label="Vestido (roupa, proteção, óculos): conta no limite de 4 vestidos"
        checked={itemVestido(valor)}
        onChange={(e) => {
          aoMudar({ ...valor, vestido: e.target.checked });
        }}
      />
      {/* Kit de componentes (Cap. 6): sem o kit do elemento, o ritual custa +1 PD. */}
      <Field label="Kit de componentes" error={erros['componentes']}>
        <Select
          value={valor.componentes ?? ''}
          onChange={(e) => {
            const elemento = e.target.value as ElementoDosComponentes | '';
            aoMudar(elemento ? { ...valor, componentes: elemento } : sem(valor, 'componentes'));
          }}
        >
          <option value="">Não é kit de componentes</option>
          {ELEMENTOS_DOS_COMPONENTES.map((id) => (
            <option key={id} value={id}>
              Kit de {ELEMENTOS_OP2.find((e) => e.id === id)?.nome ?? id}
            </option>
          ))}
        </Select>
      </Field>
      <details className="item-estrutura" open={total > 0 || temErro}>
        <summary className="lab">
          Ações, cargas e efeitos{total > 0 && ` (${String(total)})`}
        </summary>
        <div className="col item-estrutura-corpo">
          <Acoes
            acoes={valor.acoes ?? []}
            erros={erros}
            aoMudar={(acoes) => {
              aoMudar(acoes.length > 0 ? { ...valor, acoes } : sem(valor, 'acoes'));
            }}
          />
          <Cargas
            cargas={valor.cargas}
            erros={erros}
            aoMudar={(cargas) => {
              aoMudar(cargas ? { ...valor, cargas } : sem(valor, 'cargas'));
            }}
          />
          <Passivo
            passivo={valor.passivo ?? {}}
            erros={erros}
            aoMudar={(passivo) => {
              aoMudar({ ...valor, passivo });
            }}
          />
          <Maldicao
            maldicao={valor.maldicao}
            erros={erros}
            aoMudar={(maldicao) => {
              aoMudar(maldicao ? { ...valor, maldicao } : sem(valor, 'maldicao'));
            }}
          />
        </div>
      </details>
    </>
  );
}
