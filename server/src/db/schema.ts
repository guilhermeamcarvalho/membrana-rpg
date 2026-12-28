// Tabelas do banco. Mudou algo aqui? Gere a migração com `pnpm db:generate` e versione no Git.
// Nunca altere o banco à mão.
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';
import {
  ACESSOS_DE_PASSAGEM,
  ACESSOS_DE_PORTA,
  ICONES_DE_PASSAGEM,
  TIPOS_DE_CENA,
  TIPOS_DE_SISTEMA,
  type Agenda,
  type AreaDoBreu,
  type AreaDeNevoa,
  type DadoDoItem,
  type EstruturaDoItem,
  type ConfigOp2,
  type ConfigDaTranca,
  type DesafioDoPoi,
  type EstadoDaTranca,
  type CenaAberta,
  type EstadoDaMesa,
  type EstadoDoDesafio,
  type EventoDaMesa,
  type Formato,
  type GradeDoMapa,
  type IdDeAmbientePronto,
  type ItemDaFicha,
  type InformacaoDoPoi,
  type NotasDoEscudo,
  type PericiaDoPoi,
  type Preferencias,
  type Ponto,
  type QuadroDePistas,
  type Tom,
} from '@membrana/shared';
import { novoId } from './ids.ts';

const criadoEm = () =>
  integer('criado_em', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch('subsec') * 1000)`);

export const users = sqliteTable('users', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => novoId('usr')),
  nome: text('nome').notNull(),
  /** Nulo para quem só entra pelo Discord e não informou e-mail. */
  email: text('email').unique(),
  /**
   * Quando o e-mail foi confirmado: pelo link enviado no cadastro ou pelo Discord, que já confirma.
   * Nulo: ninguém provou que o e-mail é desta pessoa (o Discord não se liga sozinho à conta).
   */
  emailConfirmadoEm: integer('email_confirmado_em', { mode: 'timestamp_ms' }),
  /**
   * Se a pessoa já recebeu o catálogo pronto de itens na lista "Meus itens" (uma vez só: o que ela
   * excluir depois não volta).
   */
  itensProntosRecebidos: integer('itens_prontos_recebidos', { mode: 'boolean' })
    .notNull()
    .default(false),
  /**
   * A versão do catálogo pronto que a pessoa já recebeu (VERSAO_DO_CATALOGO): os itens que entram
   * no catálogo depois chegam uma vez só, sem trazer de volta o que ela excluiu.
   */
  catalogoDeItens: integer('catalogo_de_itens').notNull().default(0),
  /** Preferências do Perfil (4.18). Lidas com `lerPreferencias`: o que faltar vale o padrão. */
  preferencias: text('preferencias', { mode: 'json' })
    .$type<Partial<Preferencias>>()
    .notNull()
    .default(sql`'{}'`),
  /**
   * Administra o servidor inteiro (página /admin). Só o script `tornar-admin`, rodado no servidor,
   * liga ou desliga: nada no app dá esse poder.
   */
  admin: integer('admin', { mode: 'boolean' }).notNull().default(false),
  /** Quando um administrador bloqueou a conta: ela não entra, e as sessões dela não valem. */
  bloqueadoEm: integer('bloqueado_em', { mode: 'timestamp_ms' }),
  /** A última vez que a pessoa usou o app (atualizada no máximo uma vez por hora). */
  ultimoAcessoEm: integer('ultimo_acesso_em', { mode: 'timestamp_ms' }),
  criadoEm: criadoEm(),
});

/**
 * Cada forma de entrar numa conta. A mesma pessoa pode ter e-mail e Discord.
 * provedor `email`: id_externo é o e-mail em minúsculas e senha_hash é o Argon2.
 * provedor `discord`: id_externo é o id do Discord e senha_hash fica nulo.
 */
export const identities = sqliteTable(
  'identities',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provedor: text('provedor', { enum: ['email', 'discord'] }).notNull(),
    idExterno: text('id_externo').notNull(),
    senhaHash: text('senha_hash'),
    criadoEm: criadoEm(),
  },
  (t) => [
    primaryKey({ columns: [t.provedor, t.idExterno] }),
    index('identities_user').on(t.userId),
    check('identities_provedor', sql`${t.provedor} in ('email', 'discord')`),
  ],
);

/**
 * Códigos de confirmação de e-mail. O link leva um código aleatório; aqui fica só o SHA-256 dele,
 * com o e-mail que ele confirma e a validade.
 */
export const emailTokens = sqliteTable(
  'email_tokens',
  {
    /** SHA-256 (hex) do código que está no link. */
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    expiraEm: integer('expira_em', { mode: 'timestamp_ms' }).notNull(),
    criadoEm: criadoEm(),
  },
  (t) => [index('email_tokens_user').on(t.userId)],
);

/**
 * Links de "esqueci a senha" (4.21). O link leva um código aleatório; aqui fica só o SHA-256
 * dele. Vale 30 minutos e uma vez só: `usadoEm` marca o uso.
 */
export const passwordResets = sqliteTable(
  'password_resets',
  {
    /** SHA-256 (hex) do código que está no link. */
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiraEm: integer('expira_em', { mode: 'timestamp_ms' }).notNull(),
    usadoEm: integer('usado_em', { mode: 'timestamp_ms' }),
    criadoEm: criadoEm(),
  },
  (t) => [index('password_resets_user').on(t.userId)],
);

/**
 * Sessões de login. O cookie leva um token aleatório de 32 bytes; aqui fica só o SHA-256 dele,
 * então quem ler o banco não consegue entrar como ninguém.
 */
export const sessions = sqliteTable(
  'sessions',
  {
    /** SHA-256 (hex) do token que está no cookie. */
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiraEm: integer('expira_em', { mode: 'timestamp_ms' }).notNull(),
    /** "Manter conectado": cookie de 30 dias, renovado com o uso. */
    manter: integer('manter', { mode: 'boolean' }).notNull().default(false),
    criadoEm: criadoEm(),
  },
  (t) => [index('sessions_user').on(t.userId)],
);

/** Os sistemas de jogo (hoje só Ordem Paranormal II). O config é validado pelo schema do shared. */
export const gameSystems = sqliteTable(
  'game_systems',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('sys')),
    nome: text('nome').notNull(),
    tipo: text('tipo', { enum: TIPOS_DE_SISTEMA }).notNull(),
    config: text('config', { mode: 'json' }).$type<ConfigOp2>().notNull(),
  },
  (t) => [check('game_systems_tipo', sql`${t.tipo} in ('op2')`)],
);

export const campaigns = sqliteTable(
  'campaigns',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('cmp')),
    systemId: text('system_id')
      .notNull()
      .references(() => gameSystems.id),
    /** "Caso nº 017": sequência do servidor inteiro, dada na criação. */
    numero: integer('numero').unique(),
    nome: text('nome').notNull(),
    /** A frase que abre o caso, mostrada no cartão. */
    gancho: text('gancho'),
    /** A imagem de capa (nome do arquivo em UPLOADS_DIR). Sem ela, o caso usa a capa padrão. */
    capa: text('capa'),
    /** Que personagens o caso pede ("investigadores da Ordem", "civis em Pequim"). */
    tipoDePersonagens: text('tipo_de_personagens'),
    /** Data e hora da próxima sessão, se já marcada. */
    proximaSessao: integer('proxima_sessao', { mode: 'timestamp_ms' }),
    tom: text('tom').$type<Tom>().notNull().default('horror-investigativo'),
    formato: text('formato').$type<Formato>().notNull().default('campanha-curta'),
    nivelInicial: integer('nivel_inicial').notNull().default(1),
    /** O jogador pode rolar dados de verdade e informar o resultado. */
    dadosFisicos: integer('dados_fisicos', { mode: 'boolean' }).notNull().default(true),
    /** Os jogadores veem as fichas uns dos outros. */
    fichasVisiveis: integer('fichas_visiveis', { mode: 'boolean' }).notNull().default(false),
    /** Quando a mesa costuma se reunir ("toda sexta às 21h"); validado pelo schema do shared. */
    agenda: text('agenda', { mode: 'json' }).$type<Agenda>(),
    /** Preenchido quando o mestre encerra o caso. */
    encerradoEm: integer('encerrado_em', { mode: 'timestamp_ms' }),
    /**
     * Caso de treino do tutorial (de quem o criou, para aprender a mestrar ou a jogar). Não aparece
     * nas listas de casos e de personagens; sair do treino apaga tudo. Nulo num caso de verdade.
     */
    treino: text('treino').$type<'mestre' | 'jogador'>(),
    criadoPor: text('criado_por')
      .notNull()
      .references(() => users.id),
    criadoEm: criadoEm(),
  },
  (t) => [index('campaigns_system').on(t.systemId)],
);

/** Quem está em qual campanha e com que papel. Mestre numa, jogador noutra. */
export const memberships = sqliteTable(
  'memberships',
  {
    campaignId: text('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    papel: text('papel', { enum: ['mestre', 'jogador'] }).notNull(),
    /** Personagem que a pessoa usa nesta campanha. Trocar aqui não mexe nas outras campanhas. */
    characterId: text('character_id').references(() => characters.id, { onDelete: 'set null' }),
    /** Convite usado para entrar (nulo para o mestre): o mestre vê quem ocupou cada vaga. */
    inviteId: text('invite_id').references(() => invites.id, { onDelete: 'set null' }),
    entrouEm: integer('entrou_em', { mode: 'timestamp_ms' }),
  },
  (t) => [
    primaryKey({ columns: [t.campaignId, t.userId] }),
    index('memberships_user').on(t.userId),
    check('memberships_papel', sql`${t.papel} in ('mestre', 'jogador')`),
  ],
);

/** Convite para entrar como jogador: link /c/ERMIDA-3H33 ou só o código. */
export const invites = sqliteTable(
  'invites',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('inv')),
    /** Palavra do nome do caso + 4 caracteres, em maiúsculas: ERMIDA-3H33. */
    codigo: text('codigo').notNull().unique(),
    campaignId: text('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    vagas: integer('vagas').notNull(),
    usados: integer('usados').notNull().default(0),
    expiraEm: integer('expira_em', { mode: 'timestamp_ms' }).notNull(),
    criadoPor: text('criado_por')
      .notNull()
      .references(() => users.id),
    criadoEm: criadoEm(),
  },
  (t) => [
    index('invites_campaign').on(t.campaignId),
    check('invites_vagas', sql`${t.usados} >= 0 and ${t.usados} <= ${t.vagas}`),
  ],
);

/**
 * Personagens. A ficha é JSON com `versao`, validada pelo schema do sistema na entrada e na saída.
 * `campaign_id` é o caso a que o personagem pertence (nulo enquanto está só na lista do dono);
 * qual personagem cada pessoa usa em cada caso fica em `memberships.character_id`.
 */
export const characters = sqliteTable(
  'characters',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('chr')),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    campaignId: text('campaign_id').references(() => campaigns.id, { onDelete: 'set null' }),
    systemId: text('system_id')
      .notNull()
      .references(() => gameSystems.id),
    ficha: text('ficha', { mode: 'json' }).$type<unknown>().notNull(),
    /** Nome do arquivo em UPLOADS_DIR (hash do conteúdo). Os uploads chegam na Fase 2. */
    foto: text('foto'),
    tokenImg: text('token_img'),
    criadoEm: criadoEm(),
    atualizadoEm: integer('atualizado_em', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (t) => [index('characters_owner').on(t.ownerId), index('characters_campaign').on(t.campaignId)],
);

/**
 * Testes de perícia feitos pela ficha: o histórico da aba Histórico. Provisória: na Fase 2 os
 * testes passam a ir para `session_log`, junto com os outros acontecimentos da mesa.
 * `registro` é o resultado como o shared o descreve (RegistroDeTeste, sem os ids e a data).
 */
export const testLog = sqliteTable(
  'test_log',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('tst')),
    characterId: text('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    /** O caso do personagem na hora do teste. */
    campaignId: text('campaign_id').references(() => campaigns.id, { onDelete: 'set null' }),
    /** Quem pediu o teste: o dono ou o mestre. */
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    origem: text('origem', { enum: ['virtual', 'fisico'] }).notNull(),
    registro: text('registro', { mode: 'json' }).$type<unknown>().notNull(),
    criadoEm: criadoEm(),
  },
  (t) => [
    index('test_log_character').on(t.characterId, t.criadoEm),
    check('test_log_origem', sql`${t.origem} in ('virtual', 'fisico')`),
  ],
);

/**
 * Mapas do caso. Só um fica ativo por vez (é o que está na mesa). O breu é do mapa; tokens e
 * props também, em tabelas próprias: apagar o mapa apaga os dois.
 */
export const maps = sqliteTable(
  'maps',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('map')),
    campaignId: text('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    /** Arquivo em UPLOADS_DIR (`<hash>.webp`), já com no máximo 4096 px no lado maior. */
    imagem: text('imagem').notNull(),
    largura: integer('largura').notNull(),
    altura: integer('altura').notNull(),
    grade: text('grade', { mode: 'json' }).$type<GradeDoMapa>().notNull(),
    breu: text('breu', { mode: 'json' })
      .$type<AreaDoBreu[]>()
      .notNull()
      .default(sql`'[]'`),
    /** A névoa por área deste mapa (só visual), como o breu: troca junto com o mapa. */
    nevoaAreas: text('nevoa_areas', { mode: 'json' })
      .$type<AreaDeNevoa[]>()
      .notNull()
      .default(sql`'[]'`),
    ativo: integer('ativo', { mode: 'boolean' }).notNull().default(false),
    /** A cena de dentro da qual esta fica (#229). Apagar a de cima solta as de baixo. */
    parentMapId: text('parent_map_id').references((): AnySQLiteColumn => maps.id, {
      onDelete: 'set null',
    }),
    /** Tática (com grade) ou de exploração/fachada (sem grade). */
    tipo: text('tipo', { enum: TIPOS_DE_CENA }).notNull().default('tatico'),
    /** A névoa da Membrana (0 a 100) da cena: a inicial e, depois, a que estava quando a mesa saiu dela. */
    nevoa: integer('nevoa'),
    /** Ambiente sonoro vinculado à cena (#231): entra automaticamente quando a trilha está ativa. */
    ambiente: text('ambiente').$type<IdDeAmbientePronto>(),
    criadoEm: criadoEm(),
  },
  (t) => [
    index('maps_campaign').on(t.campaignId),
    index('maps_parent').on(t.parentMapId),
    check('maps_tipo', sql`${t.tipo} in ('tatico', 'exploracao')`),
    check('maps_nevoa', sql`${t.nevoa} is null or (${t.nevoa} between 0 and 100)`),
    check(
      'maps_ambiente',
      sql`${t.ambiente} is null or ${t.ambiente} in ('amb:estatica', 'amb:drone', 'amb:chuva', 'amb:coracao')`,
    ),
    // Nunca dois mapas ativos no mesmo caso.
    uniqueIndex('maps_um_ativo')
      .on(t.campaignId)
      .where(sql`${t.ativo} = 1`),
  ],
);

/** Tokens de cada mapa. `x` e `y` são o centro, em pixels do mapa. Sem personagem, é um NPC. */
export const tokens = sqliteTable(
  'tokens',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('tok')),
    mapId: text('map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    /** Apagar o personagem deixa o token no mapa, como NPC. */
    characterId: text('character_id').references(() => characters.id, { onDelete: 'set null' }),
    nome: text('nome').notNull(),
    imagem: text('imagem'),
    x: real('x').notNull(),
    y: real('y').notNull(),
    tamanho: real('tamanho').notNull().default(1),
    oculto: integer('oculto', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [index('tokens_map').on(t.mapId)],
);

/** Props (imagens sobre o mapa). `tamanho` em células, `rotacao` em graus, `ordem` = camada. */
export const props = sqliteTable(
  'props',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('prp')),
    mapId: text('map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    imagem: text('imagem').notNull(),
    x: real('x').notNull(),
    y: real('y').notNull(),
    tamanho: real('tamanho').notNull().default(1),
    rotacao: real('rotacao').notNull().default(0),
    travado: integer('travado', { mode: 'boolean' }).notNull().default(false),
    ordem: integer('ordem').notNull().default(0),
  },
  (t) => [index('props_map').on(t.mapId)],
);

/** Salas desenhadas sobre o mapa (só o mestre vê, #82). */
export const rooms = sqliteTable(
  'rooms',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('rom')),
    mapId: text('map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    area: text('area', { mode: 'json' }).$type<Ponto[]>().notNull(),
    notasMestre: text('notas_mestre').notNull().default(''),
  },
  (t) => [index('rooms_map').on(t.mapId)],
);

/** Pontos de interesse (tabela única na mesa e no escudo, #83). */
export const pois = sqliteTable(
  'pois',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('poi')),
    mapId: text('map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    roomId: text('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    numero: integer('numero').notNull(),
    nome: text('nome').notNull(),
    descricao: text('descricao').notNull().default(''),
    x: real('x').notNull(),
    y: real('y').notNull(),
    pericias: text('pericias', { mode: 'json' })
      .$type<PericiaDoPoi[]>()
      .notNull()
      .default(sql`'[]'`),
    informacoes: text('informacoes', { mode: 'json' })
      .$type<InformacaoDoPoi[]>()
      .notNull()
      .default(sql`'[]'`),
    desafio: text('desafio', { mode: 'json' }).$type<DesafioDoPoi>(),
    contextoMestre: text('contexto_mestre').notNull().default(''),
    destinoMapId: text('destino_map_id').references(() => maps.id, { onDelete: 'set null' }),
    /** Escondido dos jogadores até o mestre revelar. */
    oculto: integer('oculto', { mode: 'boolean' }).notNull().default(false),
    /**
     * O token de NPC a que o ponto está preso. Sem chave estrangeira de propósito: os tokens do
     * mapa são apagados e gravados de novo a cada salvamento, e um `ON DELETE` levaria o ponto (e
     * as descobertas dele) junto. Apagar o token pela mesa apaga o ponto (comandos/tokens.ts).
     */
    tokenId: text('token_id'),
  },
  (t) => [index('pois_map').on(t.mapId)],
);

/**
 * Passagens entre cenas (#230): um ponto no mapa de origem que leva a outra cena do caso. Apagar
 * qualquer uma das duas cenas apaga a passagem.
 */
export const mapPortals = sqliteTable(
  'map_portals',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('prt')),
    mapId: text('map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    destinoMapId: text('destino_map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    rotulo: text('rotulo').notNull(),
    icone: text('icone', { enum: ICONES_DE_PASSAGEM }).notNull().default('porta'),
    x: real('x').notNull(),
    y: real('y').notNull(),
    /** O polígono clicável da passagem desenhada; nulo na de ponto. */
    area: text('area', { mode: 'json' }).$type<Ponto[]>(),
    /** Onde o grupo aparece na cena de destino: os dois, ou nenhum (o padrão). */
    destinoX: real('destino_x'),
    destinoY: real('destino_y'),
    trazerGrupo: integer('trazer_grupo', { mode: 'boolean' }).notNull().default(true),
    oculto: integer('oculto', { mode: 'boolean' }).notNull().default(false),
    acesso: text('acesso', { enum: ACESSOS_DE_PASSAGEM }).notNull().default('mestre'),
    /** A tranca da passagem (a mesma do ponto de interesse); nula quando não tem. */
    tranca: text('tranca', { mode: 'json' }).$type<ConfigDaTranca>(),
    /** A senha, as tentativas e o arrombar da tranca; nulo quando não tem. */
    estadoTranca: text('estado_tranca', { mode: 'json' }).$type<EstadoDaTranca>(),
  },
  (t) => [
    index('map_portals_map').on(t.mapId),
    // Apagar a cena de destino (cascade) sem varrer a tabela.
    index('map_portals_destino').on(t.destinoMapId),
    check(
      'map_portals_icone',
      sql`${t.icone} in ('porta', 'escada', 'elevador', 'entrada', 'saida', 'passagem')`,
    ),
    check('map_portals_acesso', sql`${t.acesso} in ('mestre', 'pedir', 'livre')`),
  ],
);

/**
 * Portas internas ligadas ao Breu (#231): ponto clicável no mesmo mapa vinculado a uma sala ou a
 * áreas de Breu; abrir a porta revela automaticamente o Breu vinculado.
 */
export const mapDoors = sqliteTable(
  'map_doors',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('dor')),
    mapId: text('map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    rotulo: text('rotulo').notNull(),
    x: real('x').notNull(),
    y: real('y').notNull(),
    aberta: integer('aberta', { mode: 'boolean' }).notNull().default(false),
    oculto: integer('oculto', { mode: 'boolean' }).notNull().default(false),
    acesso: text('acesso', { enum: ACESSOS_DE_PORTA }).notNull().default('livre'),
    salaId: text('sala_id').references(() => rooms.id, { onDelete: 'set null' }),
    breuIds: text('breu_ids', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    tranca: text('tranca', { mode: 'json' }).$type<ConfigDaTranca>(),
    estadoTranca: text('estado_tranca', { mode: 'json' }).$type<EstadoDaTranca>(),
  },
  (t) => [
    index('map_doors_map').on(t.mapId),
    check('map_doors_acesso', sql`${t.acesso} in ('mestre', 'livre')`),
  ],
);

/** Itens da ficha largados no chão do mapa (issue 242). Persistem com a cena. */
export const mapDroppedItems = sqliteTable(
  'map_dropped_items',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('drp')),
    mapId: text('map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    x: real('x').notNull(),
    y: real('y').notNull(),
    item: text('item', { mode: 'json' }).$type<ItemDaFicha>().notNull(),
    largadoPorNome: text('largado_por_nome'),
    em: text('em').notNull(),
  },
  (t) => [index('map_dropped_items_map').on(t.mapId)],
);

/** Descobertas salvas por campanha (#86): o que o grupo já revelou de cada ponto de interesse. */
export const poiDiscoveries = sqliteTable(
  'poi_discoveries',
  {
    campaignId: text('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    poiId: text('poi_id')
      .notNull()
      .references(() => pois.id, { onDelete: 'cascade' }),
    infoId: text('info_id').notNull(),
    por: text('por').references(() => users.id, { onDelete: 'set null' }),
    em: integer('em', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (t) => [
    primaryKey({ columns: [t.campaignId, t.poiId, t.infoId] }),
    // A chave começa pelo caso: sem este índice, apagar um POI (cascade) varre a tabela.
    index('poi_discoveries_poi').on(t.poiId),
  ],
);

/** Estado dos desafios de acesso por campanha (#84): tentativas, progresso e se está travado. */
export const poiChallenges = sqliteTable(
  'poi_challenges',
  {
    campaignId: text('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    poiId: text('poi_id')
      .notNull()
      .references(() => pois.id, { onDelete: 'cascade' }),
    estado: text('estado', { mode: 'json' }).$type<EstadoDoDesafio>().notNull(),
    atualizadoEm: integer('atualizado_em', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (t) => [
    primaryKey({ columns: [t.campaignId, t.poiId] }),
    // A chave começa pelo caso: sem este índice, apagar um POI (cascade) varre a tabela.
    index('poi_challenges_poi').on(t.poiId),
  ],
);

/** Pistas colocadas no mapa pelo mestre (#87). */
export const clues = sqliteTable(
  'clues',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('pst')),
    /** O mapa onde a pista está; nulo na pista do caso (fora dos mapas). */
    mapId: text('map_id').references(() => maps.id, { onDelete: 'cascade' }),
    /** O caso da pista: as do caso não têm mapa para dizer de quem são. */
    campaignId: text('campaign_id').references(() => campaigns.id, { onDelete: 'cascade' }),
    titulo: text('titulo').notNull(),
    texto: text('texto').notNull().default(''),
    imagem: text('imagem'),
    tamanho: real('tamanho').notNull().default(1),
    notaMestre: text('nota_mestre').notNull().default(''),
    x: real('x').notNull(),
    y: real('y').notNull(),
    visivel: integer('visivel', { mode: 'boolean' }).notNull().default(false),
    manterVisivel: integer('manter_visivel', { mode: 'boolean' }).notNull().default(false),
    descoberta: integer('descoberta', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [index('clues_map').on(t.mapId), index('clues_campaign').on(t.campaignId)],
);

/** Quem tem cada pista no inventário e se já foi apresentada ao grupo (#87, #89). */
export const clueHolders = sqliteTable(
  'clue_holders',
  {
    clueId: text('clue_id')
      .notNull()
      .references(() => clues.id, { onDelete: 'cascade' }),
    characterId: text('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    apresentada: integer('apresentada', { mode: 'boolean' }).notNull().default(false),
    em: text('em').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.clueId, t.characterId] }),
    index('clue_holders_character').on(t.characterId),
  ],
);

/** Músicas que o mestre enviou ao caso para a trilha sonora (RF-71). */
/**
 * Itens que o mestre cadastrou: são dele, e aparecem no Escudo de todos os casos que ele mestra,
 * ao lado do catálogo pronto. Entregar à ficha copia o item para o inventário dela.
 */
export const gmItems = sqliteTable(
  'gm_items',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('itm')),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    categoria: text('categoria').notNull().default(''),
    espacos: integer('espacos').notNull().default(1),
    descricao: text('descricao').notNull().default(''),
    /** Os dados ligados ao item (numa arma, o do teste e o do dano). */
    dados: text('dados', { mode: 'json' })
      .$type<DadoDoItem[]>()
      .notNull()
      .default(sql`'[]'`),
    /**
     * Ações, cargas, passivo e maldição (issue 239). Nulo só nos itens de antes da estrutura: os
     * do catálogo pronto ganham a dele na próxima leitura, os outros ficam com `{}`.
     */
    estrutura: text('estrutura', { mode: 'json' }).$type<EstruturaDoItem>(),
    criadoEm: integer('criado_em', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (t) => [index('gm_items_owner').on(t.ownerId)],
);

export const tracks = sqliteTable(
  'tracks',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('trk')),
    campaignId: text('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    /** `<hash>.mp3`, `.ogg` ou `.wav`, na pasta de uploads. */
    arquivo: text('arquivo').notNull(),
    criadoEm: integer('criado_em', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (t) => [index('tracks_campaign').on(t.campaignId), index('tracks_arquivo').on(t.arquivo)],
);

/**
 * O que uma cena aberta ao lado da principal (grupo dividido, #233) guarda além do que vai nas
 * tabelas do mapa.
 */
export type RestoDaCena = Pick<
  CenaAberta,
  'combate' | 'cena' | 'pedidosDePassagem' | 'moldes' | 'itensQueFeriramNaCena'
>;

/** O que a mesa guarda além do mapa ativo e das pistas (estes ficam em tabelas próprias). */
export type RestoDaMesa = Omit<
  EstadoDaMesa,
  | 'mapa'
  | 'tokens'
  | 'props'
  | 'breu'
  | 'nevoaAreas'
  | 'salas'
  | 'pois'
  | 'passagens'
  | 'pistas'
  | 'pistasDoCaso'
  | 'comAlguem'
  | 'outrasCenas'
> & {
  /** As outras cenas abertas com o grupo dividido: o conteúdo é relido do mapa ao carregar. */
  outrasCenas?: Record<string, RestoDaCena>;
};

/**
 * O resto do estado de cada mesa ao vivo (combate, trilha, salas, pistas...), salvo junto com o
 * mapa ativo no máximo 1 s depois de uma mudança. `seq` é o último número de evento.
 */
export const tableStates = sqliteTable('table_states', {
  campaignId: text('campaign_id')
    .primaryKey()
    .references(() => campaigns.id, { onDelete: 'cascade' }),
  estado: text('estado', { mode: 'json' }).$type<RestoDaMesa>().notNull(),
  seq: integer('seq').notNull(),
  atualizadoEm: integer('atualizado_em', { mode: 'timestamp_ms' }).notNull(),
});

/**
 * Registro da sessão: os eventos importantes da mesa (rolagens, testes, pistas apresentadas,
 * conversa, rodada do combate, mudança de cena e de trilha), para a aba Acontecimentos e o resumo.
 * Guarda o evento inteiro; quem lê filtra pelo que cada pessoa pode ver.
 */
export const sessionLog = sqliteTable(
  'session_log',
  {
    campaignId: text('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    tipo: text('tipo').notNull(),
    dados: text('dados', { mode: 'json' }).$type<EventoDaMesa>().notNull(),
    em: integer('em', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (t) => [primaryKey({ columns: [t.campaignId, t.seq] })],
);

/** Notas, ameaças, relógios e segredos do Escudo do mestre (#92, #93). Só o mestre lê e edita. */
export const gmNotes = sqliteTable('gm_notes', {
  campaignId: text('campaign_id')
    .primaryKey()
    .references(() => campaigns.id, { onDelete: 'cascade' }),
  notas: text('notas', { mode: 'json' }).$type<NotasDoEscudo>().notNull(),
  atualizadoEm: integer('atualizado_em', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch('subsec') * 1000)`),
});

/**
 * Diário do caso (4.05): por sessão, a anotação de cada pessoa (`nota`, só ela vê) e o resumo do
 * mestre (`resumo`, que todos veem depois de publicado). Uma linha por sessão, autor e tipo.
 */
export const sessionDiary = sqliteTable(
  'session_diary',
  {
    campaignId: text('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    /** O número da sessão (session.started no registro). */
    sessao: integer('sessao').notNull(),
    autorId: text('autor_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tipo: text('tipo', { enum: ['nota', 'resumo'] }).notNull(),
    texto: text('texto').notNull().default(''),
    /** Só no resumo: nulo é rascunho. */
    publicadoEm: integer('publicado_em', { mode: 'timestamp_ms' }),
    atualizadoEm: integer('atualizado_em', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.campaignId, t.sessao, t.autorId, t.tipo] }),
    check('session_diary_tipo', sql`${t.tipo} in ('nota', 'resumo')`),
  ],
);

/** Objetivos do caso (4.07): o mestre escreve e marca; todos veem. */
export const caseObjectives = sqliteTable(
  'case_objectives',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => novoId('obj')),
    campaignId: text('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    texto: text('texto').notNull(),
    feito: integer('feito', { mode: 'boolean' }).notNull().default(false),
    criadoEm: criadoEm(),
  },
  (t) => [index('case_objectives_campaign').on(t.campaignId)],
);

/** Quadro de pistas do grupo (4.06): posições, barbantes e anotações, um por caso. */
export const clueBoards = sqliteTable('clue_boards', {
  campaignId: text('campaign_id')
    .primaryKey()
    .references(() => campaigns.id, { onDelete: 'cascade' }),
  quadro: text('quadro', { mode: 'json' }).$type<QuadroDePistas>().notNull(),
  atualizadoEm: integer('atualizado_em', { mode: 'timestamp_ms' }).notNull(),
});
