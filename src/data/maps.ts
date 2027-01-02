/**
 * Datos del mapa resueltos desde el bioma activo (biomes.json → campo mapa).
 * Editá el mapa visualmente en http://localhost:5173/map-editor (solo en dev).
 * Las zonas de cada mapa se declaran en biomes.json → zonas.
 *
 * Tipos de terreno y su índice para el tileset de Phaser:
 *   pasto        → 0
 *   pasto_alto   → 1  (encuentros)
 *   agua         → 3  (colisión)
 *   vereda       → 4  (transitable, sin encuentros)
 *   monte        → 5  (encuentros)
 *   tierra_pelada→ 6  (transitable, sin encuentros)
 *   camino       → 7  (transitable, sin encuentros)
 *   orilla       → 8  (encuentros en <bioma>_orilla; orilla oeste)
 *   orilla-2     → 9  (mismos encuentros; orilla norte)
 *
 * Los árboles NO usan tile índice 2: están en el campo `trees` del JSON.
 * Su colisión se calcula en utils/colisionMapa.ts, igual que la de los edificios.
 */

import { getBiome } from '@/data/loaders/loadBiomes';
import { MapaSchema, type MapaJSON } from '@/data/schemas/mapa.schema';
import type { Zona } from '@/data/schemas/biome.schema';
import type { TipoTerreno } from '@/data/tile_types';

export type { TipoTerreno } from '@/data/tile_types';

export interface TileData {
  terreno: TipoTerreno;
  zoneId: string;
}

/** Id de la zona que contiene (x, y). Lanza si el tile quedó sin zona. */
export function zonaEn(zonas: readonly Zona[], x: number, y: number): string {
  const zona = zonas.find(
    (z) => x >= z.x1 && x <= z.x2 && y >= (z.y1 ?? 0) && y <= (z.y2 ?? Infinity),
  );
  if (!zona) throw new Error(`[maps] El tile (${x}, ${y}) no pertenece a ninguna zona. Revisá biomes.json.`);
  return zona.id;
}

export function terrenoToTileIndex(terreno: TipoTerreno): number {
  switch (terreno) {
    case 'pasto_alto':    return 1;
    case 'agua':          return 3;
    case 'vereda':        return 4;
    case 'monte':         return 5;
    case 'tierra_pelada': return 6;
    case 'camino':        return 7;
    case 'orilla':        return 8;
    case 'orilla-2':      return 9;
    default:              return 0;
  }
}

// Todo archivo json/map_*.json queda disponible: sumar un bioma no requiere tocar este archivo.
const ARCHIVOS_MAPA = import.meta.glob<unknown>('./json/map_*.json', { eager: true, import: 'default' });

function leerMapa(archivo: string, biomaId: string): MapaJSON {
  const json = ARCHIVOS_MAPA[`./json/${archivo}`];
  if (!json) throw new Error(`[maps] Archivo de mapa "${archivo}" no encontrado para bioma "${biomaId}".`);
  try {
    return MapaSchema.parse(json);
  } catch (err) {
    console.error(`Error parsing ${archivo}:`, err);
    throw new Error(`Failed to load map data. Check ${archivo} structure.`);
  }
}

type BiomeMapCache = {
  mapa: TileData[][];
  arboles: ReadonlySet<string>;
  numeros: number[][];
  ancho: number;
  alto: number;
};

const _cache: Map<string, BiomeMapCache> = new Map();

function getDatosMapa(biomaId: string): BiomeMapCache {
  const cached = _cache.get(biomaId);
  if (cached) return cached;

  const biome = getBiome(biomaId);
  const json = leerMapa(biome.mapa, biomaId);
  const arbolesSet = new Set(json.trees.map(({ x, y }) => `${x},${y}`));

  const mapa: TileData[][] = json.tiles.map((fila, y) =>
    fila.map((terreno, x) => ({
      terreno: arbolesSet.has(`${x},${y}`) ? 'arbol' : terreno,
      zoneId: zonaEn(biome.zonas, x, y),
    }))
  );

  const numeros: number[][] = json.tiles.map((fila) => fila.map(terrenoToTileIndex));

  const result: BiomeMapCache = { mapa, arboles: arbolesSet, numeros, ancho: json.width, alto: json.height };
  _cache.set(biomaId, result);
  return result;
}

/** Array numérico para el tilemap de Phaser del bioma dado. */
export function getMapaNumeros(biomaId: string): number[][] {
  return getDatosMapa(biomaId).numeros;
}

/** Set de posiciones "x,y" que tienen árbol en el bioma dado. */
export function getArboles(biomaId: string): ReadonlySet<string> {
  return getDatosMapa(biomaId).arboles;
}

/** Devuelve el TileData en (tx, ty) para el bioma dado, o undefined si está fuera de rango. */
export function getTileData(tx: number, ty: number, biomaId: string): TileData | undefined {
  return getDatosMapa(biomaId).mapa[ty]?.[tx];
}

/** Tamaño del mapa del bioma, en tiles. */
export function getDimensiones(biomaId: string): { ancho: number; alto: number } {
  const { ancho, alto } = getDatosMapa(biomaId);
  return { ancho, alto };
}
