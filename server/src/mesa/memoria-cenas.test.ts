// Memória persistente entre visitas de cena (#231): garante que breu, névoa, clima sonoro,
// props, pontos de interesse (com informações e trancas), portas internas, passagens e NPCs
// sobrevivem à saída da cena, ao retorno e ao recarregamento completo do servidor.
import { afterEach, describe, expect, it } from 'vitest';
import {
  ehEstadoDaTranca,
  sobBreu,
  type ConfigDaTranca,
  type EventoDaMesa,
  type PassagemNaMesa,
  type PoiNaMesa,
  type PortaNaMesa,
  type PropNaMesa,
  type SalaNaMesa,
  type TokenNaMesa,
} from '@membrana/shared';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

const CADEADO: ConfigDaTranca = {
  dados: { quantidade: 2, faces: 6 },
  tentativasMaximas: 4,
  arrombar: { dt: 7, pa: 10 },
};

function montar() {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  const cenaA = mapaDeTeste({ db }, pessoas.caso, {
    nome: 'Mansão — Hall',
    ativo: true,
    nevoa: 45,
    ambiente: 'amb:chuva',
  });
  const cenaB = mapaDeTeste({ db }, pessoas.caso, {
    nome: 'Mansão — Porão',
    parentMapId: cenaA.id,
    nevoa: 80,
    ambiente: 'amb:drone',
  });
  const mesas = new Mesas(db, { sorteio: () => 0.9 });
  let aberto = true;
  bancos.push({
    close: () => {
      if (!aberto) return;
      aberto = false;
      mesas.salvarTudo();
      sqlite.close();
    },
  });
  return { db, mesas, mesa: mesas.obter(pessoas.caso), cenaA, cenaB, ...pessoas };
}

function eventos(r: ResultadoDoComando): EventoDaMesa[] {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r.eventos;
}

describe('memória persistente entre cenas (#231)', () => {
  it('preserva breu, névoa, clima, props, POIs, trancas, portas, passagens e NPCs ao sair e voltar da cena (e após recarregar o servidor)', () => {
    const m = montar();

    // Inicia trilha ambiente para validar troca automática entre cenas preservando volume.
    eventos(m.mesa.aplicar(m.ana, { type: 'audio.play', faixaId: 'amb:chuva', volume: 0.65 }));

    // 1) Breu e Névoa na Cena A
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'darkness.add',
        forma: { tipo: 'retangulo', x: 0, y: 0, largura: 2000, altura: 1500 },
      }),
    );
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'darkness.reveal',
        forma: { tipo: 'retangulo', x: 100, y: 100, largura: 300, altura: 300 },
      }),
    );
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'darkness.add',
        forma: { tipo: 'retangulo', x: 900, y: 200, largura: 150, altura: 150 },
      }),
    );
    const breuCantoId = m.mesa.estado.breu.at(-1)?.id ?? '';
    expect(breuCantoId).not.toBe('');

    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'mist.addArea',
        forma: { tipo: 'retangulo', x: 400, y: 100, largura: 200, altura: 200 },
        nivel: 70,
      }),
    );
    eventos(m.mesa.aplicar(m.ana, { type: 'mist.set', nivel: 62 }));

    // 2) Props movidos e girados
    const evProp = eventos(
      m.mesa.aplicar(m.ana, {
        type: 'prop.create',
        imagem: 'pronto:escrivaninha',
        x: 300,
        y: 300,
      }),
    );
    const propCriado = (evProp[0] as { prop: PropNaMesa }).prop;
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'prop.update',
        propId: propCriado.id,
        x: 360,
        y: 410,
        rotacao: 90,
      }),
    );

    // 3) Sala + Porta interna trancada ligada ao Breu, destrancada e aberta
    const evSala = eventos(
      m.mesa.aplicar(m.ana, {
        type: 'room.create',
        nome: 'Despensa',
        area: [
          { x: 500, y: 500 },
          { x: 700, y: 500 },
          { x: 700, y: 700 },
          { x: 500, y: 700 },
        ],
      }),
    );
    const salaId = (evSala[0] as { sala: SalaNaMesa }).sala.id;
    const evPorta = eventos(
      m.mesa.aplicar(m.ana, {
        type: 'door.create',
        rotulo: 'Porta da despensa',
        x: 200,
        y: 200,
        acesso: 'livre',
        salaId,
        breuIds: [breuCantoId],
        tranca: CADEADO,
      }),
    );
    const portaId = (evPorta[0] as { porta: PortaNaMesa }).porta.id;
    eventos(m.mesa.aplicar(m.ana, { type: 'door.lock', portaId, acao: 'abrirChave' }));
    eventos(m.mesa.aplicar(m.bia, { type: 'door.toggle', portaId, aberta: true }));
    expect(sobBreu(m.mesa.estado.breu, { x: 600, y: 600 })).toBe(false);
    expect(sobBreu(m.mesa.estado.breu, { x: 950, y: 250 })).toBe(false);

    // 4) POI com informação descoberta e tranca aberta
    const evPoi = eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.create',
        nome: 'Escrivaninha',
        x: 220,
        y: 220,
        pericias: [{ periciaId: 'percepcao' }],
        informacoes: [{ id: 'info-1', periciaId: 'percepcao', nivel: 1, texto: 'Bilhete rasgado' }],
        desafio: { tipo: 'tranca', tranca: CADEADO },
      }),
    );
    const poiId = (evPoi[0] as { poi: PoiNaMesa }).poi.id;
    eventos(m.mesa.aplicar(m.ana, { type: 'poi.lock', poiId, acao: 'abrirChave' }));
    eventos(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'investigar',
        periciaId: 'percepcao',
      }),
    );
    const poiAntes = m.mesa.estado.pois.find((p) => p.id === poiId);
    expect(poiAntes?.informacoes[0]?.descoberta).toBe(true);
    expect(poiAntes?.estadoDesafio && ehEstadoDaTranca(poiAntes.estadoDesafio)).toBe(true);
    expect(
      poiAntes?.estadoDesafio && ehEstadoDaTranca(poiAntes.estadoDesafio)
        ? poiAntes.estadoDesafio.aberta
        : false,
    ).toBe(true);

    // 5) Passagem revelada e destrancada rumo à Cena B
    const evPassagem = eventos(
      m.mesa.aplicar(m.ana, {
        type: 'portal.create',
        destinoMapaId: m.cenaB.id,
        rotulo: 'Escada para o porão',
        x: 240,
        y: 240,
        acesso: 'livre',
        oculto: true,
        tranca: CADEADO,
      }),
    );
    const passagemId = (evPassagem[0] as { passagem: PassagemNaMesa }).passagem.id;
    eventos(m.mesa.aplicar(m.ana, { type: 'portal.update', passagemId, oculto: false }));
    eventos(m.mesa.aplicar(m.ana, { type: 'portal.lock', passagemId, acao: 'abrirChave' }));

    // 6) NPC movido
    const evNpc = eventos(
      m.mesa.aplicar(m.ana, {
        type: 'token.create',
        nome: 'Zelador',
        x: 150,
        y: 150,
      }),
    );
    const npcId = (evNpc[0] as { token: TokenNaMesa }).token.id;
    eventos(m.mesa.aplicar(m.ana, { type: 'token.move', tokenId: npcId, x: 320, y: 280 }));

    const breuAntes = structuredClone(m.mesa.estado.breu);

    // Travessia Cena A -> Cena B
    eventos(m.mesa.aplicar(m.bia, { type: 'portal.enter', passagemId }));
    expect(m.mesa.estado.mapa).toMatchObject({
      id: m.cenaB.id,
      paiNome: 'Mansão — Hall',
      ambiente: 'amb:drone',
    });
    expect(m.mesa.estado.nevoa).toBe(80);
    expect(m.mesa.estado.trilha).toMatchObject({ faixaId: 'amb:drone', volume: 0.65 });
    expect(m.mesa.estado.props).toEqual([]);
    expect(m.mesa.estado.portas).toEqual([]);
    expect(m.mesa.estado.pois).toEqual([]);
    expect(m.mesa.estado.breu).toEqual([]);
    expect(m.mesa.estado.nevoaAreas).toEqual([]);
    expect(m.mesa.estado.tokens.some((t) => t.nome === 'Zelador')).toBe(false);

    // Altera Cena B para confirmar isolamento entre cenas
    eventos(m.mesa.aplicar(m.ana, { type: 'mist.set', nivel: 85 }));
    eventos(m.mesa.aplicar(m.ana, { type: 'token.create', nome: 'Vulto', x: 400, y: 400 }));

    // Retorno Cena B -> Cena A
    eventos(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.cenaA.id }));

    const conferirCenaA = (estado: typeof m.mesa.estado) => {
      expect(estado.mapa).toMatchObject({ id: m.cenaA.id, ambiente: 'amb:chuva' });
      expect(estado.nevoa).toBe(62);
      expect(estado.trilha).toMatchObject({ faixaId: 'amb:chuva', volume: 0.65 });
      expect(estado.breu).toEqual(breuAntes);
      expect(sobBreu(estado.breu, { x: 600, y: 600 })).toBe(false);
      expect(sobBreu(estado.breu, { x: 950, y: 250 })).toBe(false);
      expect(estado.nevoaAreas).toHaveLength(1);
      expect(estado.nevoaAreas[0]?.nivel).toBe(70);

      expect(estado.props).toHaveLength(1);
      expect(estado.props[0]).toMatchObject({
        id: propCriado.id,
        x: 360,
        y: 410,
        rotacao: 90,
      });

      const poi = estado.pois.find((p) => p.id === poiId);
      expect(poi?.informacoes[0]?.descoberta).toBe(true);
      expect(
        poi?.estadoDesafio && ehEstadoDaTranca(poi.estadoDesafio)
          ? poi.estadoDesafio.aberta
          : false,
      ).toBe(true);

      const porta = estado.portas?.find((d) => d.id === portaId);
      expect(porta).toMatchObject({
        rotulo: 'Porta da despensa',
        aberta: true,
        salaId,
      });
      expect(porta?.estadoTranca?.aberta).toBe(true);

      const passagem = estado.passagens.find((p) => p.id === passagemId);
      expect(passagem).toMatchObject({
        rotulo: 'Escada para o porão',
        oculto: false,
      });
      expect(passagem?.estadoTranca?.aberta).toBe(true);

      const zelador = estado.tokens.find((t) => t.id === npcId);
      expect(zelador).toMatchObject({ nome: 'Zelador', x: 320, y: 280 });
      expect(estado.tokens.some((t) => t.nome === 'Vulto')).toBe(false);
    };

    conferirCenaA(m.mesa.estado);

    // Simula reinício completo do servidor
    m.mesas.salvarTudo();
    const recarregada = new Mesas(m.db).obter(m.caso);
    conferirCenaA(recarregada.estado);

    // Verifica também que a Cena B salvou suas próprias alterações
    eventos(recarregada.aplicar(m.ana, { type: 'map.activate', mapaId: m.cenaB.id }));
    expect(recarregada.estado.nevoa).toBe(85);
    expect(recarregada.estado.trilha).toMatchObject({ faixaId: 'amb:drone', volume: 0.65 });
    expect(recarregada.estado.tokens.find((t) => t.nome === 'Vulto')).toMatchObject({
      x: 400,
      y: 400,
    });
  });

  it('mantém a trilha desligada na ida e volta entre cenas com ambiente configurado', () => {
    const m = montar();
    expect(m.mesa.estado.trilha).toBeNull();

    eventos(m.mesa.aplicar(m.ana, { type: 'mist.set', nivel: 30 }));
    eventos(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.cenaB.id }));
    expect(m.mesa.estado.trilha).toBeNull();
    expect(m.mesa.estado.nevoa).toBe(80);
    expect(m.mesa.estado.mapa?.ambiente).toBe('amb:drone');

    eventos(m.mesa.aplicar(m.ana, { type: 'mist.set', nivel: 75 }));
    eventos(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.cenaA.id }));
    expect(m.mesa.estado.trilha).toBeNull();
    expect(m.mesa.estado.nevoa).toBe(30);
    expect(m.mesa.estado.mapa?.ambiente).toBe('amb:chuva');
  });
});
