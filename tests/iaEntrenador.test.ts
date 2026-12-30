import { describe, it, expect } from 'vitest';
import { Criatura } from '@/entities/Criatura';
import { ESPECIES } from '@/data/creatures';
import { MOVIMIENTOS } from '@/data/moves';
import { elegirMovimientoEntrenador } from '@/systems/IAEntrenador';
import { crearRNG } from '@/utils/rng';

const rng = crearRNG(1);
const con = (id: string, nivel: number, ...movs: string[]): Criatura => new Criatura(ESPECIES[id], nivel, movs);
const elige = (propia: Criatura, rival: Criatura): string | undefined => elegirMovimientoEntrenador(propia, rival, rng)?.id;

describe('IA de entrenadores', () => {
  it('remata en lugar de prepararse', () => {
    const rival = con('peludo', 10, 'embestida');
    rival.hpActual = 1;
    expect(elige(con('hornero', 10, 'nido_barro', 'picotazo'), rival)).toBe('picotazo');
  });

  it('el zorro amaga primero y después aprovecha', () => {
    const zorro = con('zorro', 10, 'amague', 'oportunista', 'golpe_rapido');
    const rival = con('peludo', 10, 'embestida');
    expect(elige(zorro, rival)).toBe('amague');
    rival.etapas.def = -1;
    expect(elige(zorro, rival)).toBe('oportunista');
  });

  it('la yarará embosca en su primer turno', () => {
    const yarara = con('yarara', 10, 'emboscada', 'colmillo_venenoso');
    const rival = con('peludo', 10, 'embestida');
    expect(elige(yarara, rival)).toBe('emboscada');
    yarara.turnosActivo = 1;
    expect(elige(yarara, rival)).toBe('colmillo_venenoso');
  });

  it('la vizcacha se refugia solo si está herida y no lo hizo recién', () => {
    const vizcacha = con('vizcacha', 10, 'vizcachera', 'aranazo');
    const rival = con('peludo', 10, 'embestida');
    expect(elige(vizcacha, rival)).toBe('aranazo');
    vizcacha.hpActual = Math.floor(vizcacha.hpMax / 2);
    expect(elige(vizcacha, rival)).toBe('vizcachera');
    vizcacha.guardiaTurnoAnterior = true;
    expect(elige(vizcacha, rival)).toBe('aranazo');
  });

  it('no usa movimientos sin PP y devuelve null si no queda ninguno', () => {
    const c = con('hornero', 10, 'vuelo_rasante', 'picotazo');
    c.movimientos[0].ppActual = 0;
    expect(elige(c, con('peludo', 10))).toBe('picotazo');
    c.movimientos[1].ppActual = 0;
    expect(elegirMovimientoEntrenador(c, con('peludo', 10), rng)).toBeNull();
  });

  it('siempre elige algo que la criatura conoce', () => {
    for (const a of Object.keys(ESPECIES)) for (const b of Object.keys(ESPECIES)) {
      const c = new Criatura(ESPECIES[a], 12);
      const id = elige(c, new Criatura(ESPECIES[b], 12));
      expect(c.movimientos.map((m) => m.movimiento.id)).toContain(id);
      expect(MOVIMIENTOS[id!]).toBeDefined();
    }
  });
});
