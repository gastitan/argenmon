import { ETAPA_MAX } from '@/entities/Criatura';
import type { Criatura } from '@/entities/Criatura';
import type { Movimiento } from '@/data/moves';
import { damageFormula } from '@/utils/formulas';
import { MULT_EVASION, poderEfectivo } from '@/systems/reglasCombate';
import type { RNG } from '@/utils/rng';

const VARIANCE_MEDIA = 0.925;
/** Puntaje extra por dejar al rival fuera de combate: siempre le gana a un efecto. */
const BONUS_REMATE = 1;
/** La ventaja de entrar en combate se pierde si no se usa ya; los demás efectos pueden esperar. */
const BONUS_PRIMER_TURNO = 0.15;

export function probabilidadAcierto(mov: Movimiento, defensor: Criatura): number {
  if (mov.infalible) return 1;
  return (mov.precision / 100) * MULT_EVASION[Math.min(defensor.etapaEvasion, 2)];
}

/** Daño esperado si pega, sin crítico y con la variación promedio. */
export function danioEsperado(mov: Movimiento, atacante: Criatura, defensor: Criatura, rng: RNG): number {
  if (mov.categoria === 'estado') return 0;
  const fisico = mov.categoria === 'fisico';
  return damageFormula(
    { nivel: atacante.nivel, atk: atacante.statEfectivo(fisico ? 'atk' : 'atkEsp'), tipos: atacante.tipos },
    { def: defensor.statEfectivo(fisico ? 'def' : 'defEsp'), tipos: defensor.tipos },
    { poder: poderEfectivo(mov, atacante, defensor), tipo: mov.tipo },
    rng,
    { forzarCritico: false, forzarVariance: VARIANCE_MEDIA },
  ).danio;
}

function mejorDanio(atacante: Criatura, defensor: Criatura, rng: RNG): number {
  return Math.max(1, ...atacante.movimientos
    .filter((m) => m.ppActual > 0)
    .map((m) => danioEsperado(m.movimiento, atacante, defensor, rng) * probabilidadAcierto(m.movimiento, defensor)));
}

/**
 * Cuánto conviene el efecto de un movimiento, en la misma unidad que el daño:
 * fracción de la vida que le queda al rival.
 */
function valorEfecto(mov: Movimiento, propia: Criatura, rival: Criatura, rng: RNG): number {
  const { efecto } = mov;
  if (!efecto) return 0;

  const golpesParaGanar = Math.ceil(rival.hpActual / mejorDanio(propia, rival, rng));
  const golpesParaPerder = Math.ceil(propia.hpActual / mejorDanio(rival, propia, rng));
  // Preparar algo solo sirve si queda combate para aprovecharlo.
  const hayTiempo = golpesParaGanar >= 2 && golpesParaPerder >= 2;
  const libre = rival.estadoAlterado === null;

  switch (efecto.tipo) {
    case 'envenenar':
      return libre && golpesParaGanar >= 2 ? 0.2 : 0;
    case 'embarrar': {
      const daVuelta = propia.vel < rival.vel && propia.vel > rival.vel / 2;
      return libre && golpesParaGanar >= 2 ? (daVuelta ? 0.25 : 0.05) : 0;
    }
    case 'espantar':
      return libre && !rival.yaEspantado && golpesParaGanar >= 2 ? 0.3 : 0;
    case 'evasion':
      return hayTiempo && propia.etapaEvasion < (efecto.maximo ?? ETAPA_MAX) ? 0.2 : 0;
    case 'guardia': {
      const herida = propia.hpActual < propia.hpMax * 0.7;
      if (propia.guardiaTurnoAnterior || !herida) return 0;
      return rival.estadoAlterado === 'envenenado' ? 0.5 : 0.35;
    }
    case 'modificador_stat':
    case 'modificador_multiple': {
      if (!hayTiempo) return 0;
      const objetivo = efecto.objetivo === 'atacante' ? propia : rival;
      const stats = efecto.tipo === 'modificador_stat' ? [efecto.stat] : efecto.stats;
      const favorece = (efecto.objetivo === 'atacante') === (efecto.etapas > 0);
      if (!favorece) return -0.05;
      const utiles = stats.filter((s) => Math.abs(objetivo.etapas[s] + efecto.etapas) <= ETAPA_MAX);
      if (utiles.length === 0) return 0;
      // La primera etapa rinde más que la segunda.
      const yaPuesto = utiles.some((s) => objetivo.etapas[s] !== 0);
      return (yaPuesto ? 0.12 : 0.3) * Math.min(1, (golpesParaGanar - 1) / 2);
    }
  }
}

export function puntuarMovimiento(mov: Movimiento, propia: Criatura, rival: Criatura, rng: RNG): number {
  const acierto = probabilidadAcierto(mov, rival);
  const danio = danioEsperado(mov, propia, rival, rng);
  if (danio >= rival.hpActual) return acierto * (1 + BONUS_REMATE) + mov.prioridad * 0.1;
  const aciertoEfecto = mov.categoria === 'estado' ? mov.precision / 100 : acierto;
  const ahoraONunca = mov.potenciaCondicional?.condicion === 'primer_turno' && propia.turnosActivo === 0;
  return (danio / rival.hpActual) * acierto + (ahoraONunca ? BONUS_PRIMER_TURNO : 0)
    + valorEfecto(mov, propia, rival, rng) * aciertoEfecto;
}

/** Elige entre los movimientos con PP. Devuelve null si no le queda ninguno. */
export function elegirMovimientoEntrenador(propia: Criatura, rival: Criatura, rng: RNG): Movimiento | null {
  let mejor: Movimiento | null = null;
  let mejorPuntaje = -Infinity;
  for (const { movimiento, ppActual } of propia.movimientos) {
    if (ppActual <= 0) continue;
    const puntaje = puntuarMovimiento(movimiento, propia, rival, rng);
    if (puntaje > mejorPuntaje) {
      mejor = movimiento;
      mejorPuntaje = puntaje;
    }
  }
  return mejor;
}
