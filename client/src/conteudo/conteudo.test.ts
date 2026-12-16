import { describe, expect, it } from 'vitest';
import {
  CAMINHOS_DE_PERFIL_OP2,
  CAMINHOS_PARANORMAIS_OP2,
  ELEMENTOS_OP2,
  ITENS_AMALDICOADOS_OP2,
  OCUPACOES_OP2,
  PERFIS_INFO_OP2,
  PERICIAS_OP2,
  PODERES_PARANORMAIS_OP2,
  PRECO_DO_NEX_OP2,
  RITUAIS_OP2,
  TABELA_FALHA_CRITICA,
  TABELA_NIVEIS_OP2,
} from '@membrana/shared';
import { NOMES_DOS_ICONES } from '../ui/index.ts';
import { SECOES, TEXTO_DE_BUSCA } from './index.ts';
import { combina, lerSecao, normalizar, slug } from './markdown.ts';

const secao = (id: string) => {
  const s = SECOES.find((x) => x.id === id);
  if (!s) throw new Error(`sem a seção ${id}`);
  return s;
};
const titulos = (id: string) => secao(id).entradas.map((e) => e.titulo);

describe('leitor de Markdown', () => {
  const fonte = `<!-- comentário -->
# Itens

icone: key
ordem: 4

Abertura com **negrito**.

## Lanterna tática

categoria: Luz
resumo: 1 espaço
selo: Comum
etiquetas: 1 espaço; Percepção sem penalidade

Primeiro parágrafo
continua aqui.

- um
- dois

| d8 | Resultado |
| --- | --- |
| 1 | Vexame |

## Corda
`;

  it('lê título, metadados, parágrafos, listas e tabelas', () => {
    const s = lerSecao('itens', fonte);
    expect(s).toMatchObject({ id: 'itens', titulo: 'Itens', icone: 'key', ordem: 4 });
    expect(s.intro).toEqual([{ tipo: 'p', texto: 'Abertura com **negrito**.' }]);
    expect(s.entradas[0]).toEqual({
      id: 'itens/lanterna-tatica',
      titulo: 'Lanterna tática',
      categoria: 'Luz',
      resumo: '1 espaço',
      selo: 'Comum',
      etiquetas: ['1 espaço', 'Percepção sem penalidade'],
      blocos: [
        { tipo: 'p', texto: 'Primeiro parágrafo continua aqui.' },
        { tipo: 'lista', itens: ['um', 'dois'] },
        { tipo: 'tabela', cabecalho: ['d8', 'Resultado'], linhas: [['1', 'Vexame']] },
      ],
    });
    expect(s.entradas[1]).toMatchObject({ titulo: 'Corda', categoria: '', selo: null });
  });

  it('recusa arquivo sem título e entrada repetida', () => {
    expect(() => lerSecao('x', 'texto solto')).toThrow(/falta o título/);
    expect(() => lerSecao('x', '# X\n\n## A\n\n## A\n')).toThrow(/duas vezes/);
  });

  it('a busca ignora acento e maiúscula e pede todas as palavras', () => {
    expect(slug('Perícia de Ação!')).toBe('pericia-de-acao');
    expect(normalizar('PERCEPÇÃO')).toBe('percepcao');
    expect(combina('lanterna tatica luz', 'Tática  LANTERNA')).toBe(true);
    expect(combina('lanterna tatica luz', 'lanterna uv')).toBe(false);
    expect(combina('qualquer coisa', '   ')).toBe(true);
  });
});

describe('conteúdo do Arquivo', () => {
  it('tem as nove seções, em ordem, com ícones que existem (os itens foram para o Escudo)', () => {
    expect(SECOES.map((s) => s.titulo)).toEqual([
      'Como jogar',
      'Como mestrar',
      'Testes e dados',
      'Perfis e habilidades',
      'As 20 perícias',
      'Evolução e Outro Lado',
      'Ameaças',
      'Falha crítica',
      'Regras da casa',
    ]);
    for (const s of SECOES) {
      expect(NOMES_DOS_ICONES).toContain(s.icone);
      expect(s.entradas.length).toBeGreaterThan(0);
      for (const e of s.entradas) expect(e.blocos.length, e.id).toBeGreaterThan(0);
    }
  });

  it('os primeiros passos: uma trilha para quem joga e outra para quem mestra, do zero', () => {
    // Cada entrada é um passo: o que é no jogo e onde fica no Membrana.
    expect(titulos('como-jogar')).toEqual([
      'O que é RPG',
      'Entrar num caso',
      'Criar o personagem',
      'A ficha',
      'Fazer um teste',
      'PV e PD',
      'Na mesa',
      'Investigar',
      'Pistas',
      'Combate',
      'Se der errado',
    ]);
    expect(titulos('como-mestrar')).toEqual([
      'O papel do mestre',
      'Segurança da mesa',
      'Abrir um caso e convidar',
      'Preparar a missão',
      'O Escudo',
      'Montar a cena',
      'Conduzir a investigação',
      'Pedir testes',
      'Pistas e relógios',
      'Combate',
      'Atalhos da mesa',
    ]);
    // O app também ensina: toda entrada diz onde aquilo fica no Membrana.
    for (const id of ['como-jogar', 'como-mestrar']) {
      for (const e of secao(id).entradas) {
        expect(TEXTO_DE_BUSCA.get(e), e.id).toContain('no membrana');
      }
    }
  });

  it('as perícias, os perfis, as ocupações e a falha crítica batem com as regras do shared', () => {
    expect(titulos('pericias')).toEqual(PERICIAS_OP2.map((p) => p.nome));
    expect(titulos('perfis-e-habilidades')).toEqual([
      ...PERFIS_INFO_OP2.map((p) => p.nome),
      ...OCUPACOES_OP2.map((o) => o.nome),
    ]);
    expect(titulos('falha-critica')).toEqual(TABELA_FALHA_CRITICA.map((l) => l.nome));
  });

  it('Evolução e Outro Lado segue o livro (Cap. 5 e 6) e os dados do shared', () => {
    expect(titulos('evolucao-e-outro-lado')).toEqual([
      'Experiência',
      'Subir de nível',
      'Caminhos do Executor',
      'Caminhos do Analista',
      'Caminhos do Vigilante',
      'Transcender e NEX',
      'Caminhos paranormais',
      'Os elementos',
      'Afinidade',
      'Poderes paranormais',
      'Criar poderes novos',
      'Regras de rituais',
      'Rituais de Conhecimento',
      'Rituais de Energia',
      'Rituais de Morte',
      'Rituais de Sangue',
      'Rituais de Medo e de qualquer elemento',
      'Itens amaldiçoados',
    ]);
    const entrada = (titulo: string) => {
      const e = secao('evolucao-e-outro-lado').entradas.find((x) => x.titulo === titulo);
      if (!e) throw new Error(`sem a entrada ${titulo}`);
      return e;
    };
    const tabela = (titulo: string) => {
      const t = entrada(titulo).blocos.find((b) => b.tipo === 'tabela');
      if (t?.tipo !== 'tabela') throw new Error(`sem tabela em ${titulo}`);
      return t;
    };
    const texto = (titulo: string) => TEXTO_DE_BUSCA.get(entrada(titulo)) ?? '';
    const tem = (titulo: string, nome: string) => {
      expect(texto(titulo), `${titulo}: ${nome}`).toContain(normalizar(nome));
    };

    // A tabela de limites é a do shared, linha por linha.
    expect(tabela('Subir de nível').linhas).toEqual(
      TABELA_NIVEIS_OP2.map((n) => [
        String(n.nivel),
        n.xpParaSubir === null ? '—' : String(n.xpParaSubir),
        n.periciaMaxima,
        n.atributoMaximo,
      ]),
    );
    for (const c of CAMINHOS_DE_PERFIL_OP2) {
      const perfil = PERFIS_INFO_OP2.find((p) => p.id === c.perfil)?.nome ?? '';
      tem(`Caminhos do ${perfil}`, c.nome);
      for (const h of c.habilidades) tem(`Caminhos do ${perfil}`, h.nome);
    }
    for (const c of CAMINHOS_PARANORMAIS_OP2) {
      tem('Caminhos paranormais', c.nome);
      for (const p of c.passos) tem('Caminhos paranormais', p.nome);
    }
    for (const p of PRECO_DO_NEX_OP2) tem('Transcender e NEX', p.efeito);
    expect(tabela('Os elementos').linhas.map((l) => l[0])).toEqual(
      ELEMENTOS_OP2.map((e) => e.nome),
    );
    for (const p of PODERES_PARANORMAIS_OP2) tem('Poderes paranormais', p.nome);
    const nomeDoElemento = (id: string) => ELEMENTOS_OP2.find((e) => e.id === id)?.nome ?? '';
    for (const r of RITUAIS_OP2) {
      const onde =
        r.elemento === 'medo' || r.elemento === 'qualquer'
          ? 'Rituais de Medo e de qualquer elemento'
          : `Rituais de ${nomeDoElemento(r.elemento)}`;
      tem(onde, r.nome);
      tem(onde, r.uso);
    }
    for (const i of ITENS_AMALDICOADOS_OP2) tem('Itens amaldiçoados', i.nome);

    // Nada da versão antiga, que não está no livro.
    const tudo = secao('evolucao-e-outro-lado')
      .entradas.map((e) => TEXTO_DE_BUSCA.get(e))
      .join(' ');
    for (const velho of [
      'corpo de ferro',
      'mente fria',
      'trilha do',
      'hemofagia',
      'oculos de sigilos',
      '1 xp por sessao',
    ]) {
      expect(tudo).not.toContain(velho);
    }
  });

  it('Ameaças segue o livro (Cap. 8): fichas, pessoas e perigos', () => {
    expect(titulos('ameacas')).toEqual([
      'Como ler uma ficha',
      'Patamares de ameaça',
      'Zumbi de sangue',
      'Zumbi de sangue bestial',
      'Aberração de carne',
      'Esqueleto de lodo',
      'Aracnasita',
      'Enraizado',
      'Parasita de culpa',
      'Rastejador sombrio',
      'Silhueta',
      'Regra do caos',
      'Perturbado de energia',
      'Anárquico',
      'Tempestuoso',
      'Pessoas e animais',
      'NPCs sem ficha',
      'Perigos e armadilhas comuns',
      'Perigos paranormais',
    ]);
    const entrada = (titulo: string) => {
      const e = secao('ameacas').entradas.find((x) => x.titulo === titulo);
      if (!e) throw new Error(`sem a entrada ${titulo}`);
      return e;
    };
    const tabela = (titulo: string) => {
      const t = entrada(titulo).blocos.find((b) => b.tipo === 'tabela');
      if (t?.tipo !== 'tabela') throw new Error(`sem tabela em ${titulo}`);
      return t;
    };
    const tem = (titulo: string, trecho: string) => {
      expect(TEXTO_DE_BUSCA.get(entrada(titulo)), `${titulo}: ${trecho}`).toContain(
        normalizar(trecho),
      );
    };

    // Fraqueza é dano dobrado depois da proteção; metade e dobro se cancelam.
    tem('Como ler uma ficha', 'depois de tirar a proteção');
    tem('Como ler uma ficha', 'metade e dobro se cancelam');
    // As habilidades das criaturas, como o livro escreve.
    tem('Zumbi de sangue', 'Fome de sangue');
    tem('Zumbi de sangue', 'Não sente dor');
    tem('Zumbi de sangue bestial', 'pelo menos 4 quadrados em linha reta');
    tem('Zumbi de sangue bestial', 'ataca dois alvos ao seu lado');
    tem('Aberração de carne', 'Mudança (metade dos PV)');
    tem('Aracnasita', 'o alvo está Surpreendido');
    tem('Enraizado', 'a menos que o dano seja de Energia ou fogo');
    tem('Parasita de culpa', 'recupera a mesma quantidade em PV');
    tem('Rastejador sombrio', 'olhado para trás (Percepção DT 7)');
    tem('Silhueta', 'esquece o próprio nome');
    tem('Anárquico', 'transforma um dado dele em 1');
    tem('Anárquico', 'choque, Vigor DT 7 ou Paralisado');
    tem('Tempestuoso', 'ataques à distância contra ele têm −1 passo');
    tem('Tempestuoso', 'só causam metade do dano');
    // Pessoas e animais: uma linha por ficha, com os especiais.
    expect(tabela('Pessoas e animais').linhas.map((l) => l[0])).toEqual([
      'Cultista',
      'Bandido, segurança',
      'Policial',
      'Mercenário',
      'Líder de seita',
      'Cão de guarda',
      'Enxame de ratos',
    ]);
    for (const especial of ['Fanático', 'Chama reforços', 'Manda parar', 'Tático', 'Faro']) {
      tem('Pessoas e animais', especial);
    }
    // Armadilhas com as DT do livro.
    expect(tabela('Perigos e armadilhas comuns').linhas.map((l) => [l[0], l[1]])).toEqual([
      ['Piso falso', 'Percepção DT 8'],
      ['Arame com sino', 'Percepção DT 8'],
      ['Porta eletrificada', 'Tecnologia ou Percepção DT 8'],
      ['Gás num cômodo fechado', 'Percepção DT 10 (cheiro)'],
      ['Armadilha de urso', 'Percepção DT 8'],
    ]);
    tem('Perigos e armadilhas comuns', 'Vigor DT 10 por rodada');
    expect(tabela('Perigos paranormais').linhas.map((l) => [l[0], l[1], l[2]])).toEqual([
      ['Sala que sangra', 'Sangue', 'Automático'],
      ['Névoa do tempo', 'Morte', 'Ocultismo DT 8'],
      ['Texto que lê você', 'Conhecimento', 'Ocultismo DT 10'],
      ['Aparelhos possuídos', 'Energia', 'Tecnologia DT 8'],
      ['Lugar onde algo morreu mal', 'Qualquer', 'Intuição DT 7'],
    ]);

    // Nada da versão antiga, que não está no livro.
    const tudo = secao('ameacas')
      .entradas.map((e) => TEXTO_DE_BUSCA.get(e))
      .join(' ');
    for (const velho of [
      'ignora protecao',
      '+d4 extra',
      'mudanca (0 pv)',
      'avancam em furia',
      'corpo em chamas',
      'onda de choque',
      'revela um segredo',
      'descargas',
      'percepcao dt 7 nota',
    ]) {
      expect(tudo).not.toContain(velho);
    }
  });

  it('os textos do Cap. 4: situações comuns e a DT do colapso que zera', () => {
    const textoDaSecao = (id: string) =>
      secao(id)
        .entradas.map((e) => TEXTO_DE_BUSCA.get(e))
        .join(' ');
    const testes = textoDaSecao('testes-e-dados');
    for (const trecho of [
      'flanquear',
      '+1 passo em luta',
      'escuridao parcial',
      '−1 passo em ataques e percepcao visual',
      'escuridao total',
      '−2 passos',
      'so contra quem fez barulho',
      'posicao elevada',
      'contra quem esta embaixo',
    ]) {
      expect(testes, trecho).toContain(trecho);
    }
    const casa = textoDaSecao('regras-da-casa');
    expect(casa).toContain('+3 por teste ja feito');
    expect(casa).toContain('a dt zera');
    expect(casa).not.toContain('no mesmo caso');
  });

  it('a busca do Arquivo não acha mais item: os itens ficam no Escudo do mestre', () => {
    const achados = [...TEXTO_DE_BUSCA].filter(([, t]) => combina(t, 'jaqueta de couro'));
    expect(achados).toEqual([]);
  });
});
