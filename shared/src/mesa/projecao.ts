// O que cada pessoa recebe da mesa (aba Arquitetura técnica, "O que cada um recebe"). Segredo só
// escondido na tela não é segredo: o jogador nunca recebe o que não pode ver (nem token nem prop
// sob o breu), nem no estado inicial, nem na reconexão, nem em evento nenhum. O mestre recebe tudo.
// Campo secreto novo? Trate aqui e acrescente o segredo em projecao.test.ts.
import { sobBreu } from './breu.ts';
import type { Papel } from '../permissoes.ts';
import { ehEstadoDaTranca } from '../regras/op2/desafios.ts';
import { examinarGratis } from '../regras/op2/investigacao.ts';
import { estadoDeSaude } from '../regras/op2/vida.ts';
import { registroParaJogador, type RegistroDeTeste } from '../schemas/teste-op2.ts';
import {
  cenaVazia,
  type DesafioParaJogador,
  type EstadoDaCena,
  type EstadoDaMesa,
  type EfeitoEmArea,
  type EstadoDoCombate,
  type EstadoDoDesafioParaJogador,
  type EventoDaMesa,
  type IniciativaEmAndamento,
  type ItemDoInventario,
  type ItemNoChao,
  type ResultadoDeIniciativa,
  type PistaNaMesa,
  type ParticipanteDoCombate,
  type PassagemNaMesa,
  type PassagemParaJogador,
  type PedidoDePassagem,
  type PistaParaJogador,
  type PoiNaMesa,
  type PoiParaJogador,
  type PortaNaMesa,
  type PortaParaJogador,
  type PropNaMesa,
  type TokenNaMesa,
  type UltimoAtaque,
  type VisaoDaMesa,
} from '../schemas/mesa.ts';

/** Quem vai receber: o papel e o personagem vêm da conexão. */
export interface Espectador {
  id: string;
  papel: Papel;
  personagemId: string | null;
}

/** O jogador vê o próprio token sempre; os outros, se não estiverem ocultos nem sob o breu. */
export function tokenVisivel(quem: Espectador, token: TokenNaMesa, estado: EstadoDaMesa): boolean {
  if (quem.papel === 'mestre') return true;
  if (token.donoId !== null && token.donoId === quem.id) return true;
  return !token.oculto && !sobBreu(estado.breu, token);
}

/** O jogador vê o prop que não está sob o breu (vale o centro dele, como no token). */
export function propVisivel(quem: Espectador, prop: PropNaMesa, estado: EstadoDaMesa): boolean {
  return quem.papel === 'mestre' || !sobBreu(estado.breu, prop);
}

/** Pista no mapa para o jogador: oculta ou sob o breu some; não descoberta, só a tarja; nunca a nota do mestre. */
export function pistaParaJogador(
  pista: PistaNaMesa,
  estado?: Pick<EstadoDaMesa, 'breu'>,
): PistaParaJogador | null {
  if (!pista.visivel) return null;
  if (estado && sobBreu(estado.breu, pista)) return null;
  const { id, x, y } = pista;
  const tamanho = pista.tamanho;
  if (!pista.descoberta) {
    return { id, x, y, ...(tamanho !== undefined && { tamanho }), descoberta: false };
  }
  return {
    id,
    x,
    y,
    ...(tamanho !== undefined && { tamanho }),
    descoberta: true,
    titulo: pista.titulo,
    texto: pista.texto,
    imagem: pista.imagem ?? null,
  };
}

/** O teste como o jogador recebe: sem DT e veredito; os efeitos, só se o personagem for o dele. */
function registroDoTeste(quem: Espectador, registro: RegistroDeTeste): RegistroDeTeste {
  const dono = quem.personagemId !== null && quem.personagemId === registro.personagemId;
  return registroParaJogador(registro, { dono });
}

/**
 * O jogador vê o ponto de interesse que o mestre não escondeu e que não está sob o breu (como as
 * pistas, RF-41).
 */
export function poiVisivel(
  quem: Espectador,
  poi: PoiNaMesa,
  estado: Pick<EstadoDaMesa, 'breu' | 'tokens'>,
) {
  return quem.papel === 'mestre' || !poiEscondidoDoJogador(poi, estado);
}

/**
 * Escondido pelo mestre ou sob o breu. O ponto preso a um NPC segue o token: some quando o token
 * está oculto, sob o breu ou fora do mapa.
 */
export function poiEscondidoDoJogador(
  poi: PoiNaMesa,
  estado: Pick<EstadoDaMesa, 'breu' | 'tokens'>,
): boolean {
  if (poi.oculto) return true;
  if (!poi.tokenId) return sobBreu(estado.breu, poi);
  const token = estado.tokens.find((t) => t.id === poi.tokenId);
  return !token || token.oculto || sobBreu(estado.breu, token);
}

/**
 * Ponto de interesse para o jogador: sem contextoMestre e sem DT nenhuma. Começa só com a descrição:
 * as informações chegam quando são descobertas, e as perícias e o desafio que o mestre ocultou não
 * chegam até ele revelar.
 */
export function poiParaJogador(
  poi: PoiNaMesa,
  estado?: Pick<EstadoDaMesa, 'poisExaminados'>,
): PoiParaJogador {
  const visiveis = poi.pericias.filter((p) => p.oculta !== true);
  const periciasEsgotadas = visiveis
    .filter(
      ({ periciaId }) => !poi.informacoes.some((i) => !i.descoberta && i.periciaId === periciaId),
    )
    .map(({ periciaId }) => periciaId);
  const visivel = poi.desafio?.oculto === true ? null : poi.desafio;
  const semDesafio = visivel === null;
  const desafio: DesafioParaJogador | null = !visivel
    ? null
    : visivel.tipo === 'tranca' && 'tranca' in visivel
      ? {
          tipo: 'tranca',
          dados: { ...visivel.tranca.dados },
          tentativasMaximas: visivel.tranca.tentativasMaximas,
        }
      : { tipo: visivel.tipo };
  const estadoDesafio: EstadoDoDesafioParaJogador | null | undefined =
    poi.estadoDesafio === undefined || semDesafio
      ? undefined
      : poi.estadoDesafio && ehEstadoDaTranca(poi.estadoDesafio)
        ? {
            tipo: 'tranca',
            tentativasUsadas: poi.estadoDesafio.tentativasUsadas,
            emperrada: poi.estadoDesafio.emperrada,
            progressoArrombar: poi.estadoDesafio.progressoArrombar,
            aberta: poi.estadoDesafio.aberta,
            historico: poi.estadoDesafio.historico,
          }
        : poi.estadoDesafio;
  return {
    id: poi.id,
    numero: poi.numero,
    nome: poi.nome,
    descricao: poi.descricao,
    x: poi.x,
    y: poi.y,
    // Nenhuma DT vai para o jogador: só o mestre sabe a dificuldade.
    pericias: visiveis.map(({ periciaId }) => ({ periciaId })),
    periciasEsgotadas,
    informacoes: poi.informacoes
      .filter((info) => info.descoberta === true)
      .map((info) => ({
        id: info.id,
        descoberta: true as const,
        texto: info.texto,
        periciaId: info.periciaId,
      })),
    desafio,
    ...(estadoDesafio !== undefined && { estadoDesafio }),
    tudoDescoberto:
      poi.informacoes.length > 0 && poi.informacoes.every((info) => info.descoberta === true),
    ...(poi.tokenId && { tokenId: poi.tokenId }),
    ...(estado && { examinarGratis: examinarGratis(estado, poi.id) }),
  };
}

/** O jogador vê a passagem que o mestre não escondeu e que não está sob o breu (como os pontos). */
export function passagemVisivel(
  quem: Espectador,
  passagem: PassagemNaMesa,
  estado: Pick<EstadoDaMesa, 'breu'>,
) {
  return quem.papel === 'mestre' || (!passagem.oculto && !sobBreu(estado.breu, passagem));
}

/** Passagem para o jogador: o destino, a chegada e o resto da configuração são do mestre. */
export function passagemParaJogador(passagem: PassagemNaMesa): PassagemParaJogador {
  const { id, rotulo, icone, x, y, area, acesso, tranca, estadoTranca } = passagem;
  return {
    id,
    rotulo,
    icone,
    x,
    y,
    area,
    acesso,
    // A tranca chega sem a DT e a PA do arrombar; o estado, sem a senha.
    tranca: tranca
      ? { dados: { ...tranca.dados }, tentativasMaximas: tranca.tentativasMaximas }
      : null,
    estadoTranca: estadoTranca
      ? {
          tipo: 'tranca',
          tentativasUsadas: estadoTranca.tentativasUsadas,
          emperrada: estadoTranca.emperrada,
          progressoArrombar: estadoTranca.progressoArrombar,
          aberta: estadoTranca.aberta,
          historico: estadoTranca.historico,
        }
      : null,
  };
}

/** Pedidos para atravessar: o jogador vê só os que ele fez. */
export function pedidosDePassagemPara(
  quem: Espectador,
  pedidos: readonly PedidoDePassagem[] | undefined,
): PedidoDePassagem[] {
  const todos = pedidos ?? [];
  return quem.papel === 'mestre' ? [...todos] : todos.filter((p) => p.autorId === quem.id);
}

/** O jogador vê a porta quando não está oculta nem coberta pelo Breu. */
export function portaVisivel(
  quem: Espectador,
  porta: PortaNaMesa,
  estado: Pick<EstadoDaMesa, 'breu'>,
) {
  return quem.papel === 'mestre' || (!porta.oculto && !sobBreu(estado.breu, porta));
}

/** O jogador vê o item largado no chão quando não está coberto pelo Breu (issue 242). */
export function itemNoChaoVisivel(
  quem: Espectador,
  itemNoChao: ItemNoChao,
  estado: Pick<EstadoDaMesa, 'breu'>,
) {
  return quem.papel === 'mestre' || !sobBreu(estado.breu, itemNoChao);
}

/** Porta para o jogador: omite vínculo de breu/sala e a senha da tranca. */
export function portaParaJogador(porta: PortaNaMesa): PortaParaJogador {
  const { id, rotulo, x, y, aberta, acesso, tranca, estadoTranca } = porta;
  return {
    id,
    rotulo,
    x,
    y,
    aberta,
    acesso,
    tranca: tranca
      ? { dados: { ...tranca.dados }, tentativasMaximas: tranca.tentativasMaximas }
      : null,
    estadoTranca: estadoTranca
      ? {
          tipo: 'tranca',
          tentativasUsadas: estadoTranca.tentativasUsadas,
          emperrada: estadoTranca.emperrada,
          progressoArrombar: estadoTranca.progressoArrombar,
          aberta: estadoTranca.aberta,
          historico: estadoTranca.historico,
        }
      : null,
  };
}

function inventario(estado: EstadoDaMesa): ItemDoInventario[] {
  const itens: ItemDoInventario[] = [];
  for (const posse of estado.comAlguem) {
    const pista =
      estado.pistas.find((p) => p.id === posse.pistaId) ??
      estado.pistasDoCaso?.find((p) => p.id === posse.pistaId);
    const titulo = pista?.titulo ?? posse.titulo;
    const texto = pista?.texto ?? posse.texto;
    const imagem = pista !== undefined ? (pista.imagem ?? null) : (posse.imagem ?? null);
    if (titulo !== undefined && texto !== undefined) {
      itens.push({
        pistaId: posse.pistaId,
        personagemId: posse.personagemId,
        apresentada: posse.apresentada,
        em: posse.em,
        titulo,
        texto,
        imagem,
      });
    }
  }
  return itens;
}

/** O jogador vê as pistas do próprio personagem e as que já foram apresentadas ao grupo. */
const itemVisivel = (
  quem: Espectador,
  item: Pick<ItemDoInventario, 'personagemId' | 'apresentada'>,
) => item.apresentada || (quem.personagemId !== null && item.personagemId === quem.personagemId);

/** O participante é o personagem de quem está vendo. */
const ehDoEspectador = (quem: Espectador, p: ParticipanteDoCombate) =>
  (p.donoId !== null && p.donoId === quem.id) ||
  (p.personagemId !== null && p.personagemId === quem.personagemId);

/**
 * PV e PD (#234): o jogador vê os números do próprio personagem; dos outros, e de toda ameaça,
 * só o estado qualitativo. Proteção e a ficha da ameaça nunca vão.
 */
function participanteParaJogador(
  quem: Espectador,
  p: ParticipanteDoCombate,
): ParticipanteDoCombate {
  // Lista do que pode ir: campo novo no participante não vaza sem passar por aqui. A ficha da
  // ameaça nunca vai; as armas, o escudo e a arma pesada só para o dono.
  const { pv, pvMax, pd, pdMax, armas, escudo } = p;
  const resto: ParticipanteDoCombate = {
    id: p.id,
    tipo: p.tipo,
    nome: p.nome,
    tokenId: p.tokenId,
    donoId: p.donoId,
    personagemId: p.personagemId,
    iniciativa: p.iniciativa,
    oculto: p.oculto,
    incapacitado: p.incapacitado,
    condicoes: p.condicoes,
    // Quanto falta para a condição sair (#237): todos veem, como a própria condição.
    ...(p.duracoes && { duracoes: p.duracoes }),
    // Morrer é à vista de todos: a mesa acompanha a luta pela vida.
    ...(p.morrendo && { morrendo: p.morrendo }),
    ...(p.morto && { morto: true }),
    // A DT 8 da Patrulha vale para quem atira, como a DT 7 do tiro: todos veem.
    ...(p.patrulha && { patrulha: true }),
    // Quanto o token anda é visível no mapa: todos veem.
    ...(p.carga && { carga: p.carga }),
  };
  if (ehDoEspectador(quem, p)) {
    return {
      ...resto,
      ...(pv !== undefined && { pv }),
      ...(pvMax !== undefined && { pvMax }),
      ...(pd !== undefined && { pd }),
      ...(pdMax !== undefined && { pdMax }),
      ...(armas && { armas }),
      ...(escudo !== undefined && { escudo }),
      ...(p.armaPesada && { armaPesada: true }),
    };
  }
  return {
    ...resto,
    ...(pv !== undefined && pvMax !== undefined && { saude: estadoDeSaude(pv, pvMax) }),
    // Os rituais de arma vão na arma de um aliado (Cap. 6): só o nome e o alcance de cada uma.
    ...(p.tipo === 'jogador' &&
      armas && { armasAVista: armas.map((a) => ({ nome: a.nome, alcance: a.alcance })) }),
  };
}

/**
 * O desfecho de um ataque para o jogador (o evento `combat.attackResolved` e o `ultimoAtaque` do
 * combate): vai se ele é dono de um dos dois ou vê os dois; a proteção da ameaça, não (só a do
 * próprio personagem, quando é ele quem sofre).
 */
function desfechoParaJogador<
  T extends Pick<UltimoAtaque, 'atacanteId' | 'alvoId' | 'sofreId' | 'calculo'>,
>(quem: Espectador, desfecho: T, visiveis: readonly ParticipanteDoCombate[]): T | null {
  const ver = (id: string) => visiveis.find((p) => p.id === id);
  const atacante = ver(desfecho.atacanteId);
  const alvo = ver(desfecho.alvoId);
  const dono = [atacante, alvo].some((p) => p && ehDoEspectador(quem, p));
  if (!dono && !(atacante && alvo)) return null;
  const sofre = desfecho.sofreId ? ver(desfecho.sofreId) : undefined;
  if (!desfecho.calculo || (sofre && ehDoEspectador(quem, sofre))) return desfecho;
  return { ...desfecho, calculo: { ...desfecho.calculo, protecao: null } };
}

/** A área em andamento (issue 238): sem a DT (como no teste em grupo) e só com os alvos à vista. */
function areaParaJogador(
  area: EfeitoEmArea,
  visiveis: readonly ParticipanteDoCombate[],
): EfeitoEmArea {
  const semDt: EfeitoEmArea = { ...area };
  delete semDt.dt;
  return {
    ...semDt,
    alvos: area.alvos.filter((a) => visiveis.some((p) => p.id === a.participanteId)),
  };
}

function combatParaJogador(
  quem: Espectador,
  combate: EstadoDoCombate | null | undefined,
  estado: EstadoDaMesa,
): EstadoDoCombate | null {
  if (!combate) return null;
  const visiveis = combate.participantes.filter((p) => {
    if (p.oculto) return false;
    if (p.tokenId) {
      const tok = estado.tokens.find((t) => t.id === p.tokenId);
      if (tok && !tokenVisivel(quem, tok, estado)) return false;
    }
    return true;
  });
  const atualId = combate.participantes[combate.turnoIndex]?.id;
  const turnoIndex = atualId ? visiveis.findIndex((p) => p.id === atualId) : -1;
  // Sem os ajustes desfazíveis: são do mestre e guardam os números de antes. O ataque em
  // andamento vai só na fase da reação, para o alvo ver o pedido (#235); o atacante oculto fica
  // sem nome do lado do jogador.
  const ataque = combate.ataque;
  const alvoVisivel = ataque && visiveis.some((p) => p.id === ataque.alvoId);
  const ultimo = combate.ultimoAtaque && desfechoParaJogador(quem, combate.ultimoAtaque, visiveis);
  return {
    ativo: combate.ativo,
    rodada: combate.rodada,
    ...(combate.turno && { turno: combate.turno }),
    ...(combate.modoAutomacao && { modoAutomacao: combate.modoAutomacao }),
    ...(ataque?.fase === 'reacao' &&
      alvoVisivel && {
        ataque: {
          id: ataque.id,
          atacanteId: visiveis.some((p) => p.id === ataque.atacanteId) ? ataque.atacanteId : '',
          alvoId: ataque.alvoId,
          arma: ataque.arma,
          distancia: ataque.distancia,
          metade: ataque.metade,
          bonusDano: ataque.bonusDano,
          fracoAoElemento: ataque.fracoAoElemento,
          cobertura: ataque.cobertura,
          reacoes: ataque.reacoes,
          fase: ataque.fase,
        },
      }),
    ...(ultimo && { ultimoAtaque: ultimo }),
    // A área em andamento (issue 238): sem a DT (como no teste em grupo) e só com os alvos à vista.
    ...(combate.area && { area: areaParaJogador(combate.area, visiveis) }),
    // Rituais são vistos (Cap. 6): os ativos e quem deve a Disciplina de sustentar vão a todos.
    ...(combate.rituaisAtivos && { rituaisAtivos: combate.rituaisAtivos }),
    ...(combate.sustentacao && { sustentacao: combate.sustentacao }),
    participantes: visiveis.map((p) => participanteParaJogador(quem, p)),
    turnoIndex,
  };
}

/**
 * A iniciativa sendo rolada: o jogador vê quem entra (menos as ameaças ocultas) e quem já rolou;
 * o valor e os dados, só dos próprios personagens. Os outros aparecem quando o combate começa.
 */
export function iniciativaPara(
  quem: Espectador,
  iniciativa: IniciativaEmAndamento | null | undefined,
): IniciativaEmAndamento | null {
  if (!iniciativa) return null;
  if (quem.papel === 'mestre') return iniciativa;
  const vagas = iniciativa.vagas.flatMap((vaga) => {
    const { participante: p } = vaga;
    const minha = ehDoEspectador(quem, { ...p, iniciativa: 0 });
    if (p.oculto && !minha) return [];
    const participante = {
      id: p.id,
      tipo: p.tipo,
      nome: p.nome,
      tokenId: p.tokenId,
      donoId: p.donoId,
      personagemId: p.personagemId,
      oculto: p.oculto,
      incapacitado: p.incapacitado,
      condicoes: p.condicoes,
    };
    return minha
      ? [{ ...vaga, participante }]
      : [{ participante, pronto: vaga.pronto, rolagem: null }];
  });
  return { modo: iniciativa.modo, vagas };
}

/** As linhas de iniciativa que o jogador recebe: as das ameaças ocultas, não. */
const resultadosVisiveis = (quem: Espectador, resultados: readonly ResultadoDeIniciativa[]) =>
  quem.papel === 'mestre' ? [...resultados] : resultados.filter((r) => !r.oculto);

/**
 * Recapitular e Compartilhar (RF-34): o jogador vê o que já deu certo na cena (a ação fecha para
 * todos, como manda o livro) e só os próprios pedidos; a recapitulação dos outros é do mestre.
 */
export function cenaPara(quem: Espectador, cena: EstadoDaCena | null | undefined): EstadoDaCena {
  const atual = cena ?? cenaVazia();
  if (quem.papel === 'mestre') return atual;
  return { ...atual, pedidos: atual.pedidos.filter((p) => p.autorId === quem.id) };
}

export function projetarEstado(quem: Espectador, estado: EstadoDaMesa): VisaoDaMesa {
  const comum = {
    sessao: estado.sessao ?? null,
    mapa: estado.mapa,
    breu: estado.breu,
    nevoa: estado.nevoa,
    nevoaAreas: estado.nevoaAreas,
    moldes: estado.moldes ?? [],
    trilha: estado.trilha,
    cena: cenaPara(quem, estado.cena),
    usosDeItens: estado.usosDeItens ?? [],
    iniciativa: iniciativaPara(quem, estado.iniciativa),
    pedidosDePassagem: pedidosDePassagemPara(quem, estado.pedidosDePassagem),
    ...(estado.grupoDividido && { grupoDividido: true }),
  };
  if (quem.papel === 'mestre') {
    return {
      papel: 'mestre',
      ...comum,
      combate: estado.combate ?? null,
      tokens: estado.tokens,
      props: estado.props,
      pois: estado.pois,
      passagens: estado.passagens,
      portas: estado.portas ?? [],
      itensNoChao: estado.itensNoChao ?? [],
      pistas: estado.pistas,
      pistasDoCaso: estado.pistasDoCaso ?? [],
      inventario: inventario(estado),
      salas: estado.salas,
      guia: estado.guia,
      escudo: estado.escudo,
      ...(estado.grupoDividido && {
        cenaPrincipal: estado.cenaPrincipal ?? estado.mapa?.id ?? null,
        cenaDe: estado.cenaDe ?? {},
      }),
    };
  }
  return {
    papel: 'jogador',
    ...comum,
    combate: combatParaJogador(quem, estado.combate, estado),
    tokens: estado.tokens.filter((t) => tokenVisivel(quem, t, estado)),
    props: estado.props.filter((p) => propVisivel(quem, p, estado)),
    pois: estado.pois
      .filter((p) => poiVisivel(quem, p, estado))
      .map((p) => poiParaJogador(p, estado)),
    passagens: estado.passagens
      .filter((p) => passagemVisivel(quem, p, estado))
      .map(passagemParaJogador),
    portas: (estado.portas ?? [])
      .filter((p) => portaVisivel(quem, p, estado))
      .map(portaParaJogador),
    itensNoChao: (estado.itensNoChao ?? []).filter((i) => itemNoChaoVisivel(quem, i, estado)),
    pistas: estado.pistas.map((p) => pistaParaJogador(p, estado)).filter((p) => p !== null),
    inventario: inventario(estado).filter((i) => itemVisivel(quem, i)),
  };
}

/** Um token mudou: o jogador recebe o token novo, ou `null` se ele acabou de sair da vista. */
function tokenParaJogador(
  quem: Espectador,
  tokenId: string,
  seq: number,
  antes: EstadoDaMesa,
  depois: EstadoDaMesa,
): EventoDaMesa[] {
  const agora = depois.tokens.find((t) => t.id === tokenId);
  if (agora && tokenVisivel(quem, agora, depois)) {
    return [{ type: 'token.changed', tokenId, token: agora, seq }];
  }
  const via = antes.tokens.find((t) => t.id === tokenId);
  if (via && tokenVisivel(quem, via, antes)) {
    return [{ type: 'token.changed', tokenId, token: null, seq }];
  }
  return [];
}

/** Um prop mudou: o jogador recebe o prop novo, ou `null` se ele acabou de sair da vista. */
function propParaJogador(
  quem: Espectador,
  propId: string,
  seq: number,
  antes: EstadoDaMesa,
  depois: EstadoDaMesa,
): EventoDaMesa[] {
  const agora = depois.props.find((p) => p.id === propId);
  if (agora && propVisivel(quem, agora, depois)) {
    return [{ type: 'prop.changed', propId, prop: agora, seq }];
  }
  const via = antes.props.find((p) => p.id === propId);
  if (via && propVisivel(quem, via, antes)) {
    return [{ type: 'prop.changed', propId, prop: null, seq }];
  }
  return [];
}

/** Os que mudaram de vista (por causa da breu novo), cada um num evento: `null` se sumiu. */
function quemMudouDeVista<T extends { id: string }>(
  antes: readonly T[],
  depois: readonly T[],
  visivelAntes: (item: T) => boolean,
  visivelDepois: (item: T) => boolean,
): { id: string; item: T | null }[] {
  return [...new Set([...antes, ...depois].map((i) => i.id))].flatMap((id) => {
    const via = antes.find((i) => i.id === id);
    const ve = depois.find((i) => i.id === id);
    const viaAntes = via !== undefined && visivelAntes(via);
    const veAgora = ve !== undefined && visivelDepois(ve);
    if (viaAntes === veAgora) return [];
    return [{ id, item: veAgora ? ve : null }];
  });
}

/**
 * Os eventos de um comando, como `quem` deve recebê-los. Pode tirar eventos, trocar um por outro
 * (token que entrou no breu vira "sumiu") e acrescentar (breu que revelou um token). Os eventos
 * derivados levam o mesmo número de sequência do original.
 */
export function projetarEventos(
  quem: Espectador,
  eventos: readonly EventoDaMesa[],
  antes: EstadoDaMesa,
  depois: EstadoDaMesa,
): EventoDaMesa[] {
  return eventos.flatMap((evento) => {
    const projetados =
      quem.papel === 'mestre' ? [evento] : projetarParaJogador(quem, evento, antes, depois);
    // Troca de mapa: tudo o que está sobre ele muda de uma vez; cada um recebe o mapa novo inteiro,
    // do jeito que pode ver, com o mesmo número de sequência.
    if (evento.type !== 'map.activated') return projetados;
    return [
      ...projetados,
      { type: 'mesa.estado' as const, estado: projetarEstado(quem, depois), seq: evento.seq },
    ];
  });
}

function projetarParaJogador(
  quem: Espectador,
  evento: EventoDaMesa,
  antes: EstadoDaMesa,
  depois: EstadoDaMesa,
): EventoDaMesa[] {
  switch (evento.type) {
    // Sem nada secreto: vão para todos como estão (a névoa é só visual, todos veem o mesmo nível).
    case 'presence.changed':
    case 'character.changed':
    case 'campaign.deleted':
    case 'map.activated':
    case 'map.changed':
    case 'audio.changed':
    case 'audio.volumeChanged':
    case 'round.started':
    case 'round.acted':
    case 'combat.started':
    case 'combat.roundChanged':
    case 'combat.ended':
    case 'mist.changed':
    case 'mist.areasChanged':
    case 'template.changed':
    case 'board.pinged':
    case 'session.started':
    case 'session.ended':
    case 'item.used':
    case 'item.shared':
    case 'item.transferred':
    case 'item.dropped':
    case 'item.pickedUp':
    case 'ritual.mishap':
    case 'ritual.ended':
    case 'power.used':
      return [evento];

    // Onde cada um está é do mestre: o jogador fica sabendo só se o grupo está dividido.
    case 'group.scenesChanged':
      return [{ ...evento, cenaPrincipal: null, cenaDe: {} }];

    // A DT e o veredito do teste do ritual são do mestre, como os do teste: o jogador vê o total.
    case 'ritual.performed':
      if (!evento.teste) return [evento];
      return [{ ...evento, teste: { total: evento.teste.total } }];

    // DT e veredito são do mestre: o jogador vê o total e os dados (decisão A da revisão).
    case 'test.resolved':
      return [{ ...evento, registro: registroDoTeste(quem, evento.registro) }];

    // O veredito é do mestre; o jogador vê a ficha mudar (character.changed), não o julgamento.
    case 'test.judged':
      return [];

    case 'group.testRequested':
      return [
        {
          type: evento.type,
          autorId: evento.autorId,
          periciaId: evento.periciaId,
          seq: evento.seq,
        },
      ];

    case 'combat.updated':
      return [{ ...evento, combate: combatParaJogador(quem, evento.combate, depois) }];

    case 'scene.changed':
      return [{ ...evento, cena: cenaPara(quem, evento.cena) }];

    case 'portal.requestsChanged':
      return [{ ...evento, pedidos: pedidosDePassagemPara(quem, evento.pedidos) }];

    case 'combat.initiativeChanged':
      return [{ ...evento, iniciativa: iniciativaPara(quem, evento.iniciativa) }];

    case 'combat.initiativesRolled':
      return [{ ...evento, resultados: resultadosVisiveis(quem, evento.resultados) }];

    // O jogador vê o ataque se é dono de um dos dois ou vê os dois; a proteção da ameaça, não.
    case 'combat.attackResolved': {
      const combate = combatParaJogador(quem, depois.combate ?? antes.combate, depois);
      const visto = desfechoParaJogador(quem, evento, combate?.participantes ?? []);
      return visto ? [visto] : [];
    }

    // As condições que mudaram sozinhas: só as de quem o jogador vê.
    case 'combat.conditionsChanged': {
      const visiveis = combatParaJogador(quem, depois.combate, depois)?.participantes ?? [];
      const mudancas = evento.mudancas.filter((m) =>
        visiveis.some((p) => p.id === m.participanteId),
      );
      return mudancas.length > 0 ? [{ ...evento, mudancas }] : [];
    }

    // Do participante que o jogador não vê, nada; de quem não é dele, sem os números.
    case 'combat.vitalsChanged':
    case 'combat.vitalsUndone': {
      const visivel = combatParaJogador(quem, depois.combate, depois)?.participantes.find(
        (p) => p.id === evento.participanteId,
      );
      if (!visivel) return [];
      if (evento.type === 'combat.vitalsUndone' || ehDoEspectador(quem, visivel)) return [evento];
      return [
        {
          type: evento.type,
          registroId: evento.registroId,
          participanteId: evento.participanteId,
          nome: evento.nome,
          campo: evento.campo,
          origem: evento.origem,
          efeitos: evento.efeitos,
          seq: evento.seq,
        },
      ];
    }

    case 'mesa.estado':
      return [{ ...evento, estado: projetarEstado(quem, depois) }];

    case 'token.moved': {
      // Visto antes e depois: só a posição. Saiu do breu: o token inteiro. Entrou: some.
      const via = antes.tokens.find((t) => t.id === evento.tokenId);
      const agora = depois.tokens.find((t) => t.id === evento.tokenId);
      if (via && agora && tokenVisivel(quem, via, antes) && tokenVisivel(quem, agora, depois)) {
        return [evento];
      }
      return tokenParaJogador(quem, evento.tokenId, evento.seq, antes, depois);
    }

    case 'token.dragging': {
      // O arrasto não muda o estado: vale a posição do próprio evento.
      const token = depois.tokens.find((t) => t.id === evento.tokenId);
      const noArrasto = token && { ...token, x: evento.x, y: evento.y };
      return noArrasto && tokenVisivel(quem, noArrasto, depois) ? [evento] : [];
    }

    case 'token.changed':
      return tokenParaJogador(quem, evento.tokenId, evento.seq, antes, depois);

    case 'prop.changed':
      return propParaJogador(quem, evento.propId, evento.seq, antes, depois);

    case 'prop.dragging': {
      // Só o que o jogador já tem e continua à vista; ao soltar, o `prop.changed` acerta o resto.
      const prop = depois.props.find((p) => p.id === evento.propId);
      const noArrasto = prop && { ...prop, x: evento.x, y: evento.y };
      return prop &&
        noArrasto &&
        propVisivel(quem, prop, depois) &&
        propVisivel(quem, noArrasto, depois)
        ? [evento]
        : [];
    }

    case 'darkness.changed': {
      // O breu novo pode esconder ou revelar tokens e props: cada um que mudou de vista vira um
      // evento.
      const tokens = quemMudouDeVista(
        antes.tokens,
        depois.tokens,
        (t) => tokenVisivel(quem, t, antes),
        (t) => tokenVisivel(quem, t, depois),
      ).map(({ id, item }) => ({
        type: 'token.changed' as const,
        tokenId: id,
        token: item,
        seq: evento.seq,
      }));
      const props = quemMudouDeVista(
        antes.props,
        depois.props,
        (p) => propVisivel(quem, p, antes),
        (p) => propVisivel(quem, p, depois),
      ).map(({ id, item }) => ({
        type: 'prop.changed' as const,
        propId: id,
        prop: item,
        seq: evento.seq,
      }));
      const pistas = quemMudouDeVista(
        antes.pistas,
        depois.pistas,
        (p) => pistaParaJogador(p, antes) !== null,
        (p) => pistaParaJogador(p, depois) !== null,
      ).map(({ id, item }) => ({
        type: 'clue.changed' as const,
        pistaId: id,
        pista: item ? pistaParaJogador(item, depois) : null,
        seq: evento.seq,
      }));
      const pois = quemMudouDeVista(
        antes.pois,
        depois.pois,
        (p) => poiVisivel(quem, p, antes),
        (p) => poiVisivel(quem, p, depois),
      ).map(({ id, item }) => ({
        type: 'poi.changed' as const,
        poiId: id,
        poi: item ? poiParaJogador(item, depois) : null,
        seq: evento.seq,
      }));
      const passagens = quemMudouDeVista(
        antes.passagens,
        depois.passagens,
        (p) => passagemVisivel(quem, p, antes),
        (p) => passagemVisivel(quem, p, depois),
      ).map(({ id, item }) => ({
        type: 'portal.changed' as const,
        passagemId: id,
        passagem: item ? passagemParaJogador(item) : null,
        seq: evento.seq,
      }));
      const portas = quemMudouDeVista(
        antes.portas ?? [],
        depois.portas ?? [],
        (p) => portaVisivel(quem, p, antes),
        (p) => portaVisivel(quem, p, depois),
      ).map(({ id, item }) => ({
        type: 'door.changed' as const,
        portaId: id,
        porta: item ? portaParaJogador(item) : null,
        seq: evento.seq,
      }));
      const itensNoChao = quemMudouDeVista(
        antes.itensNoChao ?? [],
        depois.itensNoChao ?? [],
        (i) => itemNoChaoVisivel(quem, i, antes),
        (i) => itemNoChaoVisivel(quem, i, depois),
      ).map(({ id, item }) => ({
        type: 'item.groundChanged' as const,
        itemChaoId: id,
        itemNoChao: item,
        seq: evento.seq,
      }));
      return [
        evento,
        ...tokens,
        ...props,
        ...pistas,
        ...pois,
        ...passagens,
        ...portas,
        ...itensNoChao,
      ];
    }

    case 'room.updated':
      return [];

    case 'poi.changed': {
      // Como a pista: à vista, chega sem os segredos; acabou de entrar no breu (ou foi apagado),
      // vira null; nunca esteve à vista, nem chega.
      const agora = depois.pois.find((p) => p.id === evento.poiId);
      if (agora && poiVisivel(quem, agora, depois)) {
        return [{ ...evento, poi: poiParaJogador(agora, depois) }];
      }
      const via = antes.pois.find((p) => p.id === evento.poiId);
      if (via && poiVisivel(quem, via, antes)) return [{ ...evento, poi: null }];
      return [];
    }

    case 'portal.changed': {
      // Como o ponto de interesse: à vista, chega sem a configuração; acabou de sumir, vira null.
      const agora = depois.passagens.find((p) => p.id === evento.passagemId);
      if (agora && passagemVisivel(quem, agora, depois)) {
        return [{ ...evento, passagem: passagemParaJogador(agora) }];
      }
      const via = antes.passagens.find((p) => p.id === evento.passagemId);
      if (via && passagemVisivel(quem, via, antes)) return [{ ...evento, passagem: null }];
      return [];
    }

    case 'door.changed': {
      const agora = (depois.portas ?? []).find((p) => p.id === evento.portaId);
      if (agora && portaVisivel(quem, agora, depois)) {
        return [{ ...evento, porta: portaParaJogador(agora) }];
      }
      const via = (antes.portas ?? []).find((p) => p.id === evento.portaId);
      if (via && portaVisivel(quem, via, antes)) return [{ ...evento, porta: null }];
      return [];
    }

    case 'item.groundChanged': {
      const agora = (depois.itensNoChao ?? []).find((i) => i.id === evento.itemChaoId);
      if (agora && itemNoChaoVisivel(quem, agora, depois)) {
        return [{ ...evento, itemNoChao: agora }];
      }
      const via = (antes.itensNoChao ?? []).find((i) => i.id === evento.itemChaoId);
      if (via && itemNoChaoVisivel(quem, via, antes)) return [{ ...evento, itemNoChao: null }];
      return [];
    }

    case 'clue.changed': {
      const agora = depois.pistas.find((p) => p.id === evento.pistaId);
      const visivel = agora ? pistaParaJogador(agora, depois) : null;
      if (visivel) return [{ ...evento, pista: visivel }];
      const via = antes.pistas.find((p) => p.id === evento.pistaId);
      if (via && pistaParaJogador(via, antes)) return [{ ...evento, pista: null }];
      return [];
    }

    // As pistas do caso são do mestre: o jogador só as vê quando alguém recebe uma.
    case 'clue.caseChanged':
      return [];

    case 'clue.received':
    case 'clue.presented':
      return itemVisivel(quem, evento.item) ? [evento] : [];

    case 'clue.revoked': {
      const eraApresentada = antes.comAlguem.some(
        (c) =>
          c.pistaId === evento.pistaId && c.personagemId === evento.personagemId && c.apresentada,
      );
      return eraApresentada ||
        (quem.personagemId !== null && evento.personagemId === quem.personagemId)
        ? [evento]
        : [];
    }

    case 'dice.rolled':
      return !evento.secreta || evento.autorId === quem.id ? [evento] : [];

    case 'chat.message':
      return evento.para === null || evento.para === quem.id || evento.autorId === quem.id
        ? [evento]
        : [];

    case 'poi.infoRevealed':
      return quem.personagemId !== null && evento.personagemIds.includes(quem.personagemId)
        ? [evento]
        : [];

    case 'poi.lockChanged': {
      const poi =
        depois.pois.find((p) => p.id === evento.poiId) ??
        antes.pois.find((p) => p.id === evento.poiId);
      if (!poi) return [];
      const estado = depois.pois.some((p) => p.id === evento.poiId) ? depois : antes;
      return poiVisivel(quem, poi, estado) ? [evento] : [];
    }

    case 'portal.lockChanged': {
      const naMesa = depois.passagens.some((p) => p.id === evento.passagemId);
      const estado = naMesa ? depois : antes;
      const passagem = estado.passagens.find((p) => p.id === evento.passagemId);
      return passagem && passagemVisivel(quem, passagem, estado) ? [evento] : [];
    }

    case 'door.lockChanged': {
      const naMesa = (depois.portas ?? []).some((p) => p.id === evento.portaId);
      const estado = naMesa ? depois : antes;
      const porta = (estado.portas ?? []).find((p) => p.id === evento.portaId);
      return porta && portaVisivel(quem, porta, estado) ? [evento] : [];
    }

    default: {
      // Evento novo sem regra de projeção não compila.
      const faltou: never = evento;
      return faltou;
    }
  }
}

/**
 * Filtra o histórico de `session_log` pelo que `quem` pode ver (#72). O mestre recebe tudo; o
 * jogador não recebe rolagens secretas alheias nem sussurros para outras pessoas.
 */
export function projetarRegistro(
  quem: Espectador,
  eventos: readonly EventoDaMesa[],
): EventoDaMesa[] {
  if (quem.papel === 'mestre') return [...eventos];
  const visiveis = eventos.filter((evento) => {
    switch (evento.type) {
      case 'chat.message':
        return evento.para === null || evento.para === quem.id || evento.autorId === quem.id;
      case 'dice.rolled':
        return !evento.secreta || evento.autorId === quem.id;
      case 'clue.presented':
        return itemVisivel(quem, evento.item);
      case 'poi.infoRevealed':
        return quem.personagemId !== null && evento.personagemIds.includes(quem.personagemId);
      case 'test.resolved':
      case 'map.activated':
      case 'audio.changed':
      case 'round.started':
      case 'session.started':
      case 'session.ended':
      case 'poi.lockChanged':
      case 'portal.lockChanged':
      case 'door.lockChanged':
      case 'item.used':
      case 'item.shared':
      case 'item.transferred':
      case 'item.dropped':
      case 'item.pickedUp':
      case 'ritual.performed':
      case 'ritual.mishap':
      case 'ritual.ended':
      case 'power.used':
      case 'combat.initiativesRolled':
        return true;
      default:
        return false;
    }
  });
  return visiveis.map((evento) => {
    if (evento.type === 'test.resolved') {
      return { ...evento, registro: registroDoTeste(quem, evento.registro) };
    }
    if (evento.type === 'combat.initiativesRolled') {
      return { ...evento, resultados: resultadosVisiveis(quem, evento.resultados) };
    }
    return evento;
  });
}
