// Mesa ao vivo: o contrato único entre cliente e servidor (aba Arquitetura técnica, "Comandos e
// eventos"). O cliente manda um comando (`cmd`) e recebe a resposta pelo ack; o servidor valida,
// aplica e manda os eventos (`evt`) a cada pessoa da sala, filtrados pelo que ela pode ver.
// Comando novo? Entra aqui, no `esquemaComando`; o servidor recusa o que não estiver no contrato.
import { z } from 'zod';
import type { Papel } from '../permissoes.ts';
import { MAPAS_PRONTOS, NPCS_PRONTOS, PISTAS_PRONTAS, PROPS_PRONTOS } from '../mesa/prontos.ts';
import { IDS_AMBIENTES_PRONTOS, type IdDeAmbientePronto } from '../mesa/trilha.ts';
import type { ItemDaFicha, PerfilOp2 } from './ficha-op2.ts';
import type {
  ConfigDaTranca,
  EstadoDaTranca,
  EstadoDoDesafio,
  EstadoDoDesafioSimples,
  FacesDaTranca,
} from '../regras/op2/desafios.ts';
import { IDS_DAS_PERICIAS_OP2, type PericiaOp2 } from '../regras/op2/pericias.ts';
import type { EfeitoDaVida, EstadoDeSaude, MarcasDeMorte } from '../regras/op2/vida.ts';
import type {
  DuracoesDasCondicoes,
  PenalidadeDeCondicao,
} from '../regras/op2/condicoes-no-combate.ts';
import type { TipoDeAcaoDoItem } from './itens.ts';
import type { Dado } from '../regras/dados.ts';
import type { ElementoOp2 } from '../regras/op2/paranormal.ts';
import type { FimDoRitual } from '../regras/op2/rituais-ativos.ts';
import type {
  ArmaOp2,
  BonusDoGolpe,
  CalculoMostrado,
  ReacaoOp2,
  RolagemDoAtaque,
} from '../regras/op2/ataque.ts';
import { esquemaFichaDeAmeaca, type FichaDeAmeaca } from './escudo.ts';
import {
  esquemaDadosInformados,
  esquemaPedidoDeTeste,
  esquemaTesteInformado,
  type DadosInformados,
  type RegistroDeTeste,
} from './teste-op2.ts';

/** O maior lado de um mapa depois do upload é 4096 px; a folga cobre token na borda. */
export const LIMITE_DO_MAPA = 8192;
/** Token de 1×1 a 3×3 células nos atalhos rápidos; manual vai de 0,25 a 10. */
export const TAMANHOS_DE_TOKEN = [1, 2, 3] as const;
export const TAMANHO_MIN_TOKEN = 0.25;
export const TAMANHO_MAX_TOKEN = 10;
/** Arquivo enviado pela rota de uploads: o hash do conteúdo, em WebP. */
export const NOME_DE_ARQUIVO = /^[0-9a-f]{64}\.webp$/;

const id = z.string().trim().min(1).max(40);
const coordenada = z
  .number({ error: 'A posição precisa ser um número.' })
  .min(0, { error: 'A posição não pode ser negativa.' })
  .max(LIMITE_DO_MAPA, { error: 'A posição está fora do mapa.' });

// A arte pronta do app (props, modelos de NPC, pistas e mapas) vem com o client; o servidor só guarda o id.
export type IdDePropPronto = (typeof PROPS_PRONTOS)[number]['id'];
export type IdDeNpcPronto = (typeof NPCS_PRONTOS)[number]['id'];
export type IdDePistaPronta = (typeof PISTAS_PRONTAS)[number]['id'];
export type IdDeMapaPronto = (typeof MAPAS_PRONTOS)[number]['id'];
const IDS_DE_PROPS: ReadonlySet<string> = new Set(PROPS_PRONTOS.map((p) => p.id));
const IDS_DE_NPCS: ReadonlySet<string> = new Set(NPCS_PRONTOS.map((n) => n.id));
const IDS_DE_PISTAS: ReadonlySet<string> = new Set(PISTAS_PRONTAS.map((p) => p.id));
const IDS_DE_MAPAS: ReadonlySet<string> = new Set(MAPAS_PRONTOS.map((m) => m.id));
export const ehPropPronto = (imagem: string): imagem is IdDePropPronto => IDS_DE_PROPS.has(imagem);
export const ehNpcPronto = (imagem: string): imagem is IdDeNpcPronto => IDS_DE_NPCS.has(imagem);
export const ehPistaPronta = (imagem: string): imagem is IdDePistaPronta =>
  IDS_DE_PISTAS.has(imagem);
export const ehMapaPronto = (imagem: string): imagem is IdDeMapaPronto => IDS_DE_MAPAS.has(imagem);
/** Arte que vem com o app (não é um arquivo enviado). */
export const ehImagemPronta = (imagem: string) =>
  ehPropPronto(imagem) || ehNpcPronto(imagem) || ehPistaPronta(imagem) || ehMapaPronto(imagem);
/** A imagem de um token: uma enviada ou um modelo de NPC (RF-19). */
const imagemDeToken = z.string().refine((v) => ehNpcPronto(v) || NOME_DE_ARQUIVO.test(v), {
  error: 'Use uma imagem enviada pelo app ou um modelo de NPC.',
});
/** A imagem de um prop: um dos prontos ou uma enviada pelo mestre. */
const imagemDeProp = z.string().refine((v) => ehPropPronto(v) || NOME_DE_ARQUIVO.test(v), {
  error: 'Use um prop pronto ou uma imagem enviada pelo app.',
});
/** A imagem de uma pista: uma das ilustrações genéricas ou uma foto enviada pelo mestre. */
const imagemDePista = z.string().refine((v) => ehPistaPronta(v) || NOME_DE_ARQUIVO.test(v), {
  error: 'Use uma pista pronta ou uma imagem enviada pelo app.',
});
const tamanhoDeToken = z
  .number({ error: 'O tamanho precisa ser um número.' })
  .min(TAMANHO_MIN_TOKEN, { error: 'O tamanho vai de 0,25 a 10 células.' })
  .max(TAMANHO_MAX_TOKEN, { error: 'O tamanho vai de 0,25 a 10 células.' });
const nomeCurto = z
  .string()
  .trim()
  .min(1, { error: 'Dê um nome.' })
  .max(60, { error: 'No máximo 60 caracteres.' });
const textoLongo = z.string().max(5000, { error: 'No máximo 5000 caracteres.' });

export const esquemaPonto = z.object({ x: coordenada, y: coordenada }).strict();
export type Ponto = z.infer<typeof esquemaPonto>;

/* ---------- Molde de área (issue 238) ---------- */

/** Até onde um molde vai, em quadrados: o maior alcance de tiro (longo, 60). */
export const MAXIMO_DO_MOLDE = 60;
const quadradosDoMolde = z
  .number()
  .positive({ error: 'O tamanho do molde precisa ser maior que zero.' })
  .max(MAXIMO_DO_MOLDE, { error: `O molde vai até ${String(MAXIMO_DO_MOLDE)} quadrados.` });
const direcaoDoMolde = z
  .number()
  .min(-Math.PI * 2)
  .max(Math.PI * 2);

/**
 * A forma de uma área de efeito no mapa, em pixels do mapa (o ponto) e quadrados (o tamanho).
 * Círculo: raio em volta de um ponto (explosivos: 3 quadrados). Cone: de um ponto para uma direção,
 * com ANGULO_DO_CONE de abertura (o livro só dá o comprimento). Só as duas formas que o livro traz.
 */
export const esquemaMoldeDeArea = z.discriminatedUnion('forma', [
  z.object({ forma: z.literal('circulo'), centro: esquemaPonto, raio: quadradosDoMolde }).strict(),
  z
    .object({
      forma: z.literal('cone'),
      origem: esquemaPonto,
      direcao: direcaoDoMolde,
      comprimento: quadradosDoMolde,
    })
    .strict(),
]);
export type MoldeDeArea = z.infer<typeof esquemaMoldeDeArea>;

/* ---------- Breu ---------- */

export const esquemaFormaDoBreu = z.discriminatedUnion(
  'tipo',
  [
    z
      .object({
        tipo: z.literal('retangulo'),
        x: coordenada,
        y: coordenada,
        largura: z.number().gt(0).max(LIMITE_DO_MAPA),
        altura: z.number().gt(0).max(LIMITE_DO_MAPA),
      })
      .strict(),
    z
      .object({
        tipo: z.literal('poligono'),
        pontos: z
          .array(esquemaPonto)
          .min(3, { error: 'Um polígono tem pelo menos 3 pontos.' })
          .max(200, { error: 'No máximo 200 pontos.' }),
      })
      .strict(),
  ],
  { error: 'Desenhe um retângulo ou um polígono.' },
);
export type FormaDoBreu = z.infer<typeof esquemaFormaDoBreu>;

/* ---------- Comandos (cliente → servidor) ---------- */

const comando = <T extends string, S extends z.ZodRawShape>(type: T, campos: S) =>
  z.object({ type: z.literal(type), ...campos }).strict();

/** Pelo menos um campo além de `type` e do id: um update vazio não faz sentido. */
const algumCampo = (chaveDoId: string) => (c: Record<string, unknown>) =>
  Object.keys(c).some((k) => k !== 'type' && k !== chaveDoId && c[k] !== undefined);
const NADA_PARA_MUDAR = { error: 'Diga o que mudar.' };

// Tokens: `x` e `y` são o centro do token, em pixels do mapa.
const tokenMove = comando('token.move', { tokenId: id, x: coordenada, y: coordenada });
const tokenDrag = comando('token.drag', { tokenId: id, x: coordenada, y: coordenada });
const tokenCreate = comando('token.create', {
  nome: nomeCurto,
  imagem: imagemDeToken.nullable().optional(),
  x: coordenada,
  y: coordenada,
  tamanho: tamanhoDeToken.optional(),
  oculto: z.boolean().optional(),
  /** O token de um personagem do caso; sem ele, é um NPC. */
  personagemId: id.nullable().optional(),
});
const tokenUpdate = comando('token.update', {
  tokenId: id,
  nome: nomeCurto.optional(),
  imagem: imagemDeToken.nullable().optional(),
  tamanho: tamanhoDeToken.optional(),
  oculto: z.boolean().optional(),
}).refine(algumCampo('tokenId'), NADA_PARA_MUDAR);
const tokenDelete = comando('token.delete', { tokenId: id });
/** "Trazer o grupo": os tokens dos personagens do grupo vão para perto deste ponto (os que faltam no mapa entram). */
const tokenGather = comando('token.gather', { x: coordenada, y: coordenada });

// Props: imagens sobre o mapa. `tamanho` em células, `rotacao` em graus.
const tamanhoDeProp = z.number().gt(0).max(20, { error: 'No máximo 20 células.' });
const rotacao = z.number().min(0).lt(360, { error: 'A rotação vai de 0 a 359 graus.' });
const propCreate = comando('prop.create', {
  imagem: imagemDeProp,
  x: coordenada,
  y: coordenada,
  tamanho: tamanhoDeProp.optional(),
  rotacao: rotacao.optional(),
});
const propUpdate = comando('prop.update', {
  propId: id,
  x: coordenada.optional(),
  y: coordenada.optional(),
  tamanho: tamanhoDeProp.optional(),
  rotacao: rotacao.optional(),
  travado: z.boolean().optional(),
  /** A camada: maior fica por cima. Negativa vale ("Enviar para trás", issue 244). */
  ordem: z.int().min(-10_000).max(10_000).optional(),
}).refine(algumCampo('propId'), NADA_PARA_MUDAR);
const propDelete = comando('prop.delete', { propId: id });
/** Posição do prop durante o arrasto do mestre: não grava (como o token). */
const propDrag = comando('prop.drag', { propId: id, x: coordenada, y: coordenada });

// Breu: cobrir e revelar empilham formas; a última que contém o ponto decide.
const darknessAdd = comando('darkness.add', { forma: esquemaFormaDoBreu });
const darknessReveal = comando('darkness.reveal', { forma: esquemaFormaDoBreu });
const darknessRemove = comando('darkness.remove', {
  /** Uma forma só, ou `tudo` para limpar o breu inteiro. */
  formaId: id.optional(),
  tudo: z.literal(true).optional(),
}).refine((c) => (c.formaId === undefined) !== (c.tudo === undefined), {
  error: 'Diga qual área remover, ou remova tudo.',
});

// Névoa da Membrana: só visual, sobre o palco de todos. Não esconde nada nem barra movimento.
/** O nível vai de 0 (sem névoa) a 100 (a Membrana quase rasgando). */
export const NIVEL_MAXIMO_DA_NEVOA = 100;
const nivelDaNevoa = z
  .int({ error: 'O nível da névoa é um número inteiro.' })
  .min(0, { error: 'O nível da névoa vai de 0 a 100.' })
  .max(NIVEL_MAXIMO_DA_NEVOA, { error: 'O nível da névoa vai de 0 a 100.' });
/** A névoa da cena inteira. */
const mistSet = comando('mist.set', { nivel: nivelDaNevoa });
/** Névoa por área: o mestre desenha onde ela está (retângulo ou polígono, como o breu). */
const nivelDaArea = nivelDaNevoa.refine((n) => n > 0, {
  error: 'Uma área de névoa precisa de algum nível: para tirar, apague a área.',
});
const mistAddArea = comando('mist.addArea', { forma: esquemaFormaDoBreu, nivel: nivelDaArea });
const mistUpdateArea = comando('mist.updateArea', { areaId: id, nivel: nivelDaArea });

/** Moldes de área no mapa (issue 238): qualquer um põe; tira quem pôs ou o mestre. */
const templatePlace = comando('template.place', {
  molde: esquemaMoldeDeArea,
  nome: nomeCurto.optional(),
});
const templateUpdate = comando('template.update', { moldeId: id, molde: esquemaMoldeDeArea });
/** Sem o id, o mestre limpa todos. */
const templateRemove = comando('template.remove', { moldeId: id.optional() });
const mistRemoveArea = comando('mist.removeArea', {
  /** Uma área só, ou `tudo` para limpar todas as áreas do mapa. */
  areaId: id.optional(),
  tudo: z.literal(true).optional(),
}).refine((c) => (c.areaId === undefined) !== (c.tudo === undefined), {
  error: 'Diga qual área da névoa apagar, ou apague todas.',
});

const mapActivate = comando('map.activate', { mapaId: id });

/** Opacidade padrão da grade (0 a 100%). */
export const OPACIDADE_PADRAO_DA_GRADE = 20;

/** Ajuste da grade do mapa ativo: lado da célula, deslocamento em pixels e opacidade (0 a 100%). */
export const esquemaGrade = z
  .object({
    celula: z
      .number({ error: 'O tamanho da célula precisa ser um número.' })
      .min(10, { error: 'A célula vai de 10 a 500 px.' })
      .max(500, { error: 'A célula vai de 10 a 500 px.' }),
    deslocamentoX: z.number().min(0).max(500, { error: 'O deslocamento vai de 0 a 500 px.' }),
    deslocamentoY: z.number().min(0).max(500, { error: 'O deslocamento vai de 0 a 500 px.' }),
    opacidade: z
      .number({ error: 'A opacidade precisa ser um número.' })
      .int({ error: 'A opacidade é um número inteiro.' })
      .min(0, { error: 'A opacidade vai de 0 a 100%.' })
      .max(100, { error: 'A opacidade vai de 0 a 100%.' })
      .optional(),
  })
  .strict();
const mapGrid = comando('map.grid', { grade: esquemaGrade });

/** Tipos de cena (#229): tática, com grade, ou de exploração/fachada, sem grade. */
export const TIPOS_DE_CENA = ['tatico', 'exploracao'] as const;
export type TipoDeCena = (typeof TIPOS_DE_CENA)[number];
export const esquemaTipoDeCena = z.enum(TIPOS_DE_CENA, {
  error: 'Escolha mapa tático ou cena de exploração.',
});

/** O mestre renomeou, mudou o clima ou trocou o tipo da cena na mesa (rota PATCH do mapa). */
const mapUpdate = comando('map.update', {
  nome: nomeCurto.optional(),
  tipo: esquemaTipoDeCena.optional(),
  paiNome: nomeCurto.nullable().optional(),
  ambiente: z.enum(IDS_AMBIENTES_PRONTOS).nullable().optional(),
});

const roomCreate = comando('room.create', {
  nome: nomeCurto,
  area: z
    .array(esquemaPonto)
    .min(3, { error: 'Uma sala precisa de pelo menos 3 pontos.' })
    .max(200, { error: 'No máximo 200 pontos.' }),
  notasMestre: textoLongo.optional(),
});
const roomUpdate = comando('room.update', {
  salaId: id,
  nome: nomeCurto.optional(),
  notasMestre: textoLongo.optional(),
  area: z
    .array(esquemaPonto)
    .min(3, { error: 'Uma sala precisa de pelo menos 3 pontos.' })
    .max(200, { error: 'No máximo 200 pontos.' })
    .optional(),
}).refine(algumCampo('salaId'), NADA_PARA_MUDAR);
const roomDelete = comando('room.delete', { salaId: id });

/**
 * Perícia disponível no ponto. A DT não fica aqui: cada informação tem a sua (#193). Oculta, só o
 * mestre sabe que ela existe: o jogador não vê o teste nem as informações dela até o mestre revelar.
 */
export const esquemaPericiaDoPoi = z
  .object({
    periciaId: z.string().trim().min(1).max(40),
    oculta: z.boolean().optional(),
  })
  .strict();
/** Uma informação do ponto: sai só pela sua perícia, a partir da sua DT (`nivel`). */
export const esquemaInformacaoDoPoi = z
  .object({
    id: z.string().trim().min(1).max(40),
    periciaId: z.string().trim().min(1).max(40),
    nivel: z.int().min(1).max(30),
    texto: textoLongo,
    descoberta: z.boolean().optional(),
  })
  .strict();
export const esquemaConfigDaTranca = z
  .object({
    dados: z
      .object({
        quantidade: z.int().min(1).max(6),
        faces: z.union([z.literal(4), z.literal(6), z.literal(8), z.literal(10), z.literal(12)]),
      })
      .strict(),
    tentativasMaximas: z.int().min(1).max(30),
    arrombar: z
      .object({
        dt: z.int().min(1).max(30),
        pa: z.int().min(1).max(100),
      })
      .strict(),
  })
  .strict();

export const esquemaDesafioDoPoi = z
  .union([
    z
      .object({
        tipo: z.literal('tranca'),
        descricao: textoLongo.optional(),
        tranca: esquemaConfigDaTranca,
        /** Escondido dos jogadores até o mestre revelar. */
        oculto: z.boolean().optional(),
      })
      .strict(),
    z
      .object({
        tipo: nomeCurto.refine((t) => t !== 'tranca', {
          error: 'Use a configuração de tranca para desafios do tipo tranca.',
        }),
        descricao: textoLongo,
        dt: z.int().min(1).max(30).optional(),
        /** Escondido dos jogadores até o mestre revelar. */
        oculto: z.boolean().optional(),
      })
      .strict(),
  ])
  .nullable();

const poiCreate = comando('poi.create', {
  salaId: id.nullable().optional(),
  numero: z.int().min(1).max(999).optional(),
  nome: nomeCurto,
  descricao: textoLongo.optional(),
  x: coordenada,
  y: coordenada,
  pericias: z.array(esquemaPericiaDoPoi).max(20).optional(),
  informacoes: z.array(esquemaInformacaoDoPoi).max(30).optional(),
  desafio: esquemaDesafioDoPoi.optional(),
  contextoMestre: textoLongo.optional(),
  destinoMapaId: id.nullable().optional(),
  oculto: z.boolean().optional(),
  /** Prende o ponto a um token de NPC: ele anda com o token. */
  tokenId: id.optional(),
});
const poiUpdate = comando('poi.update', {
  poiId: id,
  salaId: id.nullable().optional(),
  numero: z.int().min(1).max(999).optional(),
  nome: nomeCurto.optional(),
  descricao: textoLongo.optional(),
  x: coordenada.optional(),
  y: coordenada.optional(),
  pericias: z.array(esquemaPericiaDoPoi).max(20).optional(),
  informacoes: z.array(esquemaInformacaoDoPoi).max(30).optional(),
  desafio: esquemaDesafioDoPoi.optional(),
  contextoMestre: textoLongo.optional(),
  destinoMapaId: id.nullable().optional(),
  oculto: z.boolean().optional(),
}).refine(algumCampo('poiId'), NADA_PARA_MUDAR);
const poiDelete = comando('poi.delete', { poiId: id });

/* ---------- Passagens entre cenas (#230) ---------- */

/** O desenho da passagem no mapa. */
export const ICONES_DE_PASSAGEM = [
  'porta',
  'escada',
  'elevador',
  'entrada',
  'saida',
  'passagem',
] as const;
export type IconeDaPassagem = (typeof ICONES_DE_PASSAGEM)[number];
/** Quem pode atravessar: só o mestre, o jogador pede ao mestre, ou qualquer um. */
export const ACESSOS_DE_PASSAGEM = ['mestre', 'pedir', 'livre'] as const;
export type AcessoDaPassagem = (typeof ACESSOS_DE_PASSAGEM)[number];
const esquemaIconeDaPassagem = z.enum(ICONES_DE_PASSAGEM, {
  error: 'Escolha um dos ícones de passagem.',
});
const esquemaAcessoDaPassagem = z.enum(ACESSOS_DE_PASSAGEM, {
  error: 'Escolha quem pode usar a passagem.',
});

/** A área clicável de uma passagem desenhada (uma fachada, a porta de uma casa). */
const areaDaPassagem = z
  .array(esquemaPonto)
  .min(3, { error: 'Uma área precisa de pelo menos 3 pontos.' })
  .max(200, { error: 'No máximo 200 pontos.' });

const portalCreate = comando('portal.create', {
  destinoMapaId: id,
  rotulo: nomeCurto,
  icone: esquemaIconeDaPassagem.optional(),
  /** Passagem de ponto: onde ela fica. */
  x: coordenada.optional(),
  y: coordenada.optional(),
  /** Passagem de área: o polígono (o centro é calculado). */
  area: areaDaPassagem.optional(),
  acesso: esquemaAcessoDaPassagem.optional(),
  oculto: z.boolean().optional(),
  trazerGrupo: z.boolean().optional(),
  /** A passagem começa trancada: o jogador destranca ou arromba (a senha é sorteada). */
  tranca: esquemaConfigDaTranca.optional(),
  /** Cria também, na cena de destino, a passagem que volta para cá. */
  criarVolta: z.boolean().optional(),
}).refine((c) => (c.area === undefined) !== (c.x === undefined || c.y === undefined), {
  error: 'Diga onde fica a passagem: um ponto ou uma área.',
});
const portalUpdate = comando('portal.update', {
  passagemId: id,
  destinoMapaId: id.optional(),
  rotulo: nomeCurto.optional(),
  icone: esquemaIconeDaPassagem.optional(),
  x: coordenada.optional(),
  y: coordenada.optional(),
  /** Redesenha a área (só na passagem de área). */
  area: areaDaPassagem.optional(),
  /** Onde o grupo aparece na cena de destino; nulo volta ao padrão. */
  chegada: esquemaPonto.nullable().optional(),
  acesso: esquemaAcessoDaPassagem.optional(),
  oculto: z.boolean().optional(),
  trazerGrupo: z.boolean().optional(),
  /** Tranca a passagem (com senha nova) ou, com `null`, tira a tranca. */
  tranca: esquemaConfigDaTranca.nullable().optional(),
}).refine(algumCampo('passagemId'), NADA_PARA_MUDAR);
const portalDelete = comando('portal.delete', { passagemId: id });
/** Atravessar: a cena de destino vai para a mesa (e o grupo junto, se a passagem trouxer). */
const portalEnter = comando('portal.enter', { passagemId: id });
/** O jogador pede ao mestre para atravessar (passagem em que o jogador pede). */
const portalRequest = comando('portal.request', { passagemId: id });
/** O mestre responde ao pedido: aceitar atravessa com o grupo; recusar avisa só quem pediu. */
const portalResolveRequest = comando('portal.resolveRequest', {
  pedidoId: id,
  aceitar: z.boolean(),
});
/** O mestre mexe na tranca da passagem: senha nova, abrir com a chave ou reiniciar. */
const portalLock = comando('portal.lock', {
  passagemId: id,
  acao: z.enum(['sortear', 'abrirChave', 'reiniciar']),
});
/** Destrancar a passagem, como a tranca do ponto de interesse: um número por dado. */
const portalUnlock = comando('portal.unlock', {
  passagemId: id,
  personagemId: id.optional(),
  palpite: z
    .array(z.int({ error: 'Cada número da senha precisa ser inteiro.' }).min(1).max(12))
    .min(1)
    .max(6),
});
/** Arrombar a passagem: teste de Atletismo contra a DT da tranca, somando o RA até a PA. */
const portalForce = comando('portal.force', { passagemId: id, personagemId: id.optional() });

// Portas internas ligadas ao Breu (issue 231): abrir no mesmo mapa revela salas/áreas vinculadas.
export const ACESSOS_DE_PORTA = ['mestre', 'livre'] as const;
export type AcessoDaPorta = (typeof ACESSOS_DE_PORTA)[number];
const esquemaAcessoDaPorta = z.enum(ACESSOS_DE_PORTA, {
  error: 'Escolha quem pode abrir a porta.',
});

const doorCreate = comando('door.create', {
  rotulo: nomeCurto,
  x: coordenada,
  y: coordenada,
  acesso: esquemaAcessoDaPorta.optional(),
  oculto: z.boolean().optional(),
  aberta: z.boolean().optional(),
  salaId: id.nullable().optional(),
  breuIds: z.array(id).max(30).optional(),
  tranca: esquemaConfigDaTranca.nullable().optional(),
});
const doorUpdate = comando('door.update', {
  portaId: id,
  rotulo: nomeCurto.optional(),
  x: coordenada.optional(),
  y: coordenada.optional(),
  acesso: esquemaAcessoDaPorta.optional(),
  oculto: z.boolean().optional(),
  salaId: id.nullable().optional(),
  breuIds: z.array(id).max(30).optional(),
  tranca: esquemaConfigDaTranca.nullable().optional(),
}).refine(algumCampo('portaId'), NADA_PARA_MUDAR);
const doorDelete = comando('door.delete', { portaId: id });
const doorToggle = comando('door.toggle', {
  portaId: id,
  aberta: z.boolean().optional(),
});
const doorLock = comando('door.lock', {
  portaId: id,
  acao: z.enum(['sortear', 'abrirChave', 'reiniciar']),
});
const doorUnlock = comando('door.unlock', {
  portaId: id,
  personagemId: id.optional(),
  palpite: z
    .array(z.int({ error: 'Cada número da senha precisa ser inteiro.' }).min(1).max(12))
    .min(1)
    .max(6),
});
const doorForce = comando('door.force', { portaId: id, personagemId: id.optional() });

// Pistas (Fase 3). Sem x e y, a pista é do caso: fica fora do mapa, sem cena, para o mestre
// entregar a alguém ou pôr num mapa depois.
const clueCreate = comando('clue.create', {
  titulo: nomeCurto,
  texto: textoLongo,
  imagem: imagemDePista.nullable().optional(),
  tamanho: tamanhoDeProp.optional(),
  notaMestre: textoLongo.optional(),
  x: coordenada.optional(),
  y: coordenada.optional(),
  visivel: z.boolean().optional(),
  manterVisivel: z.boolean().optional(),
  descoberta: z.boolean().optional(),
}).refine((c) => (c.x === undefined) === (c.y === undefined), {
  error: 'Diga onde fica a pista no mapa, ou deixe só no caso.',
});
const clueUpdate = comando('clue.update', {
  pistaId: id,
  titulo: nomeCurto.optional(),
  texto: textoLongo.optional(),
  imagem: imagemDePista.nullable().optional(),
  tamanho: tamanhoDeProp.optional(),
  notaMestre: textoLongo.optional(),
  x: coordenada.optional(),
  y: coordenada.optional(),
  visivel: z.boolean().optional(),
  manterVisivel: z.boolean().optional(),
  descoberta: z.boolean().optional(),
}).refine(algumCampo('pistaId'), NADA_PARA_MUDAR);
const clueDelete = comando('clue.delete', { pistaId: id });
/** Tira a pista do mapa e guarda no caso (o caminho de volta é `clue.update` com x e y). */
const clueStore = comando('clue.store', { pistaId: id });
const clueSend = comando('clue.send', { pistaId: id, personagemId: id });
const clueRevoke = comando('clue.revoke', { pistaId: id, personagemId: id });
const clueTake = comando('clue.take', { pistaId: id });
const cluePresent = comando('clue.present', { pistaId: id });

const diceRoll = comando('dice.roll', {
  /** Expressão simples, como `2d6+1` ou `d20`; o servidor confere e rola. */
  expressao: z.string().trim().min(1, { error: 'Diga o que rolar.' }).max(40),
  /** Só o mestre vê (e quem rolou). */
  secreta: z.boolean().optional(),
});

// Testes da ficha passando pela mesa: o mesmo pedido das rotas HTTP, com o personagem.
// No combate, as condições do personagem pesam no teste (#237); só o mestre deixa alguma de fora.
const ignorarNoTeste = z.array(z.string().min(1).max(40)).max(20).optional();
const testResolve = esquemaPedidoDeTeste.extend({
  type: z.literal('test.resolve'),
  personagemId: id,
  ignorarCondicoes: ignorarNoTeste,
});
const testReport = esquemaTesteInformado.extend({
  type: z.literal('test.report'),
  personagemId: id,
  ignorarCondicoes: ignorarNoTeste,
});

/** A DT nunca é automática: num teste rolado sem ela, o mestre a define depois de ver o total. */
const testJudge = comando('test.judge', {
  testeId: id,
  dt: z
    .int({ error: 'A DT precisa ser um número inteiro.' })
    .min(1, { error: 'A DT vai de 1 a 99.' })
    .max(99, { error: 'A DT vai de 1 a 99.' }),
});

const poiInvestigate = comando('poi.investigate', {
  poiId: id,
  modo: z.enum(['investigar', 'examinar', 'interagir', 'desafio', 'liberar']).optional(),
  personagemId: id.optional(),
  periciaId: z.string().trim().min(1).max(40).optional(),
  texto: textoLongo.optional(),
});
const poiLock = comando('poi.lock', {
  poiId: id,
  acao: z.enum(['sortear', 'abrirChave', 'reiniciar']),
});
/** Destrancar (#196): o jogador coloca um número por dado, sem rolar. */
const poiUnlock = comando('poi.unlock', {
  poiId: id,
  personagemId: id.optional(),
  palpite: z
    .array(z.int({ error: 'Cada número da senha precisa ser inteiro.' }).min(1).max(12))
    .min(1)
    .max(6),
});
/** Arrombar (#197): teste de Atletismo contra a DT da tranca, somando o RA até a PA. */
const poiForce = comando('poi.force', { poiId: id, personagemId: id.optional() });

const volume = z.number().min(0).max(1, { error: 'O volume vai de 0 a 1.' });
const audioPlay = comando('audio.play', { faixaId: id, volume: volume.optional() });
const audioStop = comando('audio.stop', {});
const audioVolume = comando('audio.volume', { volume });

const chatSend = comando('chat.send', {
  texto: z
    .string()
    .trim()
    .min(1, { error: 'Escreva a mensagem.' })
    .max(2000, { error: 'No máximo 2000 caracteres.' }),
  /** Sussurro: só o destinatário (e o mestre) recebe. */
  para: id.optional(),
  /** Narração do mestre, na caixa própria. */
  narracao: z.boolean().optional(),
});

/** Quando a condição sai sozinha (#237); sem duração guardada, só o mestre tira. */
const esquemaDuracaoDaCondicao = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('manual') }).strict(),
  z.object({ tipo: z.literal('rodadas'), ateRodada: z.int().min(1).max(9999) }).strict(),
  z.object({ tipo: z.literal('proxima-acao') }).strict(),
  z.object({ tipo: z.literal('proximo-ataque'), ateRodada: z.int().min(1).max(9999) }).strict(),
]);
const esquemaDuracoes = z.record(z.string().min(1).max(40), esquemaDuracaoDaCondicao);

const camposDoParticipante = {
  id: id,
  tipo: z.enum(['jogador', 'npc']),
  nome: z.string().trim().min(1).max(80),
  tokenId: id.nullable(),
  donoId: id.nullable(),
  personagemId: id.nullable(),
  oculto: z.boolean().default(false),
  incapacitado: z.boolean().default(false),
  condicoes: z.array(z.string().min(1).max(40)).max(20).default([]),
  duracoes: esquemaDuracoes.optional(),
  /** Ameaça do Escudo de onde vieram PV, PD e proteção (#234). */
  ameacaId: id.nullable().optional(),
  // PV e PD da ameaça; para personagem de jogador, o servidor lê da ficha e ignora estes.
  pv: z.int().min(0).max(999).optional(),
  pvMax: z.int().min(1).max(999).optional(),
  pd: z.int().min(0).max(999).optional(),
  pdMax: z.int().min(0).max(999).optional(),
  protecao: z.int().min(0).max(99).optional(),
  /** Os dados da ameaça, para o servidor rolar os ataques e reações dela (#235). */
  ficha: esquemaFichaDeAmeaca.optional(),
};

/** O PV e o PD que vierem não passam do máximo. */
const vidaCoerente = {
  pv: (p: { pv?: number | undefined; pvMax?: number | undefined }) =>
    p.pv === undefined || p.pvMax === undefined || p.pv <= p.pvMax,
  pd: (p: { pd?: number | undefined; pdMax?: number | undefined }) =>
    p.pd === undefined || p.pdMax === undefined || p.pd <= p.pdMax,
};

const esquemaParticipanteCombate = z
  .object({ ...camposDoParticipante, iniciativa: z.int().min(-99).max(999) })
  .strict()
  .refine(vidaCoerente.pv, { error: 'O PV passa do máximo.' })
  .refine(vidaCoerente.pd, { error: 'O PD passa do máximo.' });

/** Quem entra no combate antes de rolar a iniciativa (cada um rola a sua). */
const esquemaParticipanteSemIniciativa = z
  .object(camposDoParticipante)
  .strict()
  .refine(vidaCoerente.pv, { error: 'O PV passa do máximo.' })
  .refine(vidaCoerente.pd, { error: 'O PD passa do máximo.' });

export const MODOS_DE_AUTOMACAO = ['manual', 'assistido', 'automatico'] as const;
export type ModoDeAutomacao = (typeof MODOS_DE_AUTOMACAO)[number];
const esquemaModo = z.enum(MODOS_DE_AUTOMACAO);

const combatStart = comando('combat.start', {
  participantes: z.array(esquemaParticipanteCombate).min(1).max(50),
  modo: esquemaModo.optional(),
});
/** O valor de iniciativa informado com dados físicos: a soma de dois dados, de d4 a d12. */
export const MIN_INICIATIVA_INFORMADA = 2;
export const MAX_INICIATIVA_INFORMADA = 24;
/**
 * O mestre escolhe quem entra e o modo; o combate só começa quando cada um rolar a própria
 * iniciativa (online ou com os dados físicos).
 */
const combatPrepare = comando('combat.prepare', {
  participantes: z.array(esquemaParticipanteSemIniciativa).min(1).max(50),
  modo: esquemaModo.optional(),
});
/** Rola a iniciativa pelo servidor; com `valor`, registra o total dos dados físicos. */
const combatRollInitiative = comando('combat.rollInitiative', {
  participanteId: id,
  valor: z
    .int({ error: 'A iniciativa é um número inteiro.' })
    .min(MIN_INICIATIVA_INFORMADA, { error: 'A iniciativa vai de 2 a 24.' })
    .max(MAX_INICIATIVA_INFORMADA, { error: 'A iniciativa vai de 2 a 24.' })
    .optional(),
});
/** O mestre começa sem esperar: quem faltou rola pelo servidor. */
const combatStartNow = comando('combat.startNow', {});
const combatCancelInitiative = comando('combat.cancelInitiative', {});
const combatEnd = comando('combat.end', {});
const combatNextTurn = comando('combat.nextTurn', {});
const combatPrevTurn = comando('combat.prevTurn', {});
const combatFinishTurn = comando('combat.finishTurn', {});
const combatAddParticipant = comando('combat.addParticipant', {
  participante: esquemaParticipanteCombate,
});
const combatRemoveParticipant = comando('combat.removeParticipant', { id });
const combatUpdateParticipant = comando('combat.updateParticipant', {
  id,
  iniciativa: z.int().min(-99).max(999).optional(),
  oculto: z.boolean().optional(),
  incapacitado: z.boolean().optional(),
  condicoes: z.array(z.string().min(1).max(40)).max(20).optional(),
  /**
   * A duração de cada condição (#237). Condição nova sem duração aqui ganha a do livro; com
   * `manual`, fica até o mestre tirar.
   */
  duracoes: esquemaDuracoes.optional(),
});
const combatReorder = comando('combat.reorder', {
  ordem: z.array(id).min(1).max(50),
});
const valorDoAjuste = z.int().min(1, { error: 'Diga quanto.' }).max(999);
const recursoDoAjuste = z.enum(['pv', 'pd']).default('pv');
const combatApplyDamage = comando('combat.applyDamage', {
  participanteId: id,
  valor: valorDoAjuste,
  tipo: recursoDoAjuste,
  origem: z.string().trim().min(1).max(80).optional(),
});
const combatApplyHeal = comando('combat.applyHeal', {
  participanteId: id,
  valor: valorDoAjuste,
  tipo: recursoDoAjuste,
});
const combatUndoDamage = comando('combat.undoDamage', { registroId: id });
/**
 * Personagem a 0 PV, no turno dele: o Vigor DT 7 em vez de agir (Cap. 4, "0 PV"). Com os dados do
 * modal; sem eles, só o mestre, dizendo se passou (rolado fora do app, sem ficha).
 */
const combatDeathSave = comando('combat.deathSave', {
  participanteId: id,
  dados: esquemaDadosInformados.optional(),
  passou: z.boolean().optional(),
});
/** Um aliado passou em Medicina DT 10 ao lado de quem morre: o mestre estabiliza. */
const combatStabilize = comando('combat.stabilize', { participanteId: id });

/** Quantos alvos um efeito em área pega de uma vez. */
export const ALVOS_DA_AREA = 30;
/** No sucesso da resistência: metade do dano (explosivos) ou nada (o ritual que se evita). */
export const SUCESSOS_DA_AREA = ['metade', 'nada'] as const;
export type SucessoDaArea = (typeof SUCESSOS_DA_AREA)[number];

/**
 * Efeito em área (issue 238), só o mestre: os alvos (o molde sugere, o mestre ajusta), a
 * resistência de todos (perícia e DT; sem perícia, todos sofrem cheio) e o dano, rolado na hora.
 * Explosivos: Acrobacia DT 10, metade no sucesso. A proteção não reduz rituais, fogo e explosões
 * (Cap. 3), então fica desligada a menos que o mestre ligue.
 */
const combatAreaDeclare = comando('combat.areaDeclare', {
  nome: nomeCurto,
  moldeId: id.optional(),
  alvos: z
    .array(z.object({ participanteId: id, fraco: z.boolean().optional() }).strict())
    .min(1, { error: 'Escolha pelo menos um alvo.' })
    .max(ALVOS_DA_AREA, { error: `No máximo ${String(ALVOS_DA_AREA)} alvos.` }),
  periciaId: z.enum(IDS_DAS_PERICIAS_OP2).nullable(),
  dt: z
    .int({ error: 'A DT precisa ser um número inteiro.' })
    .min(1, { error: 'A DT vai de 1 a 40.' })
    .max(40, { error: 'A DT vai de 1 a 40.' }),
  sucesso: z.enum(SUCESSOS_DA_AREA),
  protecao: z.boolean(),
  /** A expressão do dano ("3d6", "2d6+2"); sem ela, a área não causa dano (só o teste). */
  dano: z.string().trim().min(1).max(40).optional(),
});
/** A resistência de um alvo: com os dados do modal; sem eles, só o mestre diz se passou. */
const combatAreaResist = comando('combat.areaResist', {
  areaId: id,
  participanteId: id,
  dados: esquemaDadosInformados.optional(),
  passou: z.boolean().optional(),
});
/** Aplica o dano: de um alvo, ou de todos os que já resistiram (sem o participante). */
const combatAreaApply = comando('combat.areaApply', { areaId: id, participanteId: id.optional() });
/** Desfaz o dano aplicado num alvo. */
const combatAreaUndo = comando('combat.areaUndo', { areaId: id, participanteId: id });
/** Encerra a área; com `tirarMolde`, o molde dela sai do mapa (a granada; a fumaça fica). */
const combatAreaClose = comando('combat.areaClose', {
  areaId: id,
  tirarMolde: z.boolean().optional(),
});

/** Arma descrita na hora pelo mestre (ameaça, NPC): a do jogador vem da ficha, pelo índice. */
const esquemaArmaDoMestre = z
  .object({
    nome: z.string().trim().min(1).max(60),
    base: z.enum(['RA', 'RB']),
    bonus: z.int().min(-20).max(40),
    alcance: z.enum(['corpo', 'curto', 'medio', 'longo']),
    quadrados: z.int().min(1).max(5).default(1),
    dispersa: z.boolean().default(false),
  })
  .strict();
const combatSetMode = comando('combat.setMode', { modo: esquemaModo });
/** O que o personagem gasta na rolagem (#236), como no `test.resolve`: Ímpeto e habilidades. */
const gastosDaRolagem = {
  /** Gasta 1 da barra do perfil para somar um d4. */
  impeto: z.boolean().optional(),
  /** Habilidades usadas na rolagem, como ["em-posicao"]. */
  habilidades: z.array(z.string().trim().min(1).max(40)).max(2).optional(),
  /** Os dados da rolagem, do modal (rolados no app ou na mão); o servidor só aplica a regra. */
  dados: esquemaDadosInformados.optional(),
  /** Só o mestre: condições que não pesam nesta rolagem (#237). */
  ignorarCondicoes: ignorarNoTeste,
};
const combatAttackDeclare = comando('combat.attackDeclare', {
  atacanteId: id,
  alvoId: id,
  /** Índice em `participante.armas` (0 = desarmado), ou a arma descrita pelo mestre. */
  arma: z.union([z.int().min(0).max(100), esquemaArmaDoMestre]),
  bonusDano: z.int().min(-20).max(40).optional(),
  fracoAoElemento: z.boolean().optional(),
  cobertura: z.boolean().optional(),
  /** Só derrubar (Cap. 4, "Dano não letal"): −1 passo com arma; a 0 PV, Inconsciente. */
  naoLetal: z.boolean().optional(),
  /** Mirar antes (Cap. 3, "Mira"): ação menor, +1 passo em Pontaria; quem mira não se move no turno. */
  mirar: z.boolean().optional(),
  /** Disparo letal (Atirador de elite, nível 7): depois de mirar, 1 PD e +d6 de dano. */
  disparoLetal: z.boolean().optional(),
  ...gastosDaRolagem,
});
const combatAttackReact = comando('combat.attackReact', {
  ataqueId: id,
  reacao: z.enum(['esquivar', 'revidar', 'bloquear', 'nenhuma']),
  /** Pele de cicatriz (Sangue I, Cap. 6): a reação vira +2 de proteção, por 1 PD. Só com 'nenhuma'. */
  peleDeCicatriz: z.boolean().optional(),
  ...gastosDaRolagem,
});
/** Quantos aliados a Transfusão vital cura de uma vez. */
export const ALIADOS_DA_TRANSFUSAO = 10;
/**
 * Conjurar um ritual que o personagem conhece (#236, Cap. 6 "Conjurar"): paga o PD (com o kit de
 * componentes, ou +1) e, no combate, gasta a ação importante. O ritual com resistência pede o teste
 * de Emoção + Ocultismo (o total é a DT); no combate, os alvos que quem conjura escolheu resistem
 * num efeito em área. A cura sai na hora. O resto o mestre narra.
 */
const ritualCast = comando('ritual.cast', {
  ritualId: z.string().trim().min(1).max(60),
  personagemId: id.optional(),
  /** A forma ampliada: paga o custo extra, se o NEX alcançar. */
  ampliado: z.boolean().optional(),
  /** Ampliar ritual (Conduíte 1): +2 PD, o número de alvos dobra. */
  ampliarConduite: z.boolean().optional(),
  /** Acelerar ritual (Conduíte 2): +3 PD, conjura como ação menor, uma vez por rodada. */
  acelerar: z.boolean().optional(),
  /** Poder do flagelo (Flagelador 1): paga o custo com PV, 2 PV por PD. */
  pagarComPv: z.boolean().optional(),
  /** O teste do ritual (Emoção + Ocultismo), do modal de rolagem. */
  dados: esquemaDadosInformados.optional(),
  /** Ritual de Medo: a Disciplina DT 10 de depois de conjurar (Cap. 6). */
  disciplina: esquemaDadosInformados.optional(),
  /** No combate: os alvos do ritual, com quem é fraco ao elemento dele. */
  alvos: z
    .array(z.object({ participanteId: id, fraco: z.boolean().optional() }).strict())
    .max(ALVOS_DA_AREA, { error: `No máximo ${String(ALVOS_DA_AREA)} alvos.` })
    .optional(),
  /** Ritual de arma (Arma atroz, Amaldiçoar arma e tecnologia): o nome da arma do alvo. */
  arma: z.string().trim().min(1).max(80).optional(),
  /** Amaldiçoar arma: o elemento escolhido ao aprender. */
  elemento: z.enum(['sangue', 'morte', 'conhecimento', 'energia']).optional(),
  /** Transfusão vital: quanto cada aliado recupera; a soma sai do PV de quem conjura. */
  transfusao: z
    .array(z.object({ participanteId: id, pv: z.int().min(1).max(15) }).strict())
    .max(ALIADOS_DA_TRANSFUSAO)
    .optional(),
  /** Dissipar ritual no combate: os rituais ativos que ele tenta encerrar (ampliado, vários). */
  dissipar: z
    .array(id)
    .min(1)
    .max(ALVOS_DA_AREA, { error: `No máximo ${String(ALVOS_DA_AREA)} rituais.` })
    .optional(),
});
/** Sustentar um ritual ativo (Cap. 6): a ação menor da rodada, na vez de quem conjurou. */
const ritualSustain = comando('ritual.sustain', { ativoId: id });
/** Encerrar um ritual ativo: quem conjurou, ou o mestre. */
const ritualEnd = comando('ritual.end', { ativoId: id });
/**
 * A Disciplina de quem sofreu dano sustentando um ritual (DT 7 + metade do dano): com os dados do
 * modal, ou, sem eles, o mestre diz se passou (rolado na mão).
 */
const ritualConcentrate = comando('ritual.concentrate', {
  pedidoId: id,
  dados: esquemaDadosInformados.optional(),
  passou: z.boolean().optional(),
});
/**
 * Usar um poder paranormal (Cap. 6) pela mesa: paga o custo e aplica o que for regra. Pele de
 * cicatriz e Toque do tempo vão pelo ataque.
 */
const powerUse = comando('power.use', {
  poderId: z.string().trim().min(1).max(40),
  personagemId: id.optional(),
  /** No combate: os alvos (Faísca: um; Descarga: quem está na área). */
  alvos: z
    .array(id)
    .max(ALVOS_DA_AREA, { error: `No máximo ${String(ALVOS_DA_AREA)} alvos.` })
    .optional(),
});
/** O que sai errado na falha crítica do teste do ritual (Cap. 6): o mestre escolhe. */
export const ESCOLHAS_DO_RITUAL_ERRADO = ['aliado', 'mental', 'outro-lado'] as const;
export type EscolhaDoRitualErrado = (typeof ESCOLHAS_DO_RITUAL_ERRADO)[number];
const ritualMishap = comando('ritual.mishap', {
  escolha: z.enum(ESCOLHAS_DO_RITUAL_ERRADO),
  /** Atinge um aliado: qual. */
  aliadoId: id.optional(),
});
const combatAttackApply = comando('combat.attackApply', {
  ataqueId: id,
  /** O mestre ajusta o dano antes de aplicar; sem ele, vale o calculado. */
  valor: z.int().min(0).max(999).optional(),
});
const combatAttackCancel = comando('combat.attackCancel', { ataqueId: id });
/**
 * O Vigor DT 10 de quem o dardo Sonífero acertou (Cap. 3): com os dados do modal, ou, sem eles, o
 * mestre diz se passou (rolado na mão).
 */
const combatSoniferoResist = comando('combat.soniferoResist', {
  ataqueId: id,
  dados: esquemaDadosInformados.optional(),
  passou: z.boolean().optional(),
});
/** O Vigor DT 10 de quem o Taser acertou (Cap. 3, issue 241). */
const combatTaserResist = comando('combat.taserResist', {
  ataqueId: id,
  dados: esquemaDadosInformados.optional(),
  passou: z.boolean().optional(),
  falhaCritica: z.boolean().optional(),
});
/** O mestre aplica um dano de fim de rodada sugerido (#237, modo assistido). */
const combatOngoingApply = comando('combat.ongoingApply', { id });
/** O mestre dispensa os danos de fim de rodada sugeridos (#237); com `id`, só aquele. */
const combatOngoingDismiss = comando('combat.ongoingDismiss', { id: id.optional() });

const boardPing = comando('board.ping', {
  x: coordenada,
  y: coordenada,
  /** Só o mestre (issue 244): leva a câmera de todos até o ponto. */
  puxarCamera: z.literal(true).optional(),
});

const groupRequestTest = comando('group.requestTest', {
  periciaId: z.enum(IDS_DAS_PERICIAS_OP2),
  // A DT é sempre do mestre: sem padrão.
  dt: z.int({ error: 'Diga a DT do teste.' }).min(1).max(30),
});
const groupAdjustPd = comando('group.adjustPd', {
  modo: z.enum(['d4', 'd6', 'descanso']),
});

// Sessão de jogo (4.05, 4.07, 4.08): o mestre abre e encerra. Diário, linha do tempo e resumo
// contam por ela.
const sessionStart = comando('session.start', {});
const sessionEnd = comando('session.end', {});

// Recapitular e Compartilhar (RF-34, livro v1.2 p. 25): ações de investigação da cena, uma vez por
// cena com sucesso. O texto é o que o personagem diz; o mestre lê.
const falaDaCena = z
  .string()
  .trim()
  .min(1, { error: 'Escreva o que o personagem diz.' })
  .max(2000, { error: 'No máximo 2000 caracteres.' });
/** O jogador recapitula: o pedido espera o mestre julgar se a recapitulação é coerente. */
const sceneRecap = comando('scene.recap', { personagemId: id.optional(), texto: falaDaCena });
/** O mestre julga: coerente, o servidor rola Intuição DT 10; incoerente, o pedido sai. */
const sceneJudgeRecap = comando('scene.judgeRecap', { pedidoId: id, coerente: z.boolean() });
/** O jogador explica uma pista a um aliado, que rola (sem gastar ação) a melhor entre Pesquisa e Intuição. */
const sceneShare = comando('scene.share', {
  personagemId: id.optional(),
  aliadoId: id,
  texto: falaDaCena,
});
/** O mestre começa outra cena: Recapitular e Compartilhar voltam a valer. */
const sceneReset = comando('scene.reset', {});

// Grupo dividido (#233): com a chave ligada, cada jogador fica na cena em que está e o mestre olha
// a que quiser, sem puxar ninguém. Desligar reúne todos na cena do mestre.
const groupSplit = comando('group.split', { ativo: z.boolean() });
/** O mestre traz um jogador para a cena em que ele está olhando. */
const groupPull = comando('group.pull', { usuarioId: id });
/** O mestre reúne todos os jogadores na cena em que ele está olhando. */
const groupReunite = comando('group.reunite', {});

/* Itens na mesa (issue 240). Sem `personagemId`, vale o personagem de quem manda. */
const itemToggleEquip = comando('item.toggleEquip', { personagemId: id.optional(), itemId: id });
const itemUse = comando('item.use', {
  personagemId: id.optional(),
  itemId: id,
  /** A ação, na ordem de `acoesUsaveis` do item. */
  acaoIndex: z.int().min(0).max(10),
  /** Cura num aliado: o personagem dele. Sem o campo, quem usa. */
  alvoId: id.optional(),
  /** Efeito tático em um participante do combate no palco (issue 241). */
  alvoParticipanteId: id.optional(),
  /** Ponto de arremesso no mapa para efeito em área (granadas, issue 241). */
  ponto: esquemaPonto.optional(),
  /** Faz o teste que melhora a cura (Medicina DT 7). */
  comMelhoria: z.boolean().optional(),
});
const itemRecharge = comando('item.recharge', {
  personagemId: id.optional(),
  itemId: id,
  /** Sem ela, até o máximo. */
  quantidade: z.int().min(1).max(99).optional(),
});
/** O mestre aplica a cura que ficou esperando (modo assistido). */
const itemApplyUse = comando('item.applyUse', { usoId: id });
/** Desfaz um uso: devolve a carga e, se a cura entrou, tira de novo. */
const itemUndoUse = comando('item.undoUse', { usoId: id });
/** Resolve uma maldição pendente ao usar ou no fim da cena (issue 241). */
const itemResolveCurse = comando('item.resolveCurse', {
  usoId: id,
  acao: z.enum(['testar', 'aplicar', 'dispensar']),
});
/** Mostra um cartão estruturado de um item da ficha no chat e registro da mesa (issue 242). */
const itemShare = comando('item.share', { personagemId: id.optional(), itemId: id });
/** Quantos itens podem ficar largados ao mesmo tempo num mapa (issue 242). */
export const MAX_ITENS_NO_CHAO = 60;

/** Um item da ficha largado no chão do mapa (issue 242). Persiste com a cena. */
export interface ItemNoChao {
  id: string;
  x: number;
  y: number;
  item: ItemDaFicha;
  largadoPorNome: string | null;
  em: string;
}

/** Transfere um item da ficha de origem para outro personagem do caso (issue 242). */
const itemTransfer = comando('item.transfer', {
  personagemId: id.optional(),
  itemId: id,
  destinoPersonagemId: id,
});
/** Larga um item da ficha no mapa atual (issue 242). */
const itemDrop = comando('item.drop', {
  personagemId: id.optional(),
  itemId: id,
  x: coordenada.optional(),
  y: coordenada.optional(),
});
/** Pega um item largado no chão do mapa atual para a ficha (issue 242). */
const itemPickup = comando('item.pickup', {
  itemChaoId: id,
  personagemId: id.optional(),
});

export const esquemaComando = z.discriminatedUnion(
  'type',
  [
    tokenMove,
    tokenDrag,
    tokenCreate,
    tokenUpdate,
    tokenDelete,
    tokenGather,
    propCreate,
    propUpdate,
    propDelete,
    propDrag,
    darknessAdd,
    darknessReveal,
    darknessRemove,
    mistSet,
    mistAddArea,
    templatePlace,
    templateUpdate,
    templateRemove,
    mistUpdateArea,
    mistRemoveArea,
    mapActivate,
    mapGrid,
    mapUpdate,
    roomCreate,
    roomUpdate,
    roomDelete,
    poiCreate,
    poiUpdate,
    poiDelete,
    portalCreate,
    portalUpdate,
    portalDelete,
    portalEnter,
    portalRequest,
    portalResolveRequest,
    portalLock,
    portalUnlock,
    portalForce,
    doorCreate,
    doorUpdate,
    doorDelete,
    doorToggle,
    doorLock,
    doorUnlock,
    doorForce,
    clueCreate,
    clueUpdate,
    clueDelete,
    clueStore,
    clueSend,
    clueRevoke,
    clueTake,
    cluePresent,
    diceRoll,
    testResolve,
    testReport,
    testJudge,
    poiInvestigate,
    poiLock,
    poiUnlock,
    poiForce,
    audioPlay,
    audioStop,
    audioVolume,
    chatSend,
    combatStart,
    combatPrepare,
    combatRollInitiative,
    combatStartNow,
    combatCancelInitiative,
    combatEnd,
    combatNextTurn,
    combatPrevTurn,
    combatFinishTurn,
    combatAddParticipant,
    combatRemoveParticipant,
    combatUpdateParticipant,
    combatReorder,
    combatApplyDamage,
    combatApplyHeal,
    combatUndoDamage,
    combatDeathSave,
    combatStabilize,
    combatAreaDeclare,
    combatAreaResist,
    combatAreaApply,
    combatAreaUndo,
    combatAreaClose,
    combatSetMode,
    combatAttackDeclare,
    combatAttackReact,
    combatAttackApply,
    combatAttackCancel,
    combatSoniferoResist,
    combatTaserResist,
    combatOngoingApply,
    combatOngoingDismiss,
    ritualCast,
    ritualMishap,
    ritualSustain,
    ritualEnd,
    ritualConcentrate,
    powerUse,
    boardPing,
    groupRequestTest,
    groupAdjustPd,
    sessionStart,
    sessionEnd,
    sceneRecap,
    sceneJudgeRecap,
    sceneShare,
    sceneReset,
    groupSplit,
    groupPull,
    groupReunite,
    itemToggleEquip,
    itemUse,
    itemRecharge,
    itemApplyUse,
    itemUndoUse,
    itemResolveCurse,
    itemShare,
    itemTransfer,
    itemDrop,
    itemPickup,
  ],
  { error: 'Comando desconhecido.' },
);

/** O que o cliente pode mandar (com os campos opcionais). Fora disso, não compila. */
export type ComandoDaMesa = z.input<typeof esquemaComando>;
/** O comando já validado, como o servidor usa. */
export type ComandoValidado = z.output<typeof esquemaComando>;
export type TipoDeComando = ComandoValidado['type'];
export const TIPOS_DE_COMANDO = esquemaComando.options.map(
  (o) => o.shape.type.value,
) as readonly TipoDeComando[];

/* ---------- Validação com motivo em português ---------- */

const ROTULOS: Record<string, string> = {
  type: 'tipo do comando',
  tokenId: 'token',
  propId: 'prop',
  formaId: 'área do breu',
  mapaId: 'mapa',
  salaId: 'sala',
  pistaId: 'pista',
  personagemId: 'personagem',
  destinoPersonagemId: 'personagem de destino',
  poiId: 'ponto de interesse',
  passagemId: 'passagem',
  area: 'área',
  destinoMapaId: 'cena de destino',
  faixaId: 'faixa',
  aliadoId: 'aliado',
  pedidoId: 'pedido',
  itemId: 'item',
  itemChaoId: 'item no chão',
  usoId: 'uso do item',
  participanteId: 'participante',
  valor: 'valor',
  acaoIndex: 'ação do item',
};

function campoDe(caminho: readonly PropertyKey[]): string {
  const nome = caminho.filter((p) => typeof p === 'string').at(-1);
  if (nome === undefined) return 'comando';
  return ROTULOS[nome] ?? nome;
}

/** A mensagem que o Zod mostra quando o schema não define uma: sempre em português. */
function mensagemPadrao(problema: z.core.$ZodRawIssue): string {
  const campo = campoDe(problema.path ?? []);
  switch (problema.code) {
    case 'invalid_type':
      return problema.input === undefined
        ? `Falta o campo ${campo}.`
        : `O campo ${campo} está errado.`;
    case 'unrecognized_keys':
      return `Campo desconhecido: ${problema.keys.join(', ')}.`;
    case 'too_small':
    case 'too_big':
      return `O campo ${campo} está fora do limite.`;
    default:
      return `O campo ${campo} está errado.`;
  }
}

export type ValidacaoDeComando =
  { ok: true; comando: ComandoValidado } | { ok: false; motivo: string };

/** Confere o comando contra o contrato. Recusado, diz o primeiro problema em português. */
export function validarComando(entrada: unknown): ValidacaoDeComando {
  if (typeof entrada !== 'object' || entrada === null || Array.isArray(entrada)) {
    return { ok: false, motivo: 'Comando inválido.' };
  }
  const resultado = esquemaComando.safeParse(entrada, { error: mensagemPadrao });
  if (resultado.success) return { ok: true, comando: resultado.data };
  return { ok: false, motivo: resultado.error.issues[0]?.message ?? 'Comando inválido.' };
}

/* ---------- Estado da mesa ---------- */

export type GradeDoMapa = z.infer<typeof esquemaGrade>;

/** Grade de um mapa recém-enviado: o mestre ajusta na mesa. */
export const GRADE_PADRAO: GradeDoMapa = { celula: 50, deslocamentoX: 0, deslocamentoY: 0 };

/** Opacidade efetiva da grade em porcentagem (0 a 100). */
export function opacidadeDaGrade(grade: Pick<GradeDoMapa, 'opacidade'>): number {
  return Math.min(100, Math.max(0, Math.round(grade.opacidade ?? OPACIDADE_PADRAO_DA_GRADE)));
}

export interface MapaNaMesa {
  id: string;
  nome: string;
  imagem: string;
  largura: number;
  altura: number;
  grade: GradeDoMapa;
  /** Sem o campo, tática (as cenas de antes do #229). */
  tipo?: TipoDeCena;
  /** Nome da cena pai, quando houver, para o cartão de transição (#231). */
  paiNome?: string | null;
  /** Ambiente sonoro vinculado à cena (#231). */
  ambiente?: IdDeAmbientePronto | null;
}

export interface TokenNaMesa {
  id: string;
  nome: string;
  imagem: string | null;
  /** Centro do token, em pixels do mapa. */
  x: number;
  y: number;
  tamanho: number;
  /** Oculto: só o mestre vê. */
  oculto: boolean;
  /** Sem personagem: é um NPC do mestre. */
  personagemId: string | null;
  /** O dono do personagem, que pode mover o token. Nulo nos NPCs. */
  donoId: string | null;
  /** Raio da luz acesa em quadrados (Lanterna, Isqueiro, Celular, issue 241). */
  luzQuadrados?: number;
}

export interface PropNaMesa {
  id: string;
  imagem: string;
  x: number;
  y: number;
  tamanho: number;
  rotacao: number;
  travado: boolean;
  /** Camada: maior fica por cima. */
  ordem: number;
}

export interface AreaDoBreu {
  id: string;
  modo: 'cobrir' | 'revelar';
  forma: FormaDoBreu;
}

/**
 * Uma área de névoa no mapa, com a densidade dela (1 a 100). Só visual, como a névoa da cena:
 * não esconde nada nem barra ninguém. É do mapa, como o breu, e todos a veem igual.
 */
/** Quantos moldes de área o mapa guarda de uma vez. */
export const MOLDES_NO_MAPA = 20;

/** Um molde de área no mapa (issue 238): quem pôs, a forma e, opcional, o que ele é ("Fumaça"). */
export interface MoldeNaMesa {
  id: string;
  autorId: string;
  molde: MoldeDeArea;
  nome?: string;
  /** Zona visual temporária de fumaça no palco (issue 241). */
  tipo?: 'fumaca';
  /** No fim desta rodada do combate, a zona temporária sai sozinha. */
  ateRodada?: number;
}

export interface AreaDeNevoa {
  id: string;
  forma: FormaDoBreu;
  nivel: number;
}

/** Sala do mapa (Fase 3). Nada dela vai para o jogador. */
export interface SalaNaMesa {
  id: string;
  nome: string;
  area: Ponto[];
  notasMestre: string;
}

export type PericiaDoPoi = z.infer<typeof esquemaPericiaDoPoi>;
export type InformacaoDoPoi = z.infer<typeof esquemaInformacaoDoPoi>;
export type DesafioDoPoi = z.infer<typeof esquemaDesafioDoPoi>;
export type DesafioTranca = Extract<NonNullable<DesafioDoPoi>, { tipo: 'tranca' }>;
export type DesafioSimples = Exclude<NonNullable<DesafioDoPoi>, { tipo: 'tranca' }>;

export function ehDesafioTranca(desafio: DesafioDoPoi | undefined): desafio is DesafioTranca {
  return Boolean(desafio && desafio.tipo === 'tranca' && 'tranca' in desafio);
}

/** Ponto de interesse (tabela única `pois` na mesa e no escudo, #83). */
export interface PoiNaMesa {
  id: string;
  salaId: string | null;
  numero: number;
  nome: string;
  descricao: string;
  x: number;
  y: number;
  pericias: PericiaDoPoi[];
  informacoes: InformacaoDoPoi[];
  desafio: DesafioDoPoi;
  estadoDesafio?: EstadoDoDesafio | null;
  /** Nunca vai para o jogador. */
  contextoMestre: string;
  /** Atalho para entrar em outro mapa (#167). Nunca vai para o jogador. */
  destinoMapaId?: string | null | undefined;
  /** Escondido dos jogadores até o mestre revelar: o jogador nem recebe o ponto. */
  oculto?: boolean | undefined;
  /**
   * O token de NPC a que o ponto está preso: uma pessoa para investigar. O ponto anda com ele, e o
   * jogador só o vê quando vê o token.
   */
  tokenId?: string | null | undefined;
}

/**
 * A DT (o `nivel`) de cada informação é só do mestre. A perícia só vai depois de descoberta: a
 * tarja não diz de qual perícia vem.
 */
export type InformacaoParaJogador =
  | { id: string; descoberta: true; texto: string; periciaId: string }
  | { id: string; descoberta: false };

export type { ConfigDaTranca };

export type DesafioParaJogador =
  | {
      tipo: 'tranca';
      dados: { quantidade: number; faces: FacesDaTranca };
      tentativasMaximas: number;
    }
  | { tipo: string };

export type EstadoDaTrancaParaJogador = Omit<EstadoDaTranca, 'senha'>;
export type EstadoDoDesafioParaJogador = EstadoDaTrancaParaJogador | EstadoDoDesafioSimples;

/**
 * O que o jogador vê de um ponto de interesse no mapa: sem contextoMestre, sem segredos, sem
 * senha da tranca e sem nenhuma DT/PA (das perícias, das informações e do desafio), que só o mestre conhece.
 */
export interface PoiParaJogador {
  id: string;
  numero: number;
  nome: string;
  descricao: string;
  x: number;
  y: number;
  pericias: Pick<PericiaDoPoi, 'periciaId'>[];
  /** Perícias do ponto que não têm mais informações pendentes (#194). */
  periciasEsgotadas?: string[];
  informacoes: InformacaoParaJogador[];
  desafio: DesafioParaJogador | null;
  estadoDesafio?: EstadoDoDesafioParaJogador | null;
  tudoDescoberto: boolean;
  /** O token de NPC a que o ponto está preso: o "?" fica nele. */
  tokenId?: string;
  /** Investigação generosa: o primeiro examinar neste ponto ainda sai de graça (sem PD). */
  examinarGratis?: boolean;
}

/** Pista no mapa (Fase 3). */
export interface PistaNaMesa {
  id: string;
  titulo: string;
  texto: string;
  /** Ilustração pronta (`pista:...`) ou foto enviada (`<hash>.webp`); opcional. */
  imagem?: string | null;
  /** Escala do marcador no mapa (padrão 1). */
  tamanho?: number;
  /** Nunca vai para o jogador. */
  notaMestre: string;
  x: number;
  y: number;
  /** Marcada como visível no mapa; oculta, o jogador nem sabe que existe. */
  visivel: boolean;
  /** Continua visível no mapa mesmo depois que alguém a examina/pega (`clue.take`). */
  manterVisivel?: boolean;
  /** Ainda não descoberta: o jogador vê só a tarja. */
  descoberta: boolean;
}

/** Pista do caso (fora de qualquer mapa): só o mestre vê, até entregar a alguém. */
export interface PistaDoCaso {
  id: string;
  titulo: string;
  texto: string;
  /** Ilustração pronta (`pista:...`) ou foto enviada (`<hash>.webp`); opcional. */
  imagem?: string | null;
  /** Nunca vai para o jogador. */
  notaMestre: string;
}

/** Quem tem cada pista (`clue_holders`). */
export interface PistaComAlguem {
  pistaId: string;
  personagemId: string;
  /** Apresentada ao grupo: todos passam a ver. */
  apresentada: boolean;
  /** ISO. */
  em: string;
  /** Guardados para manter o conteúdo no inventário mesmo quando a mesa troca de mapa. */
  titulo?: string;
  texto?: string;
  imagem?: string | null;
}

/** Uma pista no inventário de um personagem para a Ficha (GET /api/personagens/:id/pistas, #89). */
export interface PistaDoPersonagem {
  id: string;
  campanhaId: string;
  titulo: string;
  texto: string;
  imagem?: string | null;
  apresentada: boolean;
  em: string;
}

export interface TrilhaTocando {
  /** Um ambiente pronto (`amb:chuva`) ou uma música do caso (`trk_…`). */
  faixaId: string;
  /** O nome que aparece no topo da mesa e no registro. */
  nome: string;
  /** A música enviada (`<hash>.mp3`); nulo nos ambientes prontos, gerados no navegador. */
  arquivo: string | null;
  /** O volume da mesa, de 0 a 1 (RF-73); cada um ainda ajusta o próprio. */
  volume: number;
  /** ISO, no relógio do servidor: quem entra no meio começa do ponto certo. */
  iniciadaEm: string;
}

export interface ParticipanteDoCombate {
  id: string;
  tipo: 'jogador' | 'npc';
  nome: string;
  tokenId: string | null;
  donoId: string | null;
  personagemId: string | null;
  iniciativa: number;
  oculto: boolean;
  incapacitado: boolean;
  condicoes: string[];
  /** Quando cada condição sai sozinha (#237); sem a entrada, só o mestre tira. */
  duracoes?: DuracoesDasCondicoes | undefined;
  /** A ameaça do Escudo de onde veio a ficha (#234). */
  ameacaId?: string | null | undefined;
  /**
   * PV e PD no combate (#234). Ameaça: a fonte da verdade é o combate. Personagem de jogador: o
   * servidor lê da ficha e grava nela a cada ajuste. Sem `pvMax`, o participante não tem ficha.
   * O jogador só recebe os números do próprio personagem; dos outros, `saude`.
   */
  pv?: number | undefined;
  pvMax?: number | undefined;
  pd?: number | undefined;
  pdMax?: number | undefined;
  protecao?: number | undefined;
  /** Já rolou o Esgotamento mental neste combate (1ª vez Perturbado na cena). */
  esgotamentoNaCena?: boolean;
  /** Personagem a 0 PV lutando pela vida: os sucessos e as falhas do Vigor DT 7. Todos veem. */
  morrendo?: MarcasDeMorte;
  /** Morreu (3 falhas ou execução). Todos veem. */
  morto?: boolean;
  /** Só na visão do jogador, no lugar dos números: como o participante parece estar. */
  saude?: EstadoDeSaude;
  /** Ameaça: os dados da ficha do Escudo, para rolar ataques e reações (#235). Só o mestre. */
  ficha?: FichaDeAmeaca | undefined;
  /** Personagem: as armas que a ficha carrega (0 = desarmado). Só o mestre e o dono. */
  armas?: ArmaOp2[];
  /**
   * Personagem: o nome e o alcance de cada arma, para quem conjura um ritual de arma nele (Cap. 6).
   * Só na visão do jogador, no lugar das armas dos outros.
   */
  armasAVista?: Pick<ArmaOp2, 'nome' | 'alcance'>[];
  /** Personagem: carrega escudo (Bloquear; 1 de proteção passiva). */
  escudo?: boolean;
  /** A afinidade do personagem (Cap. 6), lida da ficha: a fraqueza e a hesitação. Só o mestre. */
  afinidade?: ElementoOp2 | undefined;
  /** Inabalável (Intuitivo 3, Cap. 5): o dano mental e o de rituais caem 2. */
  inabalavel?: boolean | undefined;
  /** Fúria rubra (Cap. 6): até o fim do combate, +d6 de dano nos ataques e sem esquivar. */
  furiaRubra?: true;
  /** Personagem Policial: Patrulha, tiros contra ele precisam de DT 8 (Cap. 1). Todos veem. */
  patrulha?: boolean | undefined;
  /** Personagem empunhando arma Pesada: −1 passo na esquiva (Cap. 3). Só o mestre e o dono. */
  armaPesada?: boolean | undefined;
  /** A carga da ficha que pesa (Cap. 3): sobrecarregado anda até 4 quadrados; imobilizado, nada. */
  carga?: 'sobrecarregado' | 'imobilizado' | undefined;
  /**
   * Reações usadas nesta rodada (#236). Uma por rodada (Cap. 4, "Turno"): com 1, o próximo ataque
   * vem sem reação. Volta quando a rodada vira. Sem o campo, nenhuma.
   */
  reacoes?: number;
}

/** Um ataque em andamento (#235): esperando a reação, ou resolvido esperando o mestre aplicar. */
export interface AtaqueNoCombate {
  id: string;
  /** O alvo usou Pele de cicatriz na reação: +2 de proteção contra este golpe. */
  peleDeCicatriz?: true;
  atacanteId: string;
  alvoId: string;
  arma: ArmaOp2;
  /** Em quadrados, de centro a centro; nula se algum dos dois não tem token no mapa. */
  distancia: number | null;
  /** Dispersa além do alcance curto. */
  metade: boolean;
  bonusDano: number;
  fracoAoElemento: boolean;
  cobertura: boolean;
  /** As reações que o alvo pode escolher. */
  reacoes: ReacaoOp2[];
  /** O que quem ataca gasta na rolagem (#236): o Ímpeto e as habilidades, rolados na resolução. */
  impeto?: boolean;
  habilidades?: string[];
  /** Os dados de quem ataca esperam a reação. Só o servidor e o mestre veem. */
  dados?: DadosInformados;
  /** Os passos que as condições tiram de quem ataca, fixados ao declarar (#237). Só o servidor. */
  penalidades?: PenalidadeDeCondicao[];
  /** Alvo indefeso no corpo a corpo ou à queima-roupa: acerta sem DT. */
  automatico?: boolean;
  /** Golpe em personagem que morre (corpo a corpo ou queima-roupa): acertando, mata na hora. */
  execucao?: boolean;
  /** Só derrubar: o dano no alvo é não letal (Cap. 4). */
  naoLetal?: boolean;
  /** Mirou antes do tiro (Cap. 3, "Mira"): +1 passo em Pontaria. */
  mirou?: boolean;
  /**
   * Os bônus de dano do golpe, fixados ao declarar: o d6 da Arma Precisa (no crítico), o do Disparo
   * letal e o +1 da Mira de elite. Só o servidor e o mestre veem, como os dados.
   */
  bonusDoGolpe?: BonusDoGolpe[];
  /** Arma atroz (Cap. 6): o sucesso crítico com a arma deixa o alvo Sangrando. */
  sangraNoCritico?: true;
  fase: 'reacao' | 'resolvido';
  /** Na fase `resolvido`: o que saiu, esperando "Aplicar". */
  resolucao?: ResolucaoNoCombate;
}

export interface ResolucaoNoCombate {
  reacao: ReacaoOp2;
  ataque: RolagemDoAtaque;
  defesa: RolagemDoAtaque | null;
  acertou: boolean;
  /** O participante que sofre o dano; nulo se ninguém. */
  sofreId: string | null;
  dt: number | null;
  calculo: CalculoMostrado | null;
  dano: number;
  /** Acertou sem DT: alvo indefeso no corpo a corpo ou à queima-roupa. */
  automatico?: boolean;
  /** Acertou quem morria com um golpe de propósito: morre na hora. */
  execucao?: boolean;
  /** O dano no alvo é não letal (só derrubar): a 0 PV, Inconsciente em vez de morrer. */
  naoLetal?: boolean;
  /** Arma atroz (Cap. 6): o sucesso crítico deixou quem sofre Sangrando. */
  sangrando?: boolean;
}

/** Um alvo do efeito em área (issue 238). */
export interface AlvoDaArea {
  participanteId: string;
  /** Fraco ao elemento: o dano dobra depois da proteção. */
  fraco: boolean;
  /** A resistência rolada; sem o campo, esperando. */
  resistencia?: {
    passou: boolean;
    /** Nulo quando o mestre só disse se passou (rolado fora do app). */
    total: number | null;
    dados?: { tipo: Dado; valor: number; descartado: boolean }[];
  };
  /** O dano deste alvo, pela ordem do livro; aparece quando a resistência sai (ou sem teste). */
  dano?: number;
  /** Já entrou no PV: o ajuste, para desfazer (nulo quando o dano era 0). */
  aplicado?: { ajusteId: string | null };
  /** Rodadas sorteadas da condição aplicada ao falhar (ex.: Spray de pimenta, issue 241). */
  rodadasCondicao?: number;
}

/** Um efeito em área em andamento no combate (issue 238): um por vez, até o mestre encerrar. */
export interface EfeitoEmArea {
  id: string;
  nome: string;
  /** O molde no mapa de onde a área veio, se veio de um. */
  moldeId: string | null;
  /** A perícia da resistência; nula: sem teste, todos sofrem o dano cheio. */
  periciaId: PericiaOp2 | null;
  /** A DT da resistência. Só o mestre vê. */
  dt?: number;
  sucesso: SucessoDaArea;
  protecao: boolean;
  /** O dano rolado na declaração; nulo quando a área não causa dano. */
  dano: { expressao: string; total: number } | null;
  alvos: AlvoDaArea[];
  /** A condição de quem falha na resistência (o ritual: Eletrocussão deixa Exposto). */
  condicaoNaFalha?: string;
  /** Duração da condição em falhas (ex.: "d4 rodadas", issue 241). */
  duracaoCondicao?: string;
  /** O que o app não faz sozinho e a mesa precisa saber (o toque da Decadência). */
  aviso?: string;
  /** Dano de ritual: quem é Inabalável (Intuitivo 3, Cap. 5) sofre 2 a menos. */
  paranormal?: true;
}

/**
 * A falha crítica no teste do ritual, esperando o mestre escolher o que sai errado (Cap. 6): atinge
 * um aliado, d6 de dano mental em quem conjurou, ou chama a atenção de algo do Outro Lado.
 */
export interface RitualErrado {
  participanteId: string;
  personagemId: string;
  ritualId: string;
  ritualNome: string;
  ampliado: boolean;
  /** O total do teste: a DT de quem resistir, se o ritual atingir um aliado. */
  total: number;
}

/** Um ritual de cena ou sustentado em andamento no combate (Cap. 6, "Duração e sustentação"). */
export interface RitualAtivo {
  id: string;
  ritualId: string;
  ritualNome: string;
  /** Quem conjurou. */
  participanteId: string;
  personagemId: string;
  nome: string;
  duracao: 'cena' | 'sustentada';
  /** "máx. 3 rodadas". */
  maxRodadas?: number;
  desdeRodada: number;
  /** A última rodada em que foi mantido; a do conjurar conta. */
  sustentadoNaRodada: number;
  /** O total do teste do ritual, contra o qual se dissipa; nulo se não houve teste (DT 10). */
  total: number | null;
  critico?: true;
  /** Quem o ritual atingiu, para a lista. */
  alvos?: string[];
  /** Ritual de bônus (Cap. 6): em quem foi (o dono da arma); sem o campo, em quem conjurou. */
  alvoId?: string;
  /** Ritual de arma: o nome da arma. */
  arma?: string;
  /** Amaldiçoar arma: o elemento escolhido. */
  elemento?: ElementoOp2;
  ampliado?: true;
}

/** A Disciplina devida por quem sofreu dano sustentando um ritual: DT 7 + metade do dano. */
export interface PedidoDeSustentacao {
  id: string;
  participanteId: string;
  nome: string;
  dano: number;
  dt: number;
}

/** Um ajuste de PV/PD que ainda pode ser desfeito: guarda como o participante estava. */
export interface AjusteDaVidaNoCombate {
  id: string;
  participanteId: string;
  campo: 'pv' | 'pd';
  /** Quanto mudou de fato (negativo no dano). */
  aplicado: number;
  antes: Pick<
    ParticipanteDoCombate,
    'pv' | 'pd' | 'incapacitado' | 'condicoes' | 'esgotamentoNaCena' | 'morrendo' | 'morto'
  >;
}

/** Quantos ajustes o mestre ainda pode desfazer. */
export const AJUSTES_DESFAZIVEIS = 20;

export interface EstadoDoCombate {
  ativo: boolean;
  rodada: number;
  turnoIndex: number;
  participantes: ParticipanteDoCombate[];
  /**
   * O que o participante da vez já gastou neste turno (Cap. 4, "Ações"): a ação importante e o
   * ponto de onde o token saiu, para limitar o movimento. Zera a cada troca de turno; ausente em
   * combates salvos antes do limite, que contam como turno novo.
   */
  turno?: TurnoNoCombate;
  /** Os últimos ajustes de PV/PD, do mais antigo ao mais novo (#234). Só o mestre recebe. */
  ajustes?: AjusteDaVidaNoCombate[];
  /** Quanto o app automatiza (#235); sem o campo, assistido. */
  modoAutomacao?: ModoDeAutomacao;
  /** O ataque em andamento: um por vez. */
  ataque?: AtaqueNoCombate | null;
  /** O efeito em área em andamento (issue 238): um por vez. */
  area?: EfeitoEmArea | null;
  /** A falha crítica de um ritual, esperando o mestre escolher. Só o mestre recebe. */
  ritualErrado?: RitualErrado | null;
  /** Os rituais de cena e sustentados em andamento (Cap. 6); acabam com o combate. */
  rituaisAtivos?: RitualAtivo[];
  /** Quem sofreu dano sustentando um ritual e deve a Disciplina (Cap. 6). */
  sustentacao?: PedidoDeSustentacao[];
  /** O desfecho do último ataque, para o cartão do resultado; sai quando outro é declarado. */
  ultimoAtaque?: UltimoAtaque | null;
  /**
   * Modo assistido (#237): o dano de Sangrando e Em chamas do fim da rodada, esperando o mestre
   * aplicar ou dispensar. Some na virada seguinte. Só o mestre recebe.
   */
  danoContinuo?: DanoDeFimDeRodada[];
}

/** Uma condição que mudou sozinha, para o registro da mesa (#237). */
export interface MudancaDeCondicao {
  participanteId: string;
  nome: string;
  condicaoId: string;
  /** `venceu`: a duração acabou; `perdeu-a-acao`: Paralisado levou a ação; `sofreu-o-ataque`: Surpreendido. */
  motivo: 'venceu' | 'perdeu-a-acao' | 'sofreu-o-ataque';
}

/** Um dano de fim de rodada sugerido ao mestre (#237). */
export interface DanoDeFimDeRodada {
  id: string;
  participanteId: string;
  nome: string;
  condicao: 'sangrando' | 'em-chamas';
  /** Sangrando: 1. Em chamas: o d6 rolado pelo servidor. */
  valor: number;
  rodada: number;
}

/**
 * O último ataque resolvido, como a mesa conta: quem, com o quê, os dados de cada lado, o desfecho
 * e o que houve com o dano. `sem-dano`: errou (ou acertou sem dano); `esperando`: o mestre ainda
 * não aplicou; `aplicado`: entrou no PV (`valorAplicado`, que o mestre pode ter ajustado);
 * `nao-aplicado`: o automático não conseguiu (sem PV no combate); `descartado`: o mestre descartou.
 */
export interface UltimoAtaque extends ResolucaoNoCombate {
  ataqueId: string;
  atacanteId: string;
  atacanteNome: string;
  alvoId: string;
  alvoNome: string;
  arma: string;
  /** Luta (corpo a corpo) ou Pontaria (à distância). */
  periciaDoAtaque: 'luta' | 'pontaria';
  sofreNome: string | null;
  estado: 'sem-dano' | 'esperando' | 'aplicado' | 'nao-aplicado' | 'descartado';
  valorAplicado?: number;
  /**
   * O dardo Sonífero acertou (Cap. 3): o alvo faz Vigor DT 10. Sem `resistencia`, esperando o
   * teste; falhou, dorme (Inconsciente) até o fim da cena; passou, fica Exposto por 1 rodada.
   */
  sonifero?: { resistencia?: { passou: boolean; total: number | null } };
  /**
   * O choque do Taser acertou (Cap. 3, issue 241): Vigor DT 10; falhando, Paralisado 1 rodada +
   * Caído (falha crítica: Caído + Inconsciente até o fim da cena).
   */
  taser?: { resistencia?: { passou: boolean; falhaCritica?: boolean; total: number | null } };
}

/** Uma iniciativa rolada: online (o servidor rolou os dois dados) ou informada (dados físicos). */
export interface RolagemDeIniciativa {
  total: number;
  origem: 'online' | 'informada';
  /** Online: o valor de cada dado (Físico, Percepção). */
  dados?: [number, number];
}

/** Um lugar na iniciativa que ainda está sendo rolada. */
export interface VagaDeIniciativa {
  participante: Omit<ParticipanteDoCombate, 'iniciativa'>;
  /** Físico e Percepção de quem rola. O jogador recebe só os do próprio personagem. */
  dados?: [Dado, Dado];
  pronto: boolean;
  /** O jogador recebe só a própria: a dos outros aparece quando o combate começa. */
  rolagem: RolagemDeIniciativa | null;
}

/** O combate antes de começar: cada um rola a própria iniciativa. */
export interface IniciativaEmAndamento {
  modo: ModoDeAutomacao;
  vagas: VagaDeIniciativa[];
}

/** Como a iniciativa de cada um saiu, para o registro (vai quando o combate começa). */
export interface ResultadoDeIniciativa {
  participanteId: string;
  nome: string;
  total: number;
  origem: 'online' | 'informada';
  dados?: [number, number];
  /** Ameaça oculta: o jogador não recebe a linha dela. */
  oculto: boolean;
}

export interface TurnoNoCombate {
  /** A ação importante (atacar, investigar, testar...) já foi usada. */
  acaoImportante: boolean;
  /** Onde o token estava ao se mover pela primeira vez no turno; `null` se ainda não se moveu. */
  inicio: Ponto | null;
  /** Tentativas de Destrancar já feitas neste turno (#196); sem o campo, nenhuma. */
  destrancar?: number;
  /** Mirou neste turno (Cap. 3, "Mira"): não se move mais até o fim dele. */
  mirou?: boolean;
  /** Acelerou um ritual neste turno (Conduíte, Cap. 5): uma vez por rodada. */
  ritualAcelerado?: boolean;
}

/** Um turno que acabou de começar: nada gasto. */
export const TURNO_NOVO: TurnoNoCombate = { acaoImportante: false, inicio: null };

/** Quanto o token anda num turno de combate, em quadrados da grade (Cap. 4, "Movimento"). */
export const MOVIMENTO_POR_TURNO = 6;

/** Folga do movimento, em quadrados: o token solto no meio da casa não pode custar a jogada. */
export const FOLGA_DO_MOVIMENTO = 0.5;

/** Quantos usos de itens a mesa lembra (para aplicar e desfazer). */
export const USOS_DE_ITENS_GUARDADOS = 20;

/** Maldição pendente vinculada ao uso ou fim de cena de um item amaldiçoado (issue 241). */
export interface MaldicaoPendenteDoUso {
  gatilho: 'ao-usar' | 'fim-da-cena';
  descricao: string;
  periciaId?: PericiaOp2;
  dt?: number;
  danoPd?: number;
  estado: 'pendente' | 'resistiu' | 'aplicada' | 'dispensada';
  totalTeste?: number;
}

/**
 * Um uso de item pela mesa (issue 240): quem usou o quê, em quem, o que rolou e em que pé está.
 * `pendente` espera o mestre aplicar (assistido); `aplicado` já entrou na ficha; `anunciado` só
 * avisa a mesa (efeito, rolagem, modo manual); `desfeito` voltou atrás.
 */
export interface UsoDeItem {
  id: string;
  /** ISO. */
  em: string;
  autorId: string;
  personagemId: string;
  personagemNome: string;
  itemId: string;
  itemNome: string;
  acaoNome: string;
  tipo: TipoDeAcaoDoItem;
  alvoPersonagemId: string | null;
  alvoNome: string | null;
  /** O que a cura recupera. */
  recurso?: 'pv' | 'pd' | 'acordar';
  rolagem: { expressao: string; dados: number[]; total: number } | null;
  /** Passou no teste que melhora a cura; ausente sem teste. */
  melhorou?: boolean;
  /** Quanto a cura recupera (ou o dano do efeito), antes do limite do máximo. */
  valor: number | null;
  /** O resto do que a mesa precisa saber: resistência, condição, maldição. */
  detalhes: string[];
  gastouCarga: boolean;
  estado: 'pendente' | 'aplicado' | 'anunciado' | 'desfeito';
  /** Cura no combate: o ajuste de PV/PD (desfeito pelo mesmo caminho do mestre). */
  registroId?: string;
  /** Cura fora do combate: como a ficha do alvo estava, para desfazer. */
  antes?: { pv: number; pd: number; condicoes: string[] };
  /** Gatilho interativo de maldição ligado a este uso ou fim de cena (issue 241). */
  maldicao?: MaldicaoPendenteDoUso;
}

/** O estado completo de uma mesa, como o servidor guarda. O mestre recebe tudo. */
export interface EstadoDaMesa {
  mapa: MapaNaMesa | null;
  tokens: TokenNaMesa[];
  props: PropNaMesa[];
  breu: AreaDoBreu[];
  /** Névoa da Membrana na cena inteira, de 0 a 100: só visual, todos veem igual. */
  nevoa: number;
  /** Névoa por área, do mapa ativo (gravada no mapa, como o breu). */
  nevoaAreas: AreaDeNevoa[];
  /**
   * Moldes de área do mapa ativo (issue 238): fumaça, fogo, a área de um ritual. Vão com o estado
   * da mesa e saem na troca de cena. Sem o campo (mesas salvas antes), nenhum.
   */
  moldes?: MoldeNaMesa[];
  salas: SalaNaMesa[];
  pois: PoiNaMesa[];
  /** As passagens do mapa ativo para outras cenas (#230). */
  passagens: PassagemNaMesa[];
  /** Portas internas ligadas ao Breu (#231). Ausente em mesas antigas. */
  portas?: PortaNaMesa[];
  pistas: PistaNaMesa[];
  /** As pistas do caso, fora dos mapas: valem em qualquer cena. Ausente em mesas antigas. */
  pistasDoCaso?: PistaDoCaso[];
  comAlguem: PistaComAlguem[];
  combate?: EstadoDoCombate | null;
  trilha: TrilhaTocando | null;
  /** Guia de cena e notas do escudo (Fase 3): nunca vão para o jogador. */
  guia: string;
  escudo: string;
  /**
   * O último "pedir teste ao grupo" do mestre (#96). O teste do jogador nessa perícia usa esta DT,
   * e não a que o cliente mandar. Nunca vai para o jogador.
   */
  pedidoDeTeste?: { periciaId: PericiaOp2; dt: number } | null;
  /** A sessão de jogo aberta agora; nula entre sessões. Ausente em mesas salvas antes dela. */
  sessao?: SessaoDeJogo | null;
  /** Quantas sessões o caso já teve: a próxima é a seguinte. */
  sessoes?: number;
  /** Recapitular e Compartilhar da cena atual (RF-34). Ausente em mesas salvas antes dela. */
  cena?: EstadoDaCena | null;
  /** Os últimos usos de itens (issue 240), do mais antigo ao mais novo. */
  usosDeItens?: UsoDeItem[];
  /** Pedidos para atravessar passagens, esperando o mestre (#230). Ausente em mesas antigas. */
  pedidosDePassagem?: PedidoDePassagem[];
  /** Itens largados no chão do mapa ativo (issue 242). Persistem com a cena. */
  itensNoChao?: ItemNoChao[];
  /** A iniciativa sendo rolada antes do combate; nula fora dela. */
  iniciativa?: IniciativaEmAndamento | null;
  /**
   * Investigação generosa (Cap. 7, regra opcional): os pontos de interesse cujo primeiro examinar
   * já saiu de graça neste caso. Ausente em mesas antigas.
   */
  poisExaminados?: string[];
  /** Itens amaldiçoados (`fim-da-cena`) que já feriram ou foram cobrados na cena atual (issue 241). */
  itensQueFeriramNaCena?: string[];
  /**
   * Grupo dividido (#233): com ele, jogadores podem estar em cenas diferentes ao mesmo tempo. Ausente
   * ou falso, a mesa inteira vê a cena do estado, como sempre.
   */
  grupoDividido?: boolean;
  /**
   * Com o grupo dividido, a cena de quem não está em `cenaDe` (quem acabou de entrar no caso). O
   * estado salvo tem sempre esta cena em cima; as outras ficam em `outrasCenas`.
   */
  cenaPrincipal?: string;
  /** Com o grupo dividido, a cena em que cada pessoa está: id do usuário → id do mapa. */
  cenaDe?: Record<string, string>;
  /** Com o grupo dividido, as outras cenas abertas ao mesmo tempo, pelo id do mapa. */
  outrasCenas?: Record<string, CenaAberta>;
}

/**
 * O que é de uma cena (#233): o mapa e o que está sobre ele, mais o combate, a iniciativa e o
 * Recapitular/Compartilhar, que valem cada um na sua cena. O resto do estado é do caso inteiro.
 */
export const CAMPOS_DA_CENA = [
  'mapa',
  'tokens',
  'props',
  'breu',
  'nevoa',
  'nevoaAreas',
  'moldes',
  'salas',
  'pois',
  'passagens',
  'portas',
  'itensNoChao',
  'pistas',
  'pedidosDePassagem',
  'cena',
  'combate',
  'iniciativa',
  'itensQueFeriramNaCena',
] as const satisfies readonly (keyof EstadoDaMesa)[];
export type CampoDaCena = (typeof CAMPOS_DA_CENA)[number];

/** Uma cena aberta fora da de cima do estado, com o grupo dividido. */
export type CenaAberta = Pick<EstadoDaMesa, CampoDaCena> & { mapa: MapaNaMesa };

/** As ações de investigação que valem uma vez por cena com sucesso (livro v1.2, p. 25). */
export const ACOES_DA_CENA = ['recapitular', 'compartilhar'] as const;
export type AcaoDaCena = (typeof ACOES_DA_CENA)[number];
/** A DT de Recapitular e de Compartilhar é fixa no livro. */
export const DT_DAS_ACOES_DA_CENA = 10;

/** Quem acertou: com alguém aqui, a ação fica fechada para todos até a próxima cena. */
export interface AcertoNaCena {
  personagemId: string;
  /** ISO. */
  em: string;
}

/** Uma recapitulação esperando o mestre dizer se é coerente. */
export interface PedidoDeRecapitular {
  id: string;
  personagemId: string;
  autorId: string;
  texto: string;
  /** ISO. */
  em: string;
}

export interface EstadoDaCena {
  acertos: Record<AcaoDaCena, AcertoNaCena | null>;
  /** Para o jogador, só os pedidos dele. */
  pedidos: PedidoDeRecapitular[];
}

export function cenaVazia(): EstadoDaCena {
  return { acertos: { recapitular: null, compartilhar: null }, pedidos: [] };
}

/** Uma sessão de jogo aberta pelo mestre (4.05): a numeração conta a partir de 1. */
export interface SessaoDeJogo {
  numero: number;
  /** ISO, no relógio do servidor. */
  iniciadaEm: string;
}

export function estadoVazioDaMesa(): EstadoDaMesa {
  return {
    mapa: null,
    tokens: [],
    props: [],
    breu: [],
    nevoa: 0,
    nevoaAreas: [],
    salas: [],
    pois: [],
    passagens: [],
    portas: [],
    itensNoChao: [],
    pistas: [],
    comAlguem: [],
    combate: null,
    trilha: null,
    guia: '',
    escudo: '',
    pedidoDeTeste: null,
    sessao: null,
    sessoes: 0,
  };
}

/**
 * Uma passagem (#230): um ponto ou uma área no mapa ativo que leva a outra cena do caso. `x` e
 * `y` são o centro, em pixels do mapa (na de área, o meio do polígono).
 */
export interface PassagemNaMesa {
  id: string;
  destinoMapaId: string;
  rotulo: string;
  icone: IconeDaPassagem;
  x: number;
  y: number;
  /** A área clicável, na passagem desenhada; nula na de ponto. */
  area: Ponto[] | null;
  /**
   * Onde o grupo aparece na cena de destino. Nula: na passagem de lá que volta para cá ou, sem
   * ela, no meio do mapa.
   */
  chegada: Ponto | null;
  /** Atravessar leva os tokens do grupo para a chegada. */
  trazerGrupo: boolean;
  /** Escondida dos jogadores até o mestre revelar. */
  oculto: boolean;
  acesso: AcessoDaPassagem;
  /** A tranca da passagem; nula quando ela não tem. Enquanto não abre, ninguém atravessa. */
  tranca: ConfigDaTranca | null;
  /** O estado da tranca (senha, tentativas, arrombar); nulo quando a passagem não tem tranca. */
  estadoTranca: EstadoDaTranca | null;
}

/** A tranca da passagem como o jogador recebe: sem a DT e a PA do arrombar. */
export interface TrancaParaJogador {
  dados: { quantidade: number; faces: FacesDaTranca };
  tentativasMaximas: number;
}

/**
 * A passagem como o jogador recebe: sem o destino, a chegada e o resto da configuração; a tranca
 * sem a senha.
 */
export type PassagemParaJogador = Pick<
  PassagemNaMesa,
  'id' | 'rotulo' | 'icone' | 'x' | 'y' | 'area' | 'acesso'
> & {
  tranca: TrancaParaJogador | null;
  estadoTranca: EstadoDaTrancaParaJogador | null;
};

/** Um jogador pediu para atravessar uma passagem e espera o mestre. */
export interface PedidoDePassagem {
  id: string;
  passagemId: string;
  /** O nome da passagem quando foi pedida (o aviso do mestre não depende dela continuar ali). */
  rotulo: string;
  autorId: string;
  /** ISO. */
  em: string;
}

/** Porta interna no mesmo mapa vinculada a sala e/ou áreas de Breu (#231). */
export interface PortaNaMesa {
  id: string;
  rotulo: string;
  x: number;
  y: number;
  aberta: boolean;
  oculto: boolean;
  acesso: AcessoDaPorta;
  salaId: string | null;
  breuIds: string[];
  tranca: ConfigDaTranca | null;
  estadoTranca: EstadoDaTranca | null;
}

/** Visão do jogador sobre a porta: sem notas/vínculos de breu do mestre nem senha da tranca. */
export type PortaParaJogador = Pick<
  PortaNaMesa,
  'id' | 'rotulo' | 'x' | 'y' | 'aberta' | 'acesso'
> & {
  tranca: TrancaParaJogador | null;
  estadoTranca: EstadoDaTrancaParaJogador | null;
};

/** Uma pista no mapa como o jogador recebe: sem a nota do mestre; não descoberta, só a tarja. */
export type PistaParaJogador =
  | { id: string; x: number; y: number; tamanho?: number; descoberta: false }
  | {
      id: string;
      x: number;
      y: number;
      tamanho?: number;
      descoberta: true;
      titulo: string;
      texto: string;
      imagem: string | null;
    };

/** Uma pista na mão de alguém, com o conteúdo (sem a nota do mestre). */
export interface ItemDoInventario extends PistaComAlguem {
  titulo: string;
  texto: string;
  imagem?: string | null;
}

/**
 * O que uma pessoa recebe da mesa. Para o mestre, é o estado inteiro; para o jogador, sem os
 * tokens que ele não vê, sem salas, guia e escudo, e com as pistas filtradas.
 */
export interface VisaoDaMesa {
  papel: Papel;
  mapa: MapaNaMesa | null;
  tokens: TokenNaMesa[];
  props: PropNaMesa[];
  breu: AreaDoBreu[];
  nevoa: number;
  nevoaAreas: AreaDeNevoa[];
  /** Os moldes de área do mapa (issue 238): todos veem igual. */
  moldes?: MoldeNaMesa[];
  pois: (PoiNaMesa | PoiParaJogador)[];
  passagens: (PassagemNaMesa | PassagemParaJogador)[];
  /** Portas internas no mesmo mapa (#231). */
  portas?: (PortaNaMesa | PortaParaJogador)[];
  /** Itens largados no chão do mapa ativo (issue 242). */
  itensNoChao?: ItemNoChao[];
  /** Pedidos para atravessar: o mestre vê todos; o jogador, só os dele. */
  pedidosDePassagem?: PedidoDePassagem[];
  pistas: (PistaNaMesa | PistaParaJogador)[];
  /** Só o mestre: as pistas do caso, fora dos mapas. */
  pistasDoCaso?: PistaDoCaso[];
  inventario: ItemDoInventario[];
  combate?: EstadoDoCombate | null;
  trilha: TrilhaTocando | null;
  /** A sessão de jogo aberta agora (todos veem). */
  sessao?: SessaoDeJogo | null;
  /** Recapitular e Compartilhar da cena: o jogador recebe só os próprios pedidos. */
  cena?: EstadoDaCena | null;
  /** Os últimos usos de itens: todos veem (a mesa inteira viu o item ser usado). */
  usosDeItens?: UsoDeItem[];
  /** A iniciativa sendo rolada: o jogador vê quem já rolou e o valor só dos dele. */
  iniciativa?: IniciativaEmAndamento | null;
  /** Grupo dividido (#233): todos sabem se está ligado. */
  grupoDividido?: boolean;
  /** Só o mestre: a cena padrão e onde cada um está, com o grupo dividido. */
  cenaPrincipal?: string | null;
  cenaDe?: Record<string, string>;
  /** Só o mestre. */
  salas?: SalaNaMesa[];
  guia?: string;
  escudo?: string;
}

/** Quem está na mesa agora. */
export interface PresencaNaMesa {
  id: string;
  nome: string;
  papel: Papel;
  personagemId: string | null;
}

/* ---------- Eventos (servidor → cliente) ---------- */

/** A cena de onde veio uma mensagem ou rolagem, com o grupo dividido (#233). */
export interface CenaDeOrigem {
  id: string;
  nome: string;
}

export type EventoDaMesaSemSeq =
  | { type: 'mesa.estado'; estado: VisaoDaMesa }
  | { type: 'presence.changed'; online: PresencaNaMesa[] }
  | { type: 'character.changed'; campanhaId: string; personagemId: string; removido: boolean }
  /** O mestre excluiu o caso: a mesa fecha para todos. */
  | EventoCasoExcluido
  | { type: 'token.moved'; tokenId: string; x: number; y: number }
  /** Posição durante o arrasto: não grava. */
  | { type: 'token.dragging'; tokenId: string; x: number; y: number }
  /** Criado, mudado ou (com `token: null`) removido; ou sumiu da vista de quem recebe. */
  | { type: 'token.changed'; tokenId: string; token: TokenNaMesa | null }
  | { type: 'prop.changed'; propId: string; prop: PropNaMesa | null }
  /** Posição do prop durante o arrasto: não grava. */
  | { type: 'prop.dragging'; propId: string; x: number; y: number }
  | { type: 'darkness.changed'; breu: AreaDoBreu[] }
  /** O mestre mudou o nível da névoa da Membrana. */
  | { type: 'mist.changed'; nivel: number }
  /** O mestre desenhou, ajustou ou apagou uma área de névoa (a lista inteira, que é curta). */
  | { type: 'mist.areasChanged'; areas: AreaDeNevoa[] }
  /** Os moldes de área do mapa mudaram (issue 238): todos veem igual. */
  | { type: 'template.changed'; moldes: MoldeNaMesa[] }
  /** Troca de mapa: logo depois, cada um recebe um `mesa.estado` com o mapa novo inteiro. */
  | { type: 'map.activated'; mapa: MapaNaMesa | null }
  /** A grade do mapa ativo mudou. */
  | { type: 'map.changed'; mapa: MapaNaMesa }
  | { type: 'room.updated'; salaId: string; sala: SalaNaMesa | null }
  | { type: 'poi.changed'; poiId: string; poi: PoiNaMesa | PoiParaJogador | null }
  /** Passagem criada, mudada ou (com `passagem: null`) apagada; ou sumiu da vista de quem recebe. */
  | {
      type: 'portal.changed';
      passagemId: string;
      passagem: PassagemNaMesa | PassagemParaJogador | null;
    }
  /** A lista de pedidos para atravessar mudou (o jogador recebe só os dele). */
  | { type: 'portal.requestsChanged'; pedidos: PedidoDePassagem[] }
  /** Porta interna criada, alterada, aberta/fechada ou (`porta: null`) apagada (#231). */
  | {
      type: 'door.changed';
      portaId: string;
      porta: PortaNaMesa | PortaParaJogador | null;
    }
  | { type: 'clue.changed'; pistaId: string; pista: PistaNaMesa | PistaParaJogador | null }
  /** Uma pista do caso (fora dos mapas) mudou, entrou ou saiu. Só o mestre recebe. */
  | { type: 'clue.caseChanged'; pistaId: string; pista: PistaDoCaso | null }
  | { type: 'clue.received'; item: ItemDoInventario }
  | { type: 'clue.revoked'; pistaId: string; personagemId: string }
  | { type: 'clue.presented'; item: ItemDoInventario }
  | {
      type: 'dice.rolled';
      autorId: string;
      expressao: string;
      dados: number[];
      total: number;
      secreta: boolean;
      /** Com o grupo dividido, a cena de onde veio. */
      cena?: CenaDeOrigem;
    }
  | {
      type: 'test.resolved';
      registro: RegistroDeTeste;
      /** Rolado num ataque: o cartão do ataque conta o resultado, sem o pop-up nem o cartão do teste. */
      doAtaque?: true;
      /** Com o grupo dividido, a cena de onde veio. */
      cena?: CenaDeOrigem;
    }
  /** O mestre definiu a DT de um teste rolado sem ela: o registro com o veredito. Só o mestre recebe. */
  | { type: 'test.judged'; registro: RegistroDeTeste }
  | {
      type: 'poi.infoRevealed';
      poiId: string;
      personagemIds: string[];
      texto: string;
      infoIds?: string[];
      autorId?: string;
    }
  | {
      type: 'poi.lockChanged';
      poiId: string;
      poiNome: string;
      estado: 'aberta' | 'emperrada';
      motivo: 'chave' | 'destrancar' | 'arrombar' | 'tentativas';
      autorId: string;
      em: string;
    }
  /** A tranca de uma passagem abriu ou emperrou: vai para o registro da sessão. */
  | {
      type: 'portal.lockChanged';
      passagemId: string;
      rotulo: string;
      estado: 'aberta' | 'emperrada';
      motivo: 'chave' | 'destrancar' | 'arrombar' | 'tentativas';
      autorId: string;
      em: string;
    }
  /** A tranca de uma porta interna abriu ou emperrou: vai para o registro da sessão (#231). */
  | {
      type: 'door.lockChanged';
      portaId: string;
      rotulo: string;
      estado: 'aberta' | 'emperrada';
      motivo: 'chave' | 'destrancar' | 'arrombar' | 'tentativas';
      autorId: string;
      em: string;
    }
  /** Tocou outra faixa ou parou: vai para o registro (RF-74). */
  | { type: 'audio.changed'; trilha: TrilhaTocando | null }
  /** O mestre mudou o volume da mesa: não vai para o registro. */
  | { type: 'audio.volumeChanged'; volume: number }
  | {
      type: 'chat.message';
      id: string;
      autorId: string;
      texto: string;
      /** Sussurro: o destinatário. */
      para: string | null;
      narracao: boolean;
      /** ISO. */
      em: string;
      /** Com o grupo dividido, a cena de onde veio. */
      cena?: CenaDeOrigem;
    }
  /**
   * Grupo dividido (#233) ligado, desligado ou alguém mudou de cena. O jogador recebe só se está
   * ligado; quem mudou de cena recebe, logo depois, um `mesa.estado` com a cena nova.
   */
  | {
      type: 'group.scenesChanged';
      grupoDividido: boolean;
      cenaPrincipal: string | null;
      cenaDe: Record<string, string>;
    }
  // Legado: as rodadas fora do combate saíram, mas o registro de sessões antigas ainda as tem.
  | { type: 'round.started'; numero: number }
  | { type: 'round.acted'; userId: string }
  | { type: 'combat.updated'; combate: EstadoDoCombate | null }
  | { type: 'combat.started'; rodada: number; participantes: number }
  | { type: 'combat.roundChanged'; rodada: number }
  | { type: 'combat.ended'; rodada: number }
  /** A iniciativa sendo rolada mudou (alguém rolou, começou ou foi cancelada). */
  | { type: 'combat.initiativeChanged'; iniciativa: IniciativaEmAndamento | null }
  /** O combate começou: como saiu a iniciativa de cada um. Vai para o registro. */
  | { type: 'combat.initiativesRolled'; resultados: ResultadoDeIniciativa[] }
  /**
   * PV ou PD de um participante mudou pela mesa (#234). O jogador recebe `aplicado` e
   * `esgotamento` só do próprio personagem.
   */
  | {
      type: 'combat.vitalsChanged';
      registroId: string;
      participanteId: string;
      nome: string;
      campo: 'pv' | 'pd';
      aplicado?: number;
      origem: string | null;
      efeitos: EfeitoDaVida[];
      /** Ficou Perturbado pela 1ª vez: o d12 rolado pelo servidor. */
      esgotamento?: { d12: number; nome: string; efeito: string };
    }
  | { type: 'combat.vitalsUndone'; registroId: string; participanteId: string; nome: string }
  /** As condições mudaram sozinhas (#237): venceram, levaram a ação, saíram depois do ataque. */
  | { type: 'combat.conditionsChanged'; mudancas: MudancaDeCondicao[] }
  /**
   * Um ataque foi resolvido (#235): quem atacou quem, com o quê, as rolagens, a reação e o cálculo
   * do dano. `aplicado` diz se o dano já entrou (modo automático) ou espera o mestre.
   */
  | {
      type: 'combat.attackResolved';
      ataqueId: string;
      atacanteId: string;
      atacanteNome: string;
      alvoId: string;
      alvoNome: string;
      arma: string;
      reacao: ReacaoOp2;
      ataque: RolagemDoAtaque;
      defesa: RolagemDoAtaque | null;
      acertou: boolean;
      sofreId: string | null;
      sofreNome: string | null;
      dt: number | null;
      calculo: CalculoMostrado | null;
      dano: number;
      automatico?: boolean;
      execucao?: boolean;
      /** Arma atroz (Cap. 6): o crítico deixou quem sofre Sangrando. */
      sangrando?: boolean;
      aplicado: boolean;
    }
  | {
      type: 'board.pinged';
      autorId: string;
      x: number;
      y: number;
      /** O mestre puxou a câmera de todos para o ponto (issue 244). */
      puxarCamera?: true;
    }
  /** Alguém usou um item, ou o uso foi aplicado ou desfeito (issue 240): vai para o registro. */
  | { type: 'item.used'; uso: UsoDeItem }
  /** Alguém compartilhou o cartão de um item da ficha no chat/registro (issue 242). */
  | {
      type: 'item.shared';
      autorId: string;
      em: string;
      personagemId: string;
      personagemNome: string;
      item: ItemDaFicha;
    }
  /** Alguém transferiu um item para outro personagem do caso (issue 242). */
  | {
      type: 'item.transferred';
      autorId: string;
      em: string;
      origemPersonagemId: string;
      origemNome: string;
      destinoPersonagemId: string;
      destinoNome: string;
      itemId: string;
      itemNome: string;
      /** Aviso de carga do destinatário quando a transferência o deixa acima do limite. */
      sobrecargaDestino?: string;
      /** Ocupação atual e limite do destinatário após receber o item. */
      espacosDestino?: { ocupados: number; maximo: number };
    }
  /** Um item no chão do mapa apareceu, mudou ou foi recolhido (issue 242). */
  | { type: 'item.groundChanged'; itemChaoId: string; itemNoChao: ItemNoChao | null }
  /** Alguém largou um item da ficha no mapa (issue 242): vai para o registro. */
  | {
      type: 'item.dropped';
      autorId: string;
      em: string;
      personagemId: string;
      personagemNome: string;
      itemChaoId: string;
      itemNome: string;
    }
  /** Alguém recolheu um item do chão do mapa (issue 242): vai para o registro. */
  | {
      type: 'item.pickedUp';
      autorId: string;
      em: string;
      personagemId: string;
      personagemNome: string;
      itemChaoId: string;
      itemId: string;
      itemNome: string;
      sobrecarga?: string;
      espacos?: { ocupados: number; maximo: number };
    }
  /** Um personagem conjurou um ritual (#236): vai para o registro. Rituais são vistos (Cap. 6). */
  | {
      type: 'ritual.performed';
      personagemId: string;
      personagemNome: string;
      ritualId: string;
      ritualNome: string;
      /** O PD pago. */
      custo: number;
      /** Poder do flagelo: o PV pago no lugar do PD. */
      custoPv?: number;
      /** Acelerar ritual: saiu como ação menor. */
      acelerado?: true;
      ampliado: boolean;
      semKit: boolean;
      autorId: string;
      em: string;
      /** O que o ritual faz, do livro: vai no aviso de quem conjurou e no registro. */
      efeito?: string;
      /**
       * O teste do ritual (Emoção + Ocultismo), quando ele pede resistência. A DT e o veredito são
       * do mestre: o jogador recebe só o total.
       */
      teste?: { total: number; dt?: number; critico?: boolean; falhaCritica?: boolean };
      /** Os nomes de quem o ritual atingiu (resiste na área) ou curou. */
      alvos?: string[];
      /** A cura que saiu (Cicatrização, Transfusão vital). */
      cura?: number;
      /** Pagou +1 PD pela Sobrecarga (Esgotamento mental 10). */
      sobrecarga?: true;
      /** Ritual de Medo: a Disciplina DT 10 e o dano mental de quem falhou. */
      medo?: { total: number; passou: boolean; dano?: number };
      /** Dissipar ritual: os rituais ativos que encerrou e os que resistiram. */
      dissipar?: { ritualNome: string; dissipado: boolean }[];
    }
  /** Um ritual ativo acabou (Cap. 6): sem sustentar, no máximo de rodadas, por dano, dissipado. */
  | {
      type: 'ritual.ended';
      ritualNome: string;
      personagemNome: string;
      motivo: FimDoRitual;
      em: string;
    }
  /** O mestre escolheu o que saiu errado na falha crítica de um ritual (Cap. 6). */
  | {
      type: 'ritual.mishap';
      personagemNome: string;
      ritualNome: string;
      escolha: EscolhaDoRitualErrado;
      /** "O ritual atinge Bia.", "Davi sofre 4 de dano mental." */
      texto: string;
      autorId: string;
      em: string;
    }
  /** Alguém usou um poder paranormal (Cap. 6): vai a todos e ao registro. */
  | {
      type: 'power.used';
      personagemId: string;
      personagemNome: string;
      poderId: string;
      poderNome: string;
      /** O PD e o PV pagos. */
      pd: number;
      pv: number;
      /** O efeito, do livro. */
      efeito: string;
      /** Os nomes de quem o poder atingiu. */
      alvos?: string[];
      /** O que o mestre aplica à mão (o app não automatiza). */
      aviso?: string;
      autorId: string;
      em: string;
    }
  /** O mestre abriu ou encerrou uma sessão de jogo: vão para o registro e para a linha do tempo. */
  | { type: 'session.started'; sessao: SessaoDeJogo }
  | { type: 'session.ended'; numero: number; em: string }
  /** Recapitular ou Compartilhar mudou: pedido novo, julgado, acerto ou cena nova. */
  | { type: 'scene.changed'; cena: EstadoDaCena }
  | {
      type: 'group.testRequested';
      autorId: string;
      periciaId: PericiaOp2;
      /** Só o mestre recebe: para o jogador, a DT é segredo. */
      dt?: number;
    };

/** Todo evento leva o número de sequência da mesa: chegam e se aplicam nessa ordem. */
export type EventoDaMesa = EventoDaMesaSemSeq & { seq: number };
export type TipoDeEvento = EventoDaMesa['type'];

/** Vem de uma rota HTTP (DELETE /campanhas/:id) e vai para a sala antes de ela fechar. */
export interface EventoCasoExcluido {
  type: 'campaign.deleted';
  campanhaId: string;
}

/* ---------- Socket.IO ---------- */

export type RespostaDoComando = { ok: true } | { ok: false; motivo: string };

/** O que o cliente emite. Use como `Socket<EventosDoServidor, EventosDoCliente>`. */
export interface EventosDoCliente {
  cmd: (comando: ComandoDaMesa, responder: (resposta: RespostaDoComando) => void) => void;
}

/** O que o servidor emite. */
export interface EventosDoServidor {
  evt: (evento: EventoDaMesa) => void;
}

/** O que o cliente manda no handshake: `io({ auth: { campanhaId } })`. */
export interface AutenticacaoDaMesa {
  campanhaId: string;
}

/** Por que a conexão foi recusada: vem em `connect_error`, em `erro.data`. */
export interface RecusaDaConexao {
  codigo: 'NAO_AUTENTICADO' | 'CASO_NAO_ENCONTRADO' | 'ORIGEM_INVALIDA';
  mensagem: string;
}

/* ---------- Mapas do caso (rotas HTTP) ---------- */

/** O mapa enviado entra com até 20 MB. */
export const LIMITE_DO_MAPA_ENVIADO = 20 * 1024 * 1024;
/** Depois de convertido, o lado maior fica com no máximo 4096 px. */
export const LADO_MAXIMO_DO_MAPA = 4096;

/** Contagens resumidas de uma cena (GET /api/campanhas/:id/mapas). */
export interface ResumoDaCena {
  passagens: number;
  pois: number;
  npcs: number;
}

/** Aresta resumida entre duas cenas no mapa de conexões (GET /api/campanhas/:id/mapas). */
export interface ConexaoDeCena {
  id: string;
  origemMapaId: string;
  destinoMapaId: string;
  rotulo: string;
  icone: IconeDaPassagem;
  oculto: boolean;
  trancada: boolean;
  acesso: AcessoDaPassagem;
}

/** Um mapa na lista do mestre (GET /api/campanhas/:id/mapas). */
export interface MapaDoCaso {
  id: string;
  nome: string;
  imagem: string;
  largura: number;
  altura: number;
  grade: GradeDoMapa;
  tipo: TipoDeCena;
  /** A cena de dentro da qual esta fica (Hospital › Necrotério), ou nula na raiz. */
  paiId: string | null;
  /** É o mapa que está na mesa agora. */
  ativo: boolean;
  /** Névoa da Membrana guardada na cena (0–100), ou nula (#231). */
  nevoa?: number | null;
  /** Ambiente sonoro automático da cena (#231). */
  ambiente?: IdDeAmbientePronto | null;
  /** ISO. */
  criadoEm: string;
  /** Contagens de passagens, pontos de interesse e NPCs na cena (#232). */
  resumo?: ResumoDaCena;
}

/**
 * As imagens que a mesa recebe além do mapa: a de um token (vira 256 × 256; soltar sobre o mapa,
 * RF-24), a de um prop (até 1024 px, com o fundo transparente; só o mestre) e a de uma pista
 * (até 1600 px, legível ao ampliar; só o mestre).
 */
export const USOS_DE_IMAGEM_DA_MESA = ['token', 'prop', 'pista'] as const;
export type UsoDeImagemDaMesa = (typeof USOS_DE_IMAGEM_DA_MESA)[number];

/* ---------- Registro da sessão (GET /api/campanhas/:id/registro) ---------- */

/** Personagem em uso no caso, para identificar autor, avatar e pistas na mesa. */
export interface PersonagemNaMesa {
  id: string;
  donoId: string;
  nome: string;
  perfil: PerfilOp2 | null;
}

/**
 * Personagem do grupo no Escudo do mestre (RF-61): PV e PD reais da ficha. Só o mestre recebe;
 * a lista da mesa (`PersonagemNaMesa`) também vai aos jogadores e fica sem os recursos.
 */
export interface PersonagemNoEscudo extends PersonagemNaMesa {
  pv: number;
  pvMax: number;
  pd: number;
  pdMax: number;
}

export interface RespostaDoRegistro {
  eventos: EventoDaMesa[];
  personagens: PersonagemNaMesa[];
}
