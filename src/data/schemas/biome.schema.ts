import { z } from 'zod';

export const BiomeSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  jefe: z.string().min(1),
  flagCompletado: z.string().min(1),
  siguienteBioma: z.string().nullable(),
  respawn: z.object({ x: z.number().int(), y: z.number().int() }),
  mapa: z.string().min(1),
});

export type Biome = z.infer<typeof BiomeSchema>;

export const BiomesCatalogSchema = z.record(z.string(), BiomeSchema).refine(
  (rec) => Object.entries(rec).every(([key, val]) => key === val.id),
  { message: 'Cada clave del registro debe coincidir con el campo id del bioma.' }
);

export type BiomesCatalog = z.infer<typeof BiomesCatalogSchema>;
