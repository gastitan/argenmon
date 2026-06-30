import biomeAssetsJson from '@/data/json/biome_assets.json';
import { BiomeAssetsCatalogSchema } from '@/data/schemas/biome_assets.schema';
import type { BiomeAssets, AssetEntry } from '@/data/schemas/biome_assets.schema';
import { TABLAS_ENCUENTROS } from '@/data/loaders/loadEncounters';
import { DATOS_ENTRENADORES } from '@/data/loaders/loadTrainers';
import { OBJETOS_MUNDO } from '@/data/loaders/loadWorldObjects';

export type { BiomeAssets, AssetEntry };

/**
 * Valida que cada spriteId referenciado en world_objects.json tenga entrada en
 * algún manifiesto de bioma. Sin esta cobertura, BootScene cargará assets
 * huérfanos o dejará sin cargar objetos visibles en el overworld.
 */
export function validarCoberturaWorldObjects(
  assets: Record<string, BiomeAssets>,
  objetos: { spriteId: string }[],
): void {
  const todasLasKeys = new Set<string>();
  for (const biomeAssets of Object.values(assets)) {
    for (const entry of biomeAssets.worldObjects) todasLasKeys.add(entry.key);
    for (const entry of biomeAssets.customs) todasLasKeys.add(entry.key);
  }
  for (const obj of objetos) {
    if (!todasLasKeys.has(obj.spriteId)) {
      throw new Error(
        `[loadBiomeAssets] spriteId "${obj.spriteId}" en world_objects.json no tiene entrada en ningún manifiesto de bioma. Agregalo a biome_assets.json.`,
      );
    }
  }
}

function cargarBiomeAssets(): Record<string, BiomeAssets> {
  let parsed;
  try {
    parsed = BiomeAssetsCatalogSchema.parse(biomeAssetsJson);
  } catch (err) {
    console.error('Error parsing biome_assets.json:', err);
    throw new Error('Failed to load biome assets manifest. Check biome_assets.json structure.');
  }
  validarCoberturaWorldObjects(parsed, OBJETOS_MUNDO);
  return parsed;
}

export const ASSETS_POR_BIOMA: Record<string, BiomeAssets> = cargarBiomeAssets();

/**
 * Devuelve el set de especieId que deben cargarse para un bioma dado.
 * Fuentes: tablas de encuentro + equipos de entrenadores + recompensaCriatura.
 * Las criaturas NO se listan en el manifiesto; se derivan aquí para
 * evitar desincronización al agregar criaturas a encuentros/entrenadores.
 */
export function derivarEspeciesDelBioma(biomaId: string): Set<string> {
  const especies = new Set<string>();

  const tablasbioma = TABLAS_ENCUENTROS.get(biomaId);
  if (tablasbioma) {
    for (const tabla of tablasbioma.values()) {
      for (const entrada of tabla.criaturas) especies.add(entrada.especieId);
    }
  }

  for (const trainer of DATOS_ENTRENADORES) {
    if (trainer.biomaId !== biomaId) continue;
    for (const miembro of trainer.equipo) especies.add(miembro.especieId);
    if (trainer.recompensaCriatura) especies.add(trainer.recompensaCriatura.especieId);
  }

  return especies;
}
