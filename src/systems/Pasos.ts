import { getBiome } from '@/data/loaders/loadBiomes';
import type { Paso } from '@/data/schemas/biome.schema';
import type { DatosCivil } from '@/data/loaders/loadCivilians';

/** Paso a otro bioma ubicado en (x, y), si hay uno. */
export function pasoEn(biomaId: string, x: number, y: number): Paso | undefined {
  return getBiome(biomaId).pasos.find((p) => p.x === x && p.y === y);
}

/** Guardias de los pasos del bioma, ubicados tapando el camino o al costado según el progreso. */
export function guardiasDe(biomaId: string, getFlag: (id: string) => boolean): DatosCivil[] {
  return getBiome(biomaId).pasos.flatMap(({ id, guardia }) => {
    if (!guardia) return [];
    const puesto = getFlag(guardia.flagApertura) ? guardia.abierto : guardia.cerrado;
    return [{
      id: `guardia_${id}`,
      biomaId,
      nombre: guardia.nombre,
      spriteKey: guardia.spriteKey,
      tileX: puesto.x,
      tileY: puesto.y,
      dialogos: [puesto.dialogo],
    }];
  });
}
