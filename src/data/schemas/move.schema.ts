import { z } from 'zod';
import { TipoEnum } from './type.schema';

export { TipoEnum };
export const CategoriaEnum = z.enum(['fisico', 'especial', 'estado']);

const EfectoEnvenenarSchema = z.object({
  tipo: z.literal('envenenar'),
  objetivo: z.literal('defensor'),
});

const EfectoEvasionSchema = z.object({
  tipo: z.literal('evasion'),
  objetivo: z.literal('atacante'),
  etapas: z.number().int().min(1),
  /** Tope de etapas al que llega este movimiento; sin valor usa el tope general. */
  maximo: z.number().int().min(1).max(2).optional(),
});

const EfectoEmbarrarSchema = z.object({
  tipo: z.literal('embarrar'),
  objetivo: z.literal('defensor'),
  turnos: z.number().int().min(1).max(5),
});

const EfectoEspantarSchema = z.object({
  tipo: z.literal('espantar'),
  objetivo: z.literal('defensor'),
});

const EfectoGuardiaSchema = z.object({
  tipo: z.literal('guardia'),
  objetivo: z.literal('atacante'),
  /** Fracción del daño que pasa mientras dura la guardia. */
  fraccionDanio: z.number().min(0).max(1),
  /** Fracción del HP máximo que recupera al usarla. */
  fraccionCura: z.number().min(0).max(1),
});

const StatCombateEnum = z.enum(['atk', 'def', 'atkEsp', 'defEsp', 'vel']);
export type StatCombate = z.infer<typeof StatCombateEnum>;

const EfectoModificadorStatSchema = z.object({
  tipo: z.literal('modificador_stat'),
  objetivo: z.enum(['atacante', 'defensor']),
  stat: StatCombateEnum,
  etapas: z.number().int().min(-2).max(2),
});

const EfectoModificadorMultipleSchema = z.object({
  tipo: z.literal('modificador_multiple'),
  objetivo: z.enum(['atacante', 'defensor']),
  stats: z.array(StatCombateEnum).min(2),
  etapas: z.number().int().min(-2).max(2),
});

export const EfectoMovimientoSchema = z.union([
  EfectoEnvenenarSchema,
  EfectoEvasionSchema,
  EfectoModificadorStatSchema,
  EfectoModificadorMultipleSchema,
  EfectoEmbarrarSchema,
  EfectoEspantarSchema,
  EfectoGuardiaSchema,
]);

export const PotenciaCondicionalSchema = z.object({
  condicion: z.enum(['vida_baja', 'primer_turno', 'rival_debilitado']),
  multiplicador: z.number().min(1).max(3),
});
export type PotenciaCondicional = z.infer<typeof PotenciaCondicionalSchema>;
export type EfectoMovimiento = z.infer<typeof EfectoMovimientoSchema>;
export type EfectoModificadorStat = z.infer<typeof EfectoModificadorStatSchema>;

export const MovimientoJSONSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  tipo: TipoEnum,
  categoria: CategoriaEnum,
  poder: z.number().int().min(0).max(255),
  precision: z.number().int().min(0).max(100),
  pp: z.number().int().min(1).max(64),
  prioridad: z.number().int().min(-7).max(7),
  efecto: EfectoMovimientoSchema.nullable(),
  potenciaCondicional: PotenciaCondicionalSchema.optional(),
  infalible: z.boolean().optional(),
});

export type MovimientoJSON = z.infer<typeof MovimientoJSONSchema>;
export const MovimientosArraySchema = z.array(MovimientoJSONSchema);
