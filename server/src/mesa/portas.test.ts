// Portas internas no mesmo mapa (#231): abertura pelo mestre ou jogador, bloqueio por tranca
// ou ocultação e revelação automática de sala / área de Breu vinculada.
import { afterEach, describe, expect, it } from 'vitest';
import {
  sobBreu,
  type ConfigDaTranca,
  type EventoDaMesa,
  type PortaNaMesa,
  type Rng,
} from '@membrana/shared';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';
import { projetarEstado, projetarEventos } from './projecao.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

const CADEADO: ConfigDaTranca = {
  dados: { quantidade: 2, faces: 6 },
  tentativasMaximas: 4,
  arrombar: { dt: 7, pa: 10 },
};

function montar(sorteio?: Rng) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  const rua = mapaDeTeste({ db }, pessoas.caso, { nome: 'Casa', ativo: true });
  const mesas = new Mesas(db, sorteio ? { sorteio } : {});
  let aberto = true;
  bancos.push({
    close: () => {
      if (!aberto) return;
      aberto = false;
      mesas.salvarTudo();
      sqlite.close();
    },
  });
  return { db, mesas, mesa: mesas.obter(pessoas.caso), rua, ...pessoas };
}

function eventos(r: ResultadoDoComando): EventoDaMesa[] {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r.eventos;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const espectadorBia = (m: ReturnType<typeof montar>) => ({
  id: m.bia.id,
  papel: 'jogador' as const,
  personagemId: m.davi,
});

describe('portas internas ligadas ao Breu (#231)', () => {
  it('mestre cria, edita e apaga portas; só o mestre altera configuração', () => {
    const m = montar();
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'door.create', rotulo: 'Porta', x: 100, y: 100 })),
    ).toBe('Só o mestre mexe nas portas.');

    const evs = eventos(
      m.mesa.aplicar(m.ana, {
        type: 'door.create',
        rotulo: 'Porta do escritório',
        x: 300,
        y: 250,
        acesso: 'mestre',
        oculto: true,
      }),
    );
    const criada = (evs[0] as { porta: PortaNaMesa }).porta;
    expect(criada.id).toMatch(/^dor_/);
    expect(m.mesa.estado.portas).toHaveLength(1);

    // Jogador não recebe porta oculta nem no snapshot nem nos eventos.
    expect(projetarEstado(espectadorBia(m), m.mesa.estado).portas).toEqual([]);

    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'door.update',
        portaId: criada.id,
        rotulo: 'Porta dupla',
        oculto: false,
        acesso: 'livre',
      }),
    );
    expect(m.mesa.estado.portas?.[0]).toMatchObject({
      rotulo: 'Porta dupla',
      oculto: false,
      acesso: 'livre',
    });
    expect(projetarEstado(espectadorBia(m), m.mesa.estado).portas).toHaveLength(1);

    eventos(m.mesa.aplicar(m.ana, { type: 'door.delete', portaId: criada.id }));
    expect(m.mesa.estado.portas).toEqual([]);
  });

  it('abrir a porta revela o Breu da sala e da área vinculada sem duplicar na reabertura', () => {
    const m = montar();
    // Cria uma sala (500..700, 500..700) e duas áreas de cobrir: o mapa todo e um canto separado.
    eventos(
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
    const salaId = m.mesa.estado.salas[0]?.id ?? '';
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'darkness.add',
        forma: { tipo: 'retangulo', x: 0, y: 0, largura: 2000, altura: 1500 },
      }),
    );
    // Retira um pedaço onde fica a porta (200, 200) para ela ser visível aos jogadores.
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'darkness.reveal',
        forma: { tipo: 'retangulo', x: 100, y: 100, largura: 200, altura: 200 },
      }),
    );
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'darkness.add',
        forma: { tipo: 'retangulo', x: 900, y: 200, largura: 150, altura: 150 },
      }),
    );
    const breuCantoId = m.mesa.estado.breu.at(-1)?.id ?? '';

    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'door.create',
        rotulo: 'Porta da despensa',
        x: 200,
        y: 200,
        acesso: 'livre',
        salaId,
        breuIds: [breuCantoId],
      }),
    );
    const portaId = m.mesa.estado.portas?.[0]?.id ?? '';
    // Antes de abrir, a despensa e o canto estão sob breu.
    expect(sobBreu(m.mesa.estado.breu, { x: 600, y: 600 })).toBe(true);
    expect(sobBreu(m.mesa.estado.breu, { x: 950, y: 250 })).toBe(true);

    // Jogador abre a porta -> estado vira aberta e o Breu vinculado é revelado automaticamente.
    const res = m.mesa.aplicar(m.bia, { type: 'door.toggle', portaId });
    const evs = eventos(res);
    expect(evs.some((e) => e.type === 'door.changed')).toBe(true);
    expect(evs.some((e) => e.type === 'darkness.changed')).toBe(true);
    expect(m.mesa.estado.portas?.[0]?.aberta).toBe(true);
    expect(sobBreu(m.mesa.estado.breu, { x: 600, y: 600 })).toBe(false);
    expect(sobBreu(m.mesa.estado.breu, { x: 950, y: 250 })).toBe(false);

    // Fecha e reabre -> não duplica áreas de revelar no array de breu.
    const qtdBreuAposAbrir = m.mesa.estado.breu.length;
    eventos(m.mesa.aplicar(m.bia, { type: 'door.toggle', portaId, aberta: false }));
    const evsReabrir = eventos(
      m.mesa.aplicar(m.bia, { type: 'door.toggle', portaId, aberta: true }),
    );
    expect(evsReabrir.some((e) => e.type === 'darkness.changed')).toBe(false);
    expect(m.mesa.estado.breu).toHaveLength(qtdBreuAposAbrir);
  });

  it('porta trancada ou exclusiva do mestre bloqueia abertura até destrancar, e persiste ao recarregar', () => {
    const m = montar(() => 0); // Todos os dados da senha caem em 1.
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'door.create',
        rotulo: 'Cofre interno',
        x: 120,
        y: 120,
        acesso: 'mestre',
        tranca: CADEADO,
      }),
    );
    const portaId = m.mesa.estado.portas?.[0]?.id ?? '';

    expect(motivo(m.mesa.aplicar(m.bia, { type: 'door.toggle', portaId }))).toBe(
      'Só o mestre abre esta porta.',
    );
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'door.toggle', portaId }))).toBe(
      'A porta está trancada: abra com a chave antes de mexer nela.',
    );

    // Libera acesso e deixa o jogador destrancar com palpite [1, 1].
    eventos(m.mesa.aplicar(m.ana, { type: 'door.update', portaId, acesso: 'livre' }));
    const resUnlock = m.mesa.aplicar(m.bia, {
      type: 'door.unlock',
      portaId,
      palpite: [1, 1],
    });
    const evsUnlock = eventos(resUnlock);
    expect(evsUnlock.some((e) => e.type === 'door.lockChanged')).toBe(true);
    const paraJogador = projetarEventos(
      espectadorBia(m),
      evsUnlock,
      resUnlock.ok ? resUnlock.antes : m.mesa.estado,
      m.mesa.estado,
    );
    expect(paraJogador.some((e) => e.type === 'door.lockChanged')).toBe(true);

    eventos(m.mesa.aplicar(m.bia, { type: 'door.toggle', portaId, aberta: true }));
    m.mesas.salvarTudo();

    const recarregada = new Mesas(m.db).obter(m.caso);
    expect(recarregada.estado.portas?.[0]).toMatchObject({
      rotulo: 'Cofre interno',
      aberta: true,
      acesso: 'livre',
    });
    expect(recarregada.estado.portas?.[0]?.estadoTranca?.aberta).toBe(true);
  });
});
