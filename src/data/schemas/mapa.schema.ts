import { z } from 'zod';
import { TIPOS_TILE } from '@/data/tile_types';

export const MapaSchema = z
  .object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    tiles: z.array(z.array(z.enum(TIPOS_TILE))),
    trees: z.array(z.object({ x: z.number().int().min(0), y: z.number().int().min(0) })),
  })
  .refine((m) => m.tiles.length === m.height && m.tiles.every((fila) => fila.length === m.width), {
    message: 'Las filas y columnas de tiles deben coincidir con width y height.',
  });

export type MapaJSON = z.infer<typeof MapaSchema>;
