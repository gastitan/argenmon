import { z } from 'zod';

export const BiomaMusicaSchema = z.object({
  overworldTrack: z.string().min(1),
  battleTrack: z.string().min(1),
});

export const MusicaJsonSchema = z.record(z.string().min(1), BiomaMusicaSchema);

export type BiomaMusicaConfig = z.infer<typeof BiomaMusicaSchema>;
export type MusicaJson = z.infer<typeof MusicaJsonSchema>;
