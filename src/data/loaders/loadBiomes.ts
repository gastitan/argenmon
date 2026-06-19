import biomesJson from '@/data/json/biomes.json';
import { BiomesCatalogSchema, type Biome } from '@/data/schemas/biome.schema';

function cargarBiomas(): Record<string, Biome> {
  let parsed;
  try {
    parsed = BiomesCatalogSchema.parse(biomesJson);
  } catch (err) {
    console.error('Error parsing biomes.json:', err);
    throw new Error('Failed to load biomes catalog. Check biomes.json structure.');
  }
  return parsed;
}

export const BIOMES: Record<string, Biome> = cargarBiomas();

export function getBiome(id: string): Biome {
  const biome = BIOMES[id];
  if (!biome) throw new Error(`[loadBiomes] Bioma desconocido: "${id}". Declaralo en biomes.json.`);
  return biome;
}
