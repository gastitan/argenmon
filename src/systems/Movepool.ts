import { ESPECIES } from '@/data/creatures';

/**
 * Devuelve los movimientos que una criatura de esta especie tendría al nivel dado.
 * Los movimientos propios de la especie entran siempre; los demás lugares, hasta 4, son
 * para los más recientes. En empates de nivel, se conservan los que aparecen más tarde
 * en el movepool (se dropean los primeros al desbordar).
 */
export function movimientosAlNivel(especieId: string, nivel: number): string[] {
  if (nivel <= 0) throw new Error(`movimientosAlNivel: nivel inválido (${nivel})`);
  const especie = ESPECIES[especieId];
  if (!especie) throw new Error(`movimientosAlNivel: especie desconocida (${especieId})`);

  const elegibles = especie.movepool.filter((e) => e.nivel <= nivel);
  const propios = elegibles.filter((e) => e.propio).slice(-4);
  const lugares = 4 - propios.length;
  const resto = elegibles.filter((e) => !e.propio);
  const elegidos = new Set([...propios, ...resto.slice(resto.length - Math.min(lugares, resto.length))]);

  return elegibles.filter((e) => elegidos.has(e)).map((e) => e.movimientoId);
}

/**
 * Devuelve los movimientos que se aprenden al subir de nivelAnterior a nivelNuevo.
 * Filtra entradas con nivel > nivelAnterior y nivel <= nivelNuevo, ordenadas
 * ascendentemente para procesarlas en el orden correcto.
 */
export function nuevosMovimientosAlSubir(
  especieId: string,
  nivelAnterior: number,
  nivelNuevo: number,
): string[] {
  if (nivelNuevo <= nivelAnterior) return [];
  const especie = ESPECIES[especieId];
  if (!especie) throw new Error(`nuevosMovimientosAlSubir: especie desconocida (${especieId})`);

  return especie.movepool
    .filter((e) => e.nivel > nivelAnterior && e.nivel <= nivelNuevo)
    .sort((a, b) => a.nivel - b.nivel)
    .map((e) => e.movimientoId);
}
