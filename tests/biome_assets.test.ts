import { describe, it, expect } from 'vitest';
import { ASSETS_POR_BIOMA, derivarEspeciesDelBioma, validarCoberturaWorldObjects } from '@/data/loaders/loadBiomeAssets';
import { ESPECIES } from '@/data/loaders/loadCreatures';
import { OBJETOS_MUNDO } from '@/data/loaders/loadWorldObjects';

// ---------------------------------------------------------------------------
// Derivación de criaturas por bioma
// ---------------------------------------------------------------------------

describe('derivarEspeciesDelBioma — pampa', () => {
  const especies = derivarEspeciesDelBioma('pampa');

  it('deriva exactamente 11 especies', () => {
    expect(especies.size).toBe(11);
  });

  it('incluye las 8 especies de encuentros wild', () => {
    const wildEsperadas = ['liebre', 'vizcacha', 'nandu', 'peludo', 'yarara', 'jabali', 'zorro', 'coipo'];
    for (const id of wildEsperadas) {
      expect(especies.has(id), `falta especie wild "${id}"`).toBe(true);
    }
  });

  it('incluye hornero (equipo de entrenadores, no es wild)', () => {
    expect(especies.has('hornero')).toBe(true);
  });

  it('incluye sabueso (equipo de entrenadores, no está en encuentros)', () => {
    expect(especies.has('sabueso')).toBe(true);
  });

  it('incluye venado (recompensaCriatura del Capataz)', () => {
    expect(especies.has('venado')).toBe(true);
  });

  it('toda especie derivada tiene entrada en ESPECIES (spriteKey derivable)', () => {
    for (const id of especies) {
      expect(ESPECIES[id], `"${id}" derivado pero no existe en ESPECIES`).toBeDefined();
    }
  });

  it('bioma inexistente devuelve set vacío', () => {
    expect(derivarEspeciesDelBioma('patagonia').size).toBe(0);
  });

  it('string vacío devuelve set vacío', () => {
    expect(derivarEspeciesDelBioma('').size).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Manifiesto de assets — estructura de Pampa
// ---------------------------------------------------------------------------

describe('ASSETS_POR_BIOMA — manifiesto de Pampa', () => {
  const pampa = ASSETS_POR_BIOMA['pampa'];

  it('el manifiesto de Pampa existe', () => {
    expect(pampa).toBeDefined();
  });

  it('tiene exactamente 9 tiles', () => {
    expect(pampa.tiles).toHaveLength(9);
  });

  it('tiene exactamente 3 árboles', () => {
    expect(pampa.arboles).toHaveLength(3);
  });

  it('tiene exactamente 10 world objects', () => {
    expect(pampa.worldObjects).toHaveLength(10);
  });

  it('tiene exactamente 3 customs (NPCs únicos de Pampa)', () => {
    expect(pampa.customs).toHaveLength(3);
  });

  it('todas las secciones tienen key y path no vacíos', () => {
    const todas = [...pampa.tiles, ...pampa.arboles, ...pampa.worldObjects, ...pampa.customs];
    for (const a of todas) {
      expect(a.key.length, `key vacía en entrada`).toBeGreaterThan(0);
      expect(a.path.length, `path vacío en "${a.key}"`).toBeGreaterThan(0);
    }
  });

  it('no hay claves duplicadas dentro del manifiesto de Pampa', () => {
    const todas = [
      ...pampa.tiles.map(a => a.key),
      ...pampa.arboles.map(a => a.key),
      ...pampa.worldObjects.map(a => a.key),
      ...pampa.customs.map(a => a.key),
    ];
    expect(todas.length).toBe(new Set(todas).size);
  });

  it('los tiles incluyen pasto_bajo, pasto_alto, agua, orilla y orilla_2', () => {
    const tileKeys = new Set(pampa.tiles.map(t => t.key));
    expect(tileKeys.has('tile_pasto_bajo')).toBe(true);
    expect(tileKeys.has('tile_pasto_alto')).toBe(true);
    expect(tileKeys.has('tile_agua')).toBe(true);
    expect(tileKeys.has('tile_orilla')).toBe(true);
    expect(tileKeys.has('tile_orilla_2')).toBe(true);
  });

  it('los árboles incluyen ombu, ceibo y algarrobo', () => {
    const arbolKeys = new Set(pampa.arboles.map(a => a.key));
    expect(arbolKeys.has('arbol_ombu')).toBe(true);
    expect(arbolKeys.has('arbol_ceibo')).toBe(true);
    expect(arbolKeys.has('arbol_algarrobo')).toBe(true);
  });

  it('los customs incluyen npc_capataz, npc_peon_2 y npc_peon_3', () => {
    const customKeys = new Set(pampa.customs.map(a => a.key));
    expect(customKeys.has('npc_capataz')).toBe(true);
    expect(customKeys.has('npc_peon_2')).toBe(true);
    expect(customKeys.has('npc_peon_3')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Validación cruzada world_objects — cobertura del manifiesto
// ---------------------------------------------------------------------------

describe('validarCoberturaWorldObjects', () => {
  it('pasa cuando todos los spriteIds de world_objects.json están en el manifiesto', () => {
    expect(() => validarCoberturaWorldObjects(ASSETS_POR_BIOMA, OBJETOS_MUNDO)).not.toThrow();
  });

  it('lanza si un spriteId de world_objects.json no tiene entrada en ningún manifiesto', () => {
    const objetosConExtra = [...OBJETOS_MUNDO, { spriteId: 'sprite_desconocido' }];
    expect(() => validarCoberturaWorldObjects(ASSETS_POR_BIOMA, objetosConExtra)).toThrow(
      /sprite_desconocido/,
    );
  });

  it('pasa con manifiesto y objetos mínimos coincidentes', () => {
    const assets = {
      pampa: {
        tiles: [],
        arboles: [],
        worldObjects: [{ key: 'rancho_a', path: 'a.png' }],
        customs: [],
      },
    };
    expect(() => validarCoberturaWorldObjects(assets, [{ spriteId: 'rancho_a' }])).not.toThrow();
  });

  it('lanza con mensaje que incluye el spriteId faltante', () => {
    const assets = {
      pampa: {
        tiles: [],
        arboles: [],
        worldObjects: [],
        customs: [],
      },
    };
    expect(() =>
      validarCoberturaWorldObjects(assets, [{ spriteId: 'edificio_misterioso' }]),
    ).toThrow(/edificio_misterioso/);
  });

  it('todo spriteId de OBJETOS_MUNDO está cubierto por el manifiesto de Pampa', () => {
    const keysManifiesto = new Set(ASSETS_POR_BIOMA['pampa']!.worldObjects.map(a => a.key));
    for (const obj of OBJETOS_MUNDO) {
      expect(keysManifiesto.has(obj.spriteId), `"${obj.spriteId}" sin cobertura en manifiesto`).toBe(true);
    }
  });
});
