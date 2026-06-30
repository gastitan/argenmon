export const TIPOS_TILE = [
  'pasto',
  'pasto_alto',
  'agua',
  'arbol',
  'monte',
  'orilla',
  'orilla-2',
  'tierra_pelada',
  'camino',
  'vereda',
] as const;

export type TipoTerreno = typeof TIPOS_TILE[number];
