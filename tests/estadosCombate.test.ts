import { describe, it, expect } from 'vitest';
import { BattleSystem } from '@/systems/BattleSystem';
import { poderEfectivo } from '@/systems/reglasCombate';
import type { EventoBatalla } from '@/systems/BattleSystem';
import { Criatura, ETAPA_MAX } from '@/entities/Criatura';
import { ESPECIES } from '@/data/creatures';
import { MOVIMIENTOS } from '@/data/moves';
import type { Movimiento } from '@/data/moves';
import { MovimientoJSONSchema } from '@/data/schemas/move.schema';
import { intentarCaptura } from '@/systems/CaptureSystem';
import { TRAMPAS } from '@/data/items';
import { crearRNG } from '@/utils/rng';

const base: Movimiento = {
  id: 'prueba', nombre: 'Prueba', tipo: 'Normal', categoria: 'estado',
  poder: 0, precision: 100, pp: 20, prioridad: 0,
};
const NADA: Movimiento = { ...base, id: 'nada', nombre: 'Nada' };
const GOLPE: Movimiento = { ...base, id: 'golpe', nombre: 'Golpe', categoria: 'fisico', poder: 40 };
const EMBARRAR: Movimiento = { ...base, efecto: { tipo: 'embarrar', objetivo: 'defensor', turnos: 3 } };
const ESPANTAR: Movimiento = { ...base, efecto: { tipo: 'espantar', objetivo: 'defensor' } };
const GUARDIA: Movimiento = {
  ...base, prioridad: 3,
  efecto: { tipo: 'guardia', objetivo: 'atacante', fraccionDanio: 0.25, fraccionCura: 1 / 6 },
};

function criatura(id: string, ...movs: Movimiento[]): Criatura {
  const c = new Criatura(ESPECIES[id], 10);
  c.movimientos.splice(0, c.movimientos.length, ...movs.map((m) => ({ movimiento: m, ppActual: m.pp })));
  return c;
}

function batalla(jugador: Criatura[], rival: Criatura[], movRival: Movimiento = NADA, seed = 3): BattleSystem {
  const sys = new BattleSystem(jugador, rival, { seed, elegirRival: () => movRival });
  sys.iniciar();
  return sys;
}

const atacar = (sys: BattleSystem, idx = 0): EventoBatalla[] =>
  sys.ejecutarTurno({ tipo: 'atacar', movimientoIdx: idx });

describe('Embarrado', () => {
  it('baja la velocidad a la mitad y se va a los 3 turnos', () => {
    const j = criatura('hornero', EMBARRAR, NADA);
    const r = criatura('peludo', NADA);
    const sys = batalla([j], [r]);
    atacar(sys);
    expect(r.estadoAlterado).toBe('embarrado');
    expect(r.statEfectivo('vel')).toBe(Math.floor(r.vel / 2));
    atacar(sys, 1);
    expect(r.estadoAlterado).toBe('embarrado');
    const eventos = atacar(sys, 1);
    expect(r.estadoAlterado).toBeNull();
    expect(eventos.some((e) => e.tipo === 'cambio_estado' && e.estado === null && e.esJugador === false)).toBe(true);
  });

  it('cambia quién pega primero', () => {
    const rapida = criatura('liebre', GOLPE);
    const lenta = criatura('hornero', GOLPE);
    const primero = (): string | undefined =>
      atacar(batalla([rapida], [lenta], GOLPE)).find((e) => e.mensaje?.includes('usó'))?.mensaje;
    expect(primero()).toContain('Liebre');
    rapida.estadoAlterado = 'embarrado';
    rapida.turnosEmbarrado = 3;
    expect(primero()).toContain('Hornero');
  });
});

describe('Espantado', () => {
  it('pierde la próxima acción una sola vez por combate', () => {
    const j = criatura('liebre', ESPANTAR);
    const r = criatura('peludo', GOLPE);
    const sys = batalla([j], [r], GOLPE);
    atacar(sys);
    expect(j.hpActual).toBe(j.hpMax);
    expect(r.estadoAlterado).toBeNull();
    const eventos = atacar(sys);
    expect(eventos.some((e) => e.mensaje === 'No pasó nada.')).toBe(true);
    expect(j.hpActual).toBeLessThan(j.hpMax);
  });

  it('no gasta PP del movimiento que no llegó a usar', () => {
    const r = criatura('peludo', GOLPE);
    atacar(batalla([criatura('liebre', ESPANTAR)], [r], GOLPE));
    expect(r.movimientos[0].ppActual).toBe(GOLPE.pp);
  });
});

describe('Un solo estado a la vez', () => {
  it('no se puede embarrar a una criatura envenenada', () => {
    const r = criatura('peludo', NADA);
    r.estadoAlterado = 'envenenado';
    atacar(batalla([criatura('hornero', EMBARRAR)], [r]));
    expect(r.estadoAlterado).toBe('envenenado');
  });

  it.each(['envenenado', 'embarrado', 'espantado'] as const)('%s mejora la captura', (estado) => {
    const exitos = (e: typeof estado | null): number => {
      let n = 0;
      for (let seed = 0; seed < 400; seed++) {
        const r = criatura('peludo', NADA);
        r.estadoAlterado = e;
        if (intentarCaptura(r, TRAMPAS.trampaFina, crearRNG(seed)).exito) n++;
      }
      return n;
    };
    expect(exitos(estado)).toBeGreaterThan(exitos(null));
  });
});

describe('Guardia', () => {
  it('recibe un cuarto del daño, recupera vida y no funciona dos turnos seguidos', () => {
    const j = criatura('hornero', GUARDIA);
    const r = criatura('peludo', GOLPE);
    j.hpActual = 10;
    const sys = batalla([j], [r], GOLPE);
    const danio = (evs: EventoBatalla[]): number => evs.find((e) => e.tipo === 'danio_jugador')?.cantidad ?? 0;

    const primero = atacar(sys);
    expect(primero.find((e) => e.tipo === 'cura_jugador')?.nuevoHp).toBe(10 + Math.floor(j.hpMax / 6));
    const segundo = atacar(sys);
    expect(segundo.some((e) => e.tipo === 'cura_jugador')).toBe(false);
    expect(danio(primero)).toBeLessThan(danio(segundo));
    expect(atacar(sys).some((e) => e.tipo === 'cura_jugador')).toBe(true);
  });
});

describe('Modificadores', () => {
  it.each(['atk', 'def', 'atkEsp', 'defEsp', 'vel'] as const)('%s tiene efecto real y tope', (stat) => {
    const mov: Movimiento = { ...base, efecto: { tipo: 'modificador_stat', objetivo: 'atacante', stat, etapas: 1 } };
    const j = criatura('hornero', mov);
    const sys = batalla([j], [criatura('peludo', NADA)]);
    atacar(sys);
    expect(j.statEfectivo(stat)).toBe(Math.floor(j[stat] * 1.5));
    atacar(sys);
    const eventos = atacar(sys);
    expect(j.etapas[stat]).toBe(ETAPA_MAX);
    expect(eventos.some((e) => e.mensaje === 'No pasó nada.')).toBe(true);
  });

  it('la defensa especial reduce el daño especial', () => {
    const especial: Movimiento = { ...GOLPE, categoria: 'especial' };
    const recibido = (etapa: number): number => {
      const r = criatura('peludo', NADA);
      r.etapas.defEsp = etapa;
      atacar(batalla([criatura('yarara', especial)], [r]));
      return r.hpMax - r.hpActual;
    };
    expect(recibido(2)).toBeLessThan(recibido(0));
  });

  it('se borran al cambiar de criatura, pero el veneno queda', () => {
    const j = criatura('hornero', NADA);
    const sys = batalla([j, criatura('peludo', NADA)], [criatura('peludo', NADA)]);
    j.etapas.atk = 2;
    j.etapaEvasion = 1;
    j.estadoAlterado = 'envenenado';
    sys.ejecutarTurno({ tipo: 'cambiar', idx: 1 });
    expect(j.etapas.atk).toBe(0);
    expect(j.etapaEvasion).toBe(0);
    expect(j.estadoAlterado).toBe('envenenado');
  });

  it('el barro no sobrevive al cambio', () => {
    const j = criatura('hornero', NADA);
    const sys = batalla([j, criatura('peludo', NADA)], [criatura('peludo', NADA)]);
    j.estadoAlterado = 'embarrado';
    j.turnosEmbarrado = 3;
    sys.ejecutarTurno({ tipo: 'cambiar', idx: 1 });
    expect(j.estadoAlterado).toBeNull();
  });
});

describe('Poder condicional', () => {
  const con = (condicion: 'vida_baja' | 'primer_turno' | 'rival_debilitado'): Movimiento =>
    ({ ...GOLPE, potenciaCondicional: { condicion, multiplicador: 2 } });

  it('vida_baja pide menos de media vida', () => {
    const a = criatura('nandu', GOLPE);
    const d = criatura('peludo', GOLPE);
    expect(poderEfectivo(con('vida_baja'), a, d)).toBe(40);
    a.hpActual = Math.floor(a.hpMax / 2) - 1;
    expect(poderEfectivo(con('vida_baja'), a, d)).toBe(80);
  });

  it('rival_debilitado cuenta estados y stats bajadas', () => {
    const a = criatura('zorro', GOLPE);
    const d = criatura('peludo', GOLPE);
    expect(poderEfectivo(con('rival_debilitado'), a, d)).toBe(40);
    d.etapas.def = -1;
    expect(poderEfectivo(con('rival_debilitado'), a, d)).toBe(80);
  });

  it('primer_turno sigue disponible después de entrar por un cambio', () => {
    const y = criatura('yarara', NADA);
    const r = criatura('peludo', NADA);
    const sys = batalla([criatura('hornero', NADA), y], [r]);
    sys.ejecutarTurno({ tipo: 'cambiar', idx: 1 });
    expect(poderEfectivo(con('primer_turno'), y, r)).toBe(80);
    atacar(sys);
    expect(poderEfectivo(con('primer_turno'), y, r)).toBe(40);
  });
});

describe('Infalible', () => {
  it('acierta aunque la precisión sea 0', () => {
    const r = criatura('peludo', NADA);
    r.etapaEvasion = 2;
    atacar(batalla([criatura('sabueso', { ...GOLPE, precision: 0, infalible: true })], [r]));
    expect(r.hpActual).toBeLessThan(r.hpMax);
  });
});

describe('Eventos de cambio', () => {
  it('llevan la vida que tenía la criatura al entrar, antes de que le peguen', () => {
    const nueva = criatura('peludo', NADA);
    const sys = batalla([criatura('hornero', NADA), nueva], [criatura('liebre', GOLPE)], GOLPE);
    const ev = sys.ejecutarTurno({ tipo: 'cambiar', idx: 1 }).find((e) => e.tipo === 'cambio_jugador');
    expect(ev?.criatura).toBe(nueva);
    expect(ev?.nuevoHp).toBe(nueva.hpMax);
    expect(nueva.hpActual).toBeLessThan(nueva.hpMax);
  });
});

describe('Schema de movimientos', () => {
  it('rechaza un efecto desconocido y una condición desconocida', () => {
    const valido = { ...MOVIMIENTOS.picotazo, efecto: null };
    expect(MovimientoJSONSchema.safeParse(valido).success).toBe(true);
    expect(MovimientoJSONSchema.safeParse({ ...valido, efecto: { tipo: 'dormir' } }).success).toBe(false);
    expect(MovimientoJSONSchema.safeParse({
      ...valido, potenciaCondicional: { condicion: 'luna_llena', multiplicador: 2 },
    }).success).toBe(false);
  });
});
