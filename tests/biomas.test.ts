import { describe, it, expect, beforeEach } from 'vitest';
import { BIOMES, getBiome } from '@/data/loaders/loadBiomes';
import { BiomesCatalogSchema, BiomeSchema } from '@/data/schemas/biome.schema';
import biomesJson from '@/data/json/biomes.json';
import { inicializarProgreso, setearFlag, obtenerFlag } from '@/systems/Progress';

// ── loadBiomes — carga y estructura ──────────────────────────────────────────

describe('biomes.json — carga y estructura', () => {
  it('BIOMES contiene la entrada de pampa', () => {
    expect(BIOMES['pampa']).toBeDefined();
  });

  it('getBiome("pampa") devuelve los campos correctos', () => {
    const pampa = getBiome('pampa');
    expect(pampa.id).toBe('pampa');
    expect(pampa.nombre).toBe('Pampa húmeda');
    expect(pampa.jefe).toBe('capataz');
    expect(pampa.flagCompletado).toBe('biome.pampa_completed');
    expect(pampa.siguienteBioma).toBe('delta');
    expect(pampa.respawn).toEqual({ x: 2, y: 15 });
    expect(pampa.mapa).toBe('map_pampa.json');
  });

  it('getBiome lanza error para un bioma no declarado', () => {
    expect(() => getBiome('patagonia')).toThrow(
      '[loadBiomes] Bioma desconocido: "patagonia". Declaralo en biomes.json.'
    );
  });
});

// ── BiomesCatalogSchema — validación ─────────────────────────────────────────

describe('BiomesCatalogSchema — validación', () => {
  it('acepta la estructura correcta de biomes.json', () => {
    expect(() => BiomesCatalogSchema.parse(biomesJson)).not.toThrow();
  });

  it('falla si la clave no coincide con el id del bioma', () => {
    const json = {
      delta: {
        id: 'pampa',
        nombre: 'Pampa húmeda',
        jefe: 'capataz',
        flagCompletado: 'biome.pampa_completed',
        siguienteBioma: null,
        respawn: { x: 2, y: 15 },
        mapa: 'map_pampa.json',
        zonas: [{ id: 'z', nombre: 'Z', x1: 0, x2: 59 }],
      },
    };
    expect(() => BiomesCatalogSchema.parse(json)).toThrow();
  });

  it('falla si falta el campo id', () => {
    const json = {
      pampa: {
        nombre: 'Pampa húmeda',
        jefe: 'capataz',
        flagCompletado: 'biome.pampa_completed',
        siguienteBioma: null,
        respawn: { x: 2, y: 15 },
        mapa: 'map_pampa.json',
        zonas: [{ id: 'z', nombre: 'Z', x1: 0, x2: 59 }],
      },
    };
    expect(() => BiomesCatalogSchema.parse(json)).toThrow();
  });

  it('falla si respawn no tiene coordenadas enteras', () => {
    const json = {
      pampa: {
        id: 'pampa',
        nombre: 'Pampa húmeda',
        jefe: 'capataz',
        flagCompletado: 'biome.pampa_completed',
        siguienteBioma: null,
        respawn: { x: 2.5, y: 15 },
        mapa: 'map_pampa.json',
        zonas: [{ id: 'z', nombre: 'Z', x1: 0, x2: 59 }],
      },
    };
    expect(() => BiomesCatalogSchema.parse(json)).toThrow();
  });

  it('acepta siguienteBioma como string', () => {
    const json = {
      pampa: {
        id: 'pampa',
        nombre: 'Pampa húmeda',
        jefe: 'capataz',
        flagCompletado: 'biome.pampa_completed',
        siguienteBioma: 'patagonia',
        respawn: { x: 2, y: 15 },
        mapa: 'map_pampa.json',
        zonas: [{ id: 'z', nombre: 'Z', x1: 0, x2: 59 }],
      },
    };
    expect(() => BiomesCatalogSchema.parse(json)).not.toThrow();
  });
});

describe('BiomesCatalogSchema — pasos', () => {
  it('falla si un paso lleva a un bioma no declarado', () => {
    const roto = structuredClone(biomesJson) as unknown as Record<string, { pasos: { destino: { biomaId: string } }[] }>;
    roto.pampa.pasos[0].destino.biomaId = 'luna';
    expect(() => BiomesCatalogSchema.parse(roto)).toThrow('bioma no declarado');
  });
});

describe('BiomeSchema — campo por campo', () => {
  const base = {
    id: 'pampa',
    nombre: 'Pampa húmeda',
    jefe: 'capataz',
    flagCompletado: 'biome.pampa_completed',
    siguienteBioma: null,
    respawn: { x: 2, y: 15 },
    mapa: 'map_pampa.json',
    zonas: [{ id: 'z', nombre: 'Z', x1: 0, x2: 59 }],
  };

  it('falla si nombre está vacío', () => {
    expect(() => BiomeSchema.parse({ ...base, nombre: '' })).toThrow();
  });

  it('falla si jefe está vacío', () => {
    expect(() => BiomeSchema.parse({ ...base, jefe: '' })).toThrow();
  });

  it('falla si mapa está vacío', () => {
    expect(() => BiomeSchema.parse({ ...base, mapa: '' })).toThrow();
  });
});

// ── Lógica genérica de completado de bioma ───────────────────────────────────

describe('Progress — lógica genérica de completado de bioma', () => {
  beforeEach(() => {
    inicializarProgreso();
  });

  it('vencer al capataz activa biome.pampa_completed', () => {
    expect(obtenerFlag('biome.pampa_completed')).toBe(false);
    setearFlag('trainer.capataz_defeated', true);
    expect(obtenerFlag('biome.pampa_completed')).toBe(true);
  });

  it('vencer a un entrenador no-jefe NO activa biome.pampa_completed', () => {
    setearFlag('trainer.peon_defeated', true);
    expect(obtenerFlag('biome.pampa_completed')).toBe(false);
  });

  it('setear trainer.capataz_defeated en false no activa el completado', () => {
    setearFlag('trainer.capataz_defeated', false);
    expect(obtenerFlag('biome.pampa_completed')).toBe(false);
  });

  it('una vez completado, volver a setear capataz_defeated mantiene el completado', () => {
    setearFlag('trainer.capataz_defeated', true);
    setearFlag('trainer.capataz_defeated', true);
    expect(obtenerFlag('biome.pampa_completed')).toBe(true);
  });
});
