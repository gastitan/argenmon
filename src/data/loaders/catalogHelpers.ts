import { TABLAS_ENCUENTROS } from './loadEncounters';
import { DATOS_ENTRENADORES } from './loadTrainers';
import { BIOMES } from './loadBiomes';
import { ESPECIES } from './loadCreatures';

export interface HabitatDescriptor {
  biomaId: string;
  tipoTile: string;
}

const TILE_LABELS: Record<string, string> = {
  pasto_alto: 'pasto alto',
  orilla: 'orilla',
  monte: 'monte',
};

function tileLabel(tipoTile: string): string {
  return TILE_LABELS[tipoTile] ?? tipoTile;
}

// Índice inverso: dado un especieId, devuelve en qué biomas/tiles aparece en encuentros wild.
// Array vacío = especie no-wild (criatura de entrenador, recompensa, etc.)
export function habitatPorEspecie(especieId: string): HabitatDescriptor[] {
  const vistos = new Set<string>();
  const resultado: HabitatDescriptor[] = [];
  for (const [biomaId, zonas] of TABLAS_ENCUENTROS) {
    for (const [, tabla] of zonas) {
      if (tabla.criaturas.some((c) => c.especieId === especieId)) {
        const key = `${biomaId}:${tabla.tipoTile}`;
        if (!vistos.has(key)) {
          vistos.add(key);
          resultado.push({ biomaId, tipoTile: tabla.tipoTile });
        }
      }
    }
  }
  return resultado;
}

// Texto de hábitat para la ficha del catálogo. Nunca devuelve vacío ni undefined.
// Precedencia: habitatManual (escrito a mano) > derivado de encounters.json > fallback.
export function textoHabitat(especieId: string): string {
  const habitatManual = ESPECIES[especieId]?.habitatManual;
  if (habitatManual) {
    return habitatManual;
  }
  const descriptors = habitatPorEspecie(especieId);
  if (descriptors.length === 0) {
    return 'No se la encuentra en la naturaleza, la crían.';
  }
  const porBioma = new Map<string, string[]>();
  for (const { biomaId, tipoTile } of descriptors) {
    if (!porBioma.has(biomaId)) porBioma.set(biomaId, []);
    porBioma.get(biomaId)!.push(tileLabel(tipoTile));
  }
  return [...porBioma.entries()]
    .map(([biomaId, tiles]) => {
      const nombre = BIOMES[biomaId]?.nombre ?? biomaId;
      return `${nombre} — ${tiles.join(', ')}`;
    })
    .join('\n');
}

// Bioma donde una especie aparece por primera vez (wild > equipo entrenador > recompensa).
// Devuelve null si no se encuentra en ningún lado conocido.
export function biomaDeEspecie(especieId: string): string | null {
  for (const [biomaId, zonas] of TABLAS_ENCUENTROS) {
    for (const [, tabla] of zonas) {
      if (tabla.criaturas.some((c) => c.especieId === especieId)) {
        return biomaId;
      }
    }
  }
  for (const entrenador of DATOS_ENTRENADORES) {
    if (
      entrenador.equipo.some((m) => m.especieId === especieId) ||
      entrenador.recompensaCriatura?.especieId === especieId
    ) {
      return entrenador.biomaId;
    }
  }
  return null;
}

// Agrupa una lista de especieIds por bioma, en el orden en que se los itera.
// Especies cuyo bioma no se puede determinar quedan bajo 'desconocido'.
export function especiesPorBioma(especieIds: string[]): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const especieId of especieIds) {
    const bioma = biomaDeEspecie(especieId) ?? 'desconocido';
    if (!result.has(bioma)) result.set(bioma, []);
    result.get(bioma)!.push(especieId);
  }
  return result;
}

// Precomputado al cargar el módulo — depende solo de datos JSON estáticos.
export const MAPA_ESPECIES_POR_BIOMA: Map<string, string[]> = especiesPorBioma(Object.keys(ESPECIES));

// Calcula el nuevo scrollOffset dado el cursor, el offset actual, el tamaño del viewport
// y el total de filas. Función pura: enteros adentro, entero afuera.
// Invariantes: resultado en [0, max(0, totalFilas - viewportRows)].
export function calcularScrollOffset(
  cursorIdx: number,
  scrollOffsetActual: number,
  viewportRows: number,
  totalFilas: number,
): number {
  if (cursorIdx < 0) return scrollOffsetActual;
  let offset = scrollOffsetActual;
  if (cursorIdx < offset) {
    offset = cursorIdx;
  } else if (cursorIdx >= offset + viewportRows) {
    offset = cursorIdx - viewportRows + 1;
  }
  const maxOffset = Math.max(0, totalFilas - viewportRows);
  return Math.max(0, Math.min(offset, maxOffset));
}

// Lista de biomaIds desbloqueados para el jugador: el actual, los completados y los ya visitados.
// Función pura para facilitar tests.
export function biomasDesbloqueados(
  biomaActual: string,
  getFlag: (id: string) => boolean,
  biomes: Record<string, { flagCompletado: string }>,
  visitado: (biomaId: string) => boolean = () => false,
): string[] {
  return Object.keys(biomes).filter(
    (biomaId) =>
      biomaId === biomaActual || getFlag(biomes[biomaId].flagCompletado) || visitado(biomaId),
  );
}

// Forma del sello de estado, compartida entre el índice y la ficha. Se dibuja
// con Graphics: Press Start 2P no tiene glifos confiables fuera de Latin-1.
export type FormaSello = 'relleno' | 'hueco';

export function formaSello(estado: 'visto' | 'capturado'): FormaSello {
  return estado === 'capturado' ? 'relleno' : 'hueco';
}

// Cuenta especies capturadas (no 'visto') sobre el total de especies de un bioma.
// Bioma inexistente o sin especies registradas → { capturados: 0, total: 0 }.
export function contarCapturasPorBioma(
  catalogo: Partial<Record<string, 'visto' | 'capturado'>>,
  biomaId: string,
): { capturados: number; total: number } {
  const especies = MAPA_ESPECIES_POR_BIOMA.get(biomaId) ?? [];
  const capturados = especies.filter((especieId) => catalogo[especieId] === 'capturado').length;
  return { capturados, total: especies.length };
}
