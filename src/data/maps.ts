/**
 * Datos del mapa resueltos desde el bioma activo (biomes.json → campo mapa).
 * Editá el mapa visualmente en http://localhost:5173/map-editor (solo en dev).
 *
 * Zonas por X:
 *   pampa_entrada      x 0–5
 *   pampa_wild_low     x 6–15
 *   pampa_tres_sombras x 16–25
 *   pampa_cazadores    x 26–35
 *   pampa_wild_high    x 36–47
 *   pampa_estancia     x 48–59
 *
 * Tipos de terreno y su índice para el tileset de Phaser:
 *   pasto        → 0
 *   pasto_alto   → 1  (encuentros)
 *   agua         → 3  (colisión)
 *   vereda       → 4  (transitable, sin encuentros)
 *   monte        → 5  (encuentros en pampa_cazadores)
 *   tierra_pelada→ 6  (transitable, sin encuentros)
 *   camino       → 7  (transitable, sin encuentros)
 *   orilla       → 8  (encuentros en pampa_orilla; orilla oeste)
 *   orilla-2     → 9  (mismos encuentros; orilla norte)
 *
 * Los árboles NO usan tile índice 2. Su presencia se almacena en el campo
 * `trees` del JSON (o, en formato viejo, en tiles con valor 'arbol').
 * La colisión se registra en tilesObjetosMundo (OverworldScene), igual que edificios.
 */

import mapPampaJson from './json/map_pampa.json';
import { getBiome } from '@/data/loaders/loadBiomes';
import type { TipoTerreno } from '@/data/tile_types';

export type { TipoTerreno } from '@/data/tile_types';

export type ZoneId =
  | 'pampa_entrada'
  | 'pampa_wild_low'
  | 'pampa_tres_sombras'
  | 'pampa_cazadores'
  | 'pampa_wild_high'
  | 'pampa_estancia';

export interface TileData {
  terreno: TipoTerreno;
  zoneId: ZoneId;
}

function zoneForX(x: number): ZoneId {
  if (x <= 5)  return 'pampa_entrada';
  if (x <= 15) return 'pampa_wild_low';
  if (x <= 25) return 'pampa_tres_sombras';
  if (x <= 35) return 'pampa_cazadores';
  if (x <= 47) return 'pampa_wild_high';
  return 'pampa_estancia';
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

type MapJson = { tiles: string[][]; trees?: { x: number; y: number }[] };

const MAP_REGISTRY: Record<string, MapJson> = {
  'map_pampa.json': mapPampaJson as unknown as MapJson,
};

type BiomeMapCache = {
  mapa: TileData[][];
  arboles: ReadonlySet<string>;
  numeros: number[][];
};

const _cache: Map<string, BiomeMapCache> = new Map();

function getDatosMapa(biomaId: string): BiomeMapCache {
  const cached = _cache.get(biomaId);
  if (cached) return cached;

  const biome = getBiome(biomaId);
  const json = MAP_REGISTRY[biome.mapa];
  if (!json) {
    throw new Error(`[maps] Archivo de mapa "${biome.mapa}" no encontrado para bioma "${biomaId}".`);
  }

  const arbolesSet = new Set<string>();
  if (json.trees) {
    for (const { x, y } of json.trees) arbolesSet.add(`${x},${y}`);
  } else {
    json.tiles.forEach((row, y) => row.forEach((t, x) => {
      if (t === 'arbol') arbolesSet.add(`${x},${y}`);
    }));
  }

  const mapa: TileData[][] = json.tiles.map((fila, y) =>
    fila.map((terreno, x) => ({
      terreno: (arbolesSet.has(`${x},${y}`) ? 'arbol' : terreno) as TipoTerreno,
      zoneId: zoneForX(x),
    }))
  );

  const numeros: number[][] = json.tiles.map((fila) =>
    fila.map((t) => terrenoToTileIndex(t as TipoTerreno))
  );

  const result: BiomeMapCache = { mapa, arboles: arbolesSet as ReadonlySet<string>, numeros };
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
