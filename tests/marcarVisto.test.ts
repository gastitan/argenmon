import { describe, it, expect, beforeEach } from 'vitest';
import { GameState } from '@/state/GameState';
import { BattleSystem } from '@/systems/BattleSystem';
import { Criatura } from '@/entities/Criatura';
import { ESPECIES } from '@/data/creatures';
import type { EspecieId } from '@/data/creatures';

function mk(id: EspecieId, nivel = 5): Criatura {
  return new Criatura(ESPECIES[id], nivel);
}

describe('marcarVisto — criaturas de entrenador', () => {
  beforeEach(() => {
    delete GameState.datos.catalogo['sabueso'];
    delete GameState.datos.catalogo['jabali'];
  });

  it('marcarVisto registra "visto" para una especie solo-de-entrenador (sabueso)', () => {
    GameState.marcarVisto('sabueso');
    expect(GameState.datos.catalogo['sabueso']).toBe('visto');
  });

  it('ver una criatura ya "capturada" no la degrada a "visto"', () => {
    GameState.datos.catalogo['sabueso'] = 'capturado';
    GameState.marcarVisto('sabueso');
    expect(GameState.datos.catalogo['sabueso']).toBe('capturado');
  });

  it('la primera criatura del entrenador queda "visto" al iniciar (simula BattleScene.create)', () => {
    const sistema = new BattleSystem(
      [mk('hornero', 5)],
      [mk('sabueso', 5)],
      { esWild: false, entrenadorNombre: 'Don Hilario', seed: 1 },
    );
    sistema.iniciar();

    // Replica lo que BattleScene.create() hace tras construir el sistema
    GameState.marcarVisto(sistema.estado.rival.especie.id as EspecieId);

    expect(GameState.datos.catalogo['sabueso']).toBe('visto');
  });

  it('auto-switch marca la 2da criatura del entrenador cuando entra al campo (simula handler cambio_rival)', () => {
    const sistema = new BattleSystem(
      [mk('hornero', 20)],
      [mk('sabueso', 1), mk('jabali', 1)],
      { esWild: false, entrenadorNombre: 'Bartolo', seed: 1 },
    );
    sistema.iniciar();

    // Replica lo que BattleScene.create() hace
    GameState.marcarVisto(sistema.estado.rival.especie.id as EspecieId);

    let cambioRivalOcurrido = false;
    for (let i = 0; i < 40 && sistema.estado.fase !== 'fin'; i++) {
      const eventos = sistema.ejecutarTurno({ tipo: 'atacar', movimientoIdx: 1 });
      for (const ev of eventos) {
        if (ev.tipo === 'cambio_rival') {
          cambioRivalOcurrido = true;
          // Replica lo que BattleScene.procesarEventos() hace en case 'cambio_rival'
          GameState.marcarVisto(sistema.estado.rival.especie.id as EspecieId);
        }
      }
    }

    expect(cambioRivalOcurrido).toBe(true);
    expect(GameState.datos.catalogo['sabueso']).toBe('visto');
    expect(GameState.datos.catalogo['jabali']).toBe('visto');
  });
});
