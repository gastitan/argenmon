import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BIOMES, getBiome } from '@/data/loaders/loadBiomes';
import { BIOME_INTROS } from '@/data/loaders/loadBiomeIntros';
import { ASSETS_POR_BIOMA } from '@/data/loaders/loadBiomeAssets';
import { CHARACTER_SPRITES } from '@/data/loaders/loadCharacterSprites';
import { DATOS_CIVILES } from '@/data/loaders/loadCivilians';
import { TABLAS_ENCUENTROS } from '@/data/loaders/loadEncounters';
import { MUSICA } from '@/data/loaders/loadMusic';
import { DATOS_ENTRENADORES } from '@/data/trainers';
import { biomasDesbloqueados } from '@/data/loaders/catalogHelpers';
import { getDimensiones, getTileData, zonaEn } from '@/data/maps';
import { GameState } from '@/state/GameState';
import { guardiasDe, pasoEn } from '@/systems/Pasos';
import { tilesSolidos } from '@/utils/colisionMapa';

vi.stubGlobal('localStorage', { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() });

beforeEach(() => GameState.iniciarNuevaPartida('Test', 'hornero'));

const conFlag = (valor: boolean) => () => valor;

/** Tiles a los que se llega caminando desde `origen`, con las mismas colisiones que el juego. */
function alcanzables(biomaId: string, origen: { x: number; y: number }, abierto: boolean): Set<string> {
  const solidos = tilesSolidos(biomaId);
  const personajes = [
    ...DATOS_CIVILES.filter((c) => c.biomaId === biomaId),
    ...DATOS_ENTRENADORES.filter((t) => t.biomaId === biomaId),
    ...guardiasDe(biomaId, conFlag(abierto)),
  ];
  for (const p of personajes) solidos.add(`${p.tileX},${p.tileY}`);

  const vistos = new Set<string>();
  const pendientes = [origen];
  while (pendientes.length > 0) {
    const { x, y } = pendientes.pop()!;
    const clave = `${x},${y}`;
    const tile = getTileData(x, y, biomaId);
    if (!tile || tile.terreno === 'agua' || solidos.has(clave) || vistos.has(clave)) continue;
    vistos.add(clave);
    pendientes.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
  }
  return vistos;
}

describe('paso de la Pampa al Delta', () => {
  const paso = getBiome('pampa').pasos[0];
  const spawn = getBiome('pampa').respawn;

  it('antes de vencer al Capataz no se llega al paso, pero sí a hablar con el guardia', () => {
    const tiles = alcanzables('pampa', spawn, false);
    const guardia = paso.guardia!.cerrado;
    expect(tiles.has(`${paso.x},${paso.y}`)).toBe(false);
    expect(tiles.has(`${guardia.x - 1},${guardia.y}`)).toBe(true);
  });

  it('después de vencerlo se llega al paso', () => {
    expect(alcanzables('pampa', spawn, true).has(`${paso.x},${paso.y}`)).toBe(true);
  });

  it('lo abre la victoria sobre el Capataz', () => {
    const puesto = () => guardiasDe('pampa', (id) => GameState.obtenerFlag(id))[0];
    expect([puesto().tileX, puesto().tileY]).toEqual([paso.guardia!.cerrado.x, paso.guardia!.cerrado.y]);
    GameState.setearFlag('trainer.capataz_defeated', true);
    expect([puesto().tileX, puesto().tileY]).toEqual([paso.guardia!.abierto.x, paso.guardia!.abierto.y]);
  });
});

describe('todos los pasos', () => {
  for (const bioma of Object.values(BIOMES)) {
    for (const paso of bioma.pasos) {
      it(`${paso.id}: se llega desde el respawn y el destino no queda encerrado ni sobre otro paso`, () => {
        expect(alcanzables(bioma.id, bioma.respawn, true).has(`${paso.x},${paso.y}`)).toBe(true);
        const { biomaId, x, y } = paso.destino;
        const destino = getBiome(biomaId);
        expect(pasoEn(biomaId, x, y)).toBeUndefined();
        expect(alcanzables(biomaId, { x, y }, true).has(`${destino.respawn.x},${destino.respawn.y}`)).toBe(true);
      });

      it(`${paso.id}: el otro lado tiene un paso de vuelta`, () => {
        expect(getBiome(paso.destino.biomaId).pasos.some((p) => p.destino.biomaId === bioma.id)).toBe(true);
      });

      it(`${paso.id}: el sprite del guardia existe`, () => {
        if (!paso.guardia) return;
        expect(CHARACTER_SPRITES.map((s) => s.spriteKey)).toContain(paso.guardia.spriteKey);
      });
    }
  }
});

describe('viajarABioma', () => {
  it('ida y vuelta: solo la primera llegada al Delta es nueva', () => {
    expect(GameState.viajarABioma({ biomaId: 'delta', x: 1, y: 15 })).toBe(true);
    expect(GameState.datos.biomaActual).toBe('delta');
    expect(GameState.datos.posicion).toEqual({ x: 1, y: 15 });
    expect(GameState.viajarABioma({ biomaId: 'pampa', x: 58, y: 22 })).toBe(false);
    expect(GameState.viajarABioma({ biomaId: 'delta', x: 1, y: 15 })).toBe(false);
  });

  it('un bioma visitado sigue en el catálogo aunque no esté completado', () => {
    GameState.viajarABioma({ biomaId: 'delta', x: 1, y: 15 });
    GameState.viajarABioma({ biomaId: 'pampa', x: 58, y: 22 });
    const ids = biomasDesbloqueados('pampa', () => false, BIOMES, (id) => GameState.visitoBioma(id));
    expect(ids).toEqual(['pampa', 'delta']);
  });
});

describe('cada bioma declarado está completo', () => {
  for (const bioma of Object.values(BIOMES)) {
    it(`${bioma.id}: tiene introducción, música, árboles y flag de completado`, () => {
      expect(BIOME_INTROS[bioma.id]).toBeDefined();
      expect(MUSICA[bioma.id]).toBeDefined();
      expect(ASSETS_POR_BIOMA[bioma.id].arboles.length).toBeGreaterThan(0);
      expect(() => GameState.obtenerFlag(bioma.flagCompletado)).not.toThrow();
    });

    it(`${bioma.id}: las tablas de encuentro usan zonas que existen`, () => {
      const validas = [...bioma.zonas.map((z) => z.id), `${bioma.id}_orilla`];
      for (const zona of TABLAS_ENCUENTROS.get(bioma.id)?.keys() ?? []) expect(validas).toContain(zona);
    });

    it(`${bioma.id}: el jefe, si tiene, es un entrenador de ese bioma`, () => {
      if (!bioma.jefe) return;
      expect(DATOS_ENTRENADORES.find((t) => t.id === bioma.jefe)?.biomaId).toBe(bioma.id);
    });

    it(`${bioma.id}: todo el mapa tiene zona`, () => {
      const { ancho, alto } = getDimensiones(bioma.id);
      expect(getTileData(ancho - 1, alto - 1, bioma.id)).toBeDefined();
    });
  }
});

describe('zonaEn', () => {
  const zonas = [
    { id: 'isla', nombre: 'Isla', x1: 5, x2: 9, y1: 2, y2: 4 },
    { id: 'rio', nombre: 'Río', x1: 0, x2: 20 },
  ];

  it('gana la primera zona que contiene el tile', () => {
    expect(zonaEn(zonas, 5, 3)).toBe('isla');
    expect(zonaEn(zonas, 5, 5)).toBe('rio');
  });

  it('lanza si el tile quedó sin zona', () => {
    expect(() => zonaEn(zonas, 21, 0)).toThrow('no pertenece a ninguna zona');
  });
});
