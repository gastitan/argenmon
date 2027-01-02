import { getArboles } from '@/data/maps';
import { OBJETOS_MUNDO } from '@/data/loaders/loadWorldObjects';
import { resolverFootprint } from '@/utils/worldObjectFootprint';

/** Alto en tiles que bloquea un árbol: el tronco y los dos de arriba que tapa la copa. */
const ALTO_ARBOL = 3;

/** Posiciones "x,y" bloqueadas por árboles y objetos de un bioma. No incluye agua ni personajes. */
export function tilesSolidos(biomaId: string): Set<string> {
  const solidos = new Set<string>();
  for (const key of getArboles(biomaId)) {
    const [x, y] = key.split(',').map(Number);
    for (let i = 0; i < ALTO_ARBOL; i++) solidos.add(`${x},${y - i}`);
  }
  for (const obj of OBJETOS_MUNDO) {
    if (obj.biomaId !== biomaId) continue;
    for (const tile of resolverFootprint(obj)) solidos.add(`${tile.x},${tile.y}`);
  }
  return solidos;
}
