import type { Criatura } from '@/entities/Criatura';
import type { Movimiento } from '@/data/moves';

/** Multiplicador de precisión según las etapas de evasión del que recibe. */
export const MULT_EVASION: readonly number[] = [1.0, 0.75, 0.6];

/** Poder del movimiento contando su condición, si la cumple. */
export function poderEfectivo(movimiento: Movimiento, atacante: Criatura, defensor: Criatura): number {
  const extra = movimiento.potenciaCondicional;
  if (!extra) return movimiento.poder;
  const cumple =
    extra.condicion === 'vida_baja' ? atacante.hpActual < atacante.hpMax / 2 :
    extra.condicion === 'primer_turno' ? atacante.turnosActivo === 0 :
    defensor.debilitado;
  return cumple ? movimiento.poder * extra.multiplicador : movimiento.poder;
}
