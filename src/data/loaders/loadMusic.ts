import musicaJson from '@/data/json/music.json';
import { MusicaJsonSchema } from '@/data/schemas/music.schema';
import type { BiomaMusicaConfig } from '@/data/schemas/music.schema';

function loadMusic(): Record<string, BiomaMusicaConfig> {
  return MusicaJsonSchema.parse(musicaJson);
}

export const MUSICA: Record<string, BiomaMusicaConfig> = loadMusic();
