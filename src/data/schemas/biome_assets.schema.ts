import { z } from 'zod';

const AssetEntrySchema = z.object({
  key: z.string().min(1),
  path: z.string().min(1),
});

export type AssetEntry = z.infer<typeof AssetEntrySchema>;

const BiomeAssetsSchema = z.object({
  tiles: z.array(AssetEntrySchema).min(1),
  arboles: z.array(AssetEntrySchema),
  worldObjects: z.array(AssetEntrySchema),
  customs: z.array(AssetEntrySchema),
});

export type BiomeAssets = z.infer<typeof BiomeAssetsSchema>;

export const BiomeAssetsCatalogSchema = z.record(z.string(), BiomeAssetsSchema);

export type BiomeAssetsCatalog = z.infer<typeof BiomeAssetsCatalogSchema>;
