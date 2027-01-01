import { ESPECIES, calcularHP } from '@/data/creatures';
import { MOVIMIENTOS } from '@/data/moves';
import type { CriaturaGuardada } from '@/state/GameState';

/**
 * Adapta una criatura guardada a los datos actuales de su especie: recalcula el HP máximo
 * (conservando la proporción de vida) y le enseña los movimientos propios que todavía no conoce.
 * Correrla dos veces da lo mismo que correrla una.
 */
export function ponerAlDia(criatura: CriaturaGuardada): CriaturaGuardada {
  const especie = ESPECIES[criatura.especieId];
  if (!especie) return criatura;

  const hpMax = calcularHP(especie.hpBase, criatura.nivel);
  const proporcion = criatura.hpActual / criatura.hpMaxCacheado;
  const hpActual = criatura.hpActual <= 0
    ? 0
    : Math.min(hpMax, Math.max(1, Math.round(hpMax * proporcion)));

  const actuales = [...criatura.movimientosActuales];
  const aprendidos = [...criatura.movimientosAprendidos];
  const pps = [...criatura.ppActuales];
  const propios = especie.movepool.filter((e) => e.propio).map((e) => e.movimientoId);

  for (const { movimientoId, nivel, propio } of especie.movepool) {
    if (!propio || nivel > criatura.nivel) continue;
    if (aprendidos.includes(movimientoId) || actuales.includes(movimientoId)) continue;
    const slot = actuales.length < 4 ? actuales.length : slotMenosUtil(actuales, propios);
    actuales[slot] = movimientoId;
    pps[slot] = MOVIMIENTOS[movimientoId].pp;
    aprendidos.push(movimientoId);
  }

  return {
    ...criatura,
    hpActual,
    hpMaxCacheado: hpMax,
    movimientosActuales: actuales,
    movimientosAprendidos: aprendidos,
    ppActuales: [pps[0] ?? 0, pps[1] ?? 0, pps[2] ?? 0, pps[3] ?? 0],
  };
}

/** El ataque de menor poder que no sea propio de la especie. */
function slotMenosUtil(actuales: string[], propios: string[]): number {
  const reemplazables = actuales
    .map((id, slot) => ({ id, slot, poder: MOVIMIENTOS[id]?.poder ?? 0 }))
    .filter(({ id }) => !propios.includes(id));
  const ataques = reemplazables.filter(({ poder }) => poder > 0);
  const [peor] = (ataques.length > 0 ? ataques : reemplazables).sort((a, b) => a.poder - b.poder);
  return peor?.slot ?? 0;
}
