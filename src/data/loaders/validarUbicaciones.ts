import { getDimensiones } from '@/data/maps';

interface Ubicacion { id: string; biomaId: string; x: number; y: number }

/** Lanza si algo está ubicado fuera del mapa de su bioma, o en un bioma no declarado. */
export function validarUbicaciones(archivo: string, ubicaciones: readonly Ubicacion[]): void {
  for (const { id, biomaId, x, y } of ubicaciones) {
    const { ancho, alto } = getDimensiones(biomaId);
    if (x < 0 || y < 0 || x >= ancho || y >= alto) {
      throw new Error(
        `[${archivo}] "${id}" está en (${x}, ${y}), fuera del mapa de "${biomaId}" (${ancho}×${alto}).`,
      );
    }
  }
}
