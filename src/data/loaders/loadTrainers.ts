import { validarUbicaciones } from '@/data/loaders/validarUbicaciones';
import trainersJson from '@/data/json/trainers.json';
import { EntrenadoresArraySchema } from '@/data/schemas/trainer.schema';
import type { TrampaId } from '@/data/schemas/item.schema';
import { ESPECIES } from '@/data/loaders/loadCreatures';

export interface EquipoEntrenador {
  especieId: string;
  nivel: number;
}

export interface DatosEntrenador {
  id: string;
  biomaId: string;
  nombre: string;
  tileX: number;
  tileY: number;
  direccion: 'up' | 'down' | 'left' | 'right';
  visionTiles: number;
  equipo: EquipoEntrenador[];
  esJefeFinal?: boolean;
  spriteKey?: string;
  flagDerrota?: string;
  dialogoPreBatalla?: string;
  dialogoPostDerrota?: string;
  modoActivacion: 'vision' | 'dialogo';
  esComercio: boolean;
  esVeterinario: boolean;
  recompensaTrampas?: { tipo: TrampaId; cantidad: number };
  recompensaCriatura?: { especieId: string; nivel: number };
}

function loadTrainers(): DatosEntrenador[] {
  let parsed;
  try {
    parsed = EntrenadoresArraySchema.parse(trainersJson);
  } catch (err) {
    console.error('Error parsing trainers.json:', err);
    throw new Error('Failed to load trainers data. Check trainers.json structure.');
  }

  for (const t of parsed) {
    for (const m of t.equipo) {
      if (!ESPECIES[m.especieId]) {
        throw new Error(`Trainer ${t.id} references unknown species: ${m.especieId}`);
      }
    }
  }

  validarUbicaciones(
    'trainers.json',
    parsed.map((t) => ({ id: t.id, biomaId: t.biomaId, x: t.tileX, y: t.tileY })),
  );
  return parsed.map((t) => ({
    ...t,
    esJefeFinal: t.esJefeFinal || undefined,
    spriteKey: t.spriteKey,
    flagDerrota: t.flagDerrota,
    dialogoPreBatalla: t.dialogoPreBatalla,
    dialogoPostDerrota: t.dialogoPostDerrota,
    modoActivacion: t.modoActivacion,
    esComercio: t.esComercio,
    esVeterinario: t.esVeterinario,
    recompensaTrampas: t.recompensaTrampas,
    recompensaCriatura: t.recompensaCriatura,
  }));
}

export const DATOS_ENTRENADORES: DatosEntrenador[] = loadTrainers();
