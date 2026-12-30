import { describe, it, expect } from 'vitest';
import { ESPECIES, calcularHP } from '@/data/creatures';
import { MOVIMIENTOS } from '@/data/moves';
import { movimientosAlNivel } from '@/systems/Movepool';
import { crearCriaturaGuardada } from '@/state/GameState';
import type { CriaturaGuardada } from '@/state/GameState';
import { ponerAlDia } from '@/state/ponerAlDia';

const PAMPA = Object.values(ESPECIES).filter((e) => e.id !== 'mara');

describe('Identidad de cada criatura de la Pampa', () => {
  it.each(PAMPA.map((e) => [e.id, e] as const))('%s tiene un movimiento propio desde el nivel 5', (id, especie) => {
    const propios = especie.movepool.filter((e) => e.propio);
    expect(propios.some((e) => e.nivel <= 5)).toBe(true);
    for (const nivel of [5, 10, 15, 20, 30]) {
      const set = movimientosAlNivel(id, nivel);
      expect(set.length).toBeLessThanOrEqual(4);
      expect(new Set(set).size).toBe(set.length);
      for (const p of propios.filter((e) => e.nivel <= nivel)) expect(set).toContain(p.movimientoId);
    }
  });

  it.each(PAMPA.map((e) => [e.id, e] as const))('%s tiene el movepool ordenado y algún ataque en cada nivel', (id, especie) => {
    const niveles = especie.movepool.map((e) => e.nivel);
    expect(niveles).toEqual([...niveles].sort((a, b) => a - b));
    for (let nivel = 1; nivel <= 30; nivel++) {
      expect(movimientosAlNivel(id, nivel).some((m) => MOVIMIENTOS[m].poder > 0)).toBe(true);
    }
  });

  it('ningún movimiento propio se repite entre especies', () => {
    const propios = PAMPA.flatMap((e) => e.movepool.filter((m) => m.propio).map((m) => m.movimientoId));
    expect(new Set(propios).size).toBe(propios.length);
  });

  it('los nombres se pueden dibujar con la fuente del juego', () => {
    for (const m of Object.values(MOVIMIENTOS)) expect(m.nombre).not.toMatch(/[ÁÉÍÓÚ]/);
  });
});

describe('Partidas guardadas antes del cambio', () => {
  const vieja = (id: string, nivel: number, movs: string[]): CriaturaGuardada => ({
    ...crearCriaturaGuardada(id, nivel),
    movimientosActuales: [...movs],
    movimientosAprendidos: [...movs],
    ppActuales: [1, 2, 3, 4],
  });

  it('con lugar libre suma el movimiento propio sin tocar los demás', () => {
    const c = ponerAlDia(vieja('hornero', 8, ['picotazo', 'embestida', 'ala_acero']));
    expect(c.movimientosActuales).toEqual(['picotazo', 'embestida', 'ala_acero', 'nido_barro']);
    expect(c.ppActuales).toEqual([1, 2, 3, MOVIMIENTOS.nido_barro.pp]);
  });

  it('con cuatro movimientos reemplaza el ataque más débil', () => {
    const c = ponerAlDia(vieja('hornero', 14, ['vuelo_rasante', 'embestida', 'ala_acero', 'ala_viento']));
    expect(c.movimientosActuales).toEqual(['vuelo_rasante', 'nido_barro', 'ala_acero', 'ala_viento']);
  });

  it('no se lo da antes de tiempo ni se lo vuelve a dar si lo olvidó', () => {
    expect(ponerAlDia(vieja('hornero', 4, ['picotazo', 'embestida'])).movimientosActuales).toHaveLength(2);
    const olvidado = vieja('hornero', 14, ['vuelo_rasante', 'embestida', 'ala_acero', 'ala_viento']);
    olvidado.movimientosAprendidos.push('nido_barro');
    expect(ponerAlDia(olvidado).movimientosActuales).not.toContain('nido_barro');
  });

  it('recalcula la vida conservando la proporción, y no revive a nadie', () => {
    const c = crearCriaturaGuardada('peludo', 10);
    const esperado = calcularHP(ESPECIES.peludo.hpBase, 10);
    expect(ponerAlDia({ ...c, hpActual: 20, hpMaxCacheado: 40 }).hpActual).toBe(Math.round(esperado / 2));
    expect(ponerAlDia({ ...c, hpActual: 40, hpMaxCacheado: 40 }).hpActual).toBe(esperado);
    expect(ponerAlDia({ ...c, hpActual: 0, hpMaxCacheado: 40 }).hpActual).toBe(0);
  });

  it('correrla dos veces da lo mismo', () => {
    const una = ponerAlDia(vieja('zorro', 16, ['aranazo', 'golpe_rapido', 'escondite', 'embestida']));
    expect(una.movimientosActuales).toEqual(expect.arrayContaining(['amague', 'oportunista']));
    expect(ponerAlDia(una)).toEqual(una);
  });
});
