import { z } from 'zod';

const coord = z.number().int().min(0);

/** Rectángulo de zona. Sin y1/y2 ocupa todo el alto. Si dos se pisan, gana la primera de la lista. */
export const ZonaSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  x1: coord,
  x2: coord,
  y1: coord.optional(),
  y2: coord.optional(),
});

const PosicionGuardiaSchema = z.object({ x: coord, y: coord, dialogo: z.string().min(1) });

/** Personaje que tapa el paso hasta que se activa `flagApertura`; después se corre y queda abierto. */
export const GuardiaSchema = z.object({
  nombre: z.string().min(1),
  spriteKey: z.string().min(1),
  flagApertura: z.string().min(1),
  cerrado: PosicionGuardiaSchema,
  abierto: PosicionGuardiaSchema,
});

export const PasoSchema = z.object({
  id: z.string().min(1),
  x: coord,
  y: coord,
  destino: z.object({ biomaId: z.string().min(1), x: coord, y: coord }),
  guardia: GuardiaSchema.optional(),
});

export const BiomeSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  // null mientras el bioma no tenga jefe diseñado.
  jefe: z.string().min(1).nullable(),
  flagCompletado: z.string().min(1),
  siguienteBioma: z.string().nullable(),
  respawn: z.object({ x: z.number().int(), y: z.number().int() }),
  mapa: z.string().min(1),
  zonas: z.array(ZonaSchema).min(1),
  pasos: z.array(PasoSchema).default([]),
});

export type Zona = z.infer<typeof ZonaSchema>;
export type Paso = z.infer<typeof PasoSchema>;
export type Biome = z.infer<typeof BiomeSchema>;

export const BiomesCatalogSchema = z.record(z.string(), BiomeSchema).superRefine((rec, ctx) => {
  for (const [clave, bioma] of Object.entries(rec)) {
    if (clave !== bioma.id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [clave, 'id'],
        message: 'Cada clave del registro debe coincidir con el campo id del bioma.',
      });
    }
    bioma.pasos.forEach((paso, i) => {
      if (!rec[paso.destino.biomaId]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [clave, 'pasos', i, 'destino', 'biomaId'],
          message: `El paso "${paso.id}" lleva a un bioma no declarado: "${paso.destino.biomaId}".`,
        });
      }
    });
  }
});

export type BiomesCatalog = z.infer<typeof BiomesCatalogSchema>;
