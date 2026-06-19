import { describe, it, expect } from 'vitest';
import {
  habitatPorEspecie,
  textoHabitat,
  biomaDeEspecie,
  especiesPorBioma,
  biomasDesbloqueados,
} from '@/data/loaders/catalogHelpers';
import { ESPECIES } from '@/data/loaders/loadCreatures';
import { EspeciesArraySchema } from '@/data/schemas/creature.schema';
import creaturesJson from '@/data/json/creatures.json';
import { BIOMES } from '@/data/loaders/loadBiomes';

// ── habitatPorEspecie — índice inverso de encounters.json ────────────────────

describe('habitatPorEspecie', () => {
  it('liebre aparece en pampa', () => {
    const h = habitatPorEspecie('liebre');
    expect(h.some((d) => d.biomaId === 'pampa')).toBe(true);
  });

  it('coipo aparece en pampa con tipoTile orilla', () => {
    const h = habitatPorEspecie('coipo');
    expect(h.some((d) => d.biomaId === 'pampa' && d.tipoTile === 'orilla')).toBe(true);
  });

  it('jabali aparece en pampa con tipoTile monte', () => {
    const h = habitatPorEspecie('jabali');
    expect(h.some((d) => d.biomaId === 'pampa' && d.tipoTile === 'monte')).toBe(true);
  });

  it('venado (no-wild) devuelve array vacío', () => {
    expect(habitatPorEspecie('venado')).toHaveLength(0);
  });

  it('sabueso (no-wild) devuelve array vacío', () => {
    expect(habitatPorEspecie('sabueso')).toHaveLength(0);
  });

  it('hornero (starter, solo en trainers) devuelve array vacío', () => {
    expect(habitatPorEspecie('hornero')).toHaveLength(0);
  });

  it('especie inexistente devuelve array vacío sin error', () => {
    expect(() => habitatPorEspecie('pikachu')).not.toThrow();
    expect(habitatPorEspecie('pikachu')).toHaveLength(0);
  });

  it('liebre aparece en pasto_alto una sola vez aunque esté en wild_low y wild_high', () => {
    const h = habitatPorEspecie('liebre');
    const pastoPampa = h.filter((d) => d.biomaId === 'pampa' && d.tipoTile === 'pasto_alto');
    expect(pastoPampa).toHaveLength(1);
  });

  it('no incluye biomas inexistentes', () => {
    const h = habitatPorEspecie('liebre');
    expect(h.some((d) => d.biomaId === 'patagonia')).toBe(false);
  });
});

// ── textoHabitat — texto legible, nunca vacío ────────────────────────────────

describe('textoHabitat', () => {
  it('liebre devuelve su habitatManual (tiene precedencia sobre el fallback de encuentros)', () => {
    const t = textoHabitat('liebre');
    expect(t).toBe('Toda la pampa — aunque no debería');
  });

  it('especie wild sin habitatManual deriva el texto de encounters (fallback)', () => {
    // mara no tiene habitatManual ni está en tablas de encuentro → fallback genérico
    const t = textoHabitat('mara');
    expect(t).toContain('crían');
  });

  it('coipo devuelve su habitatManual', () => {
    const t = textoHabitat('coipo');
    expect(t).toBe('Al borde del agua, nunca lejos');
  });

  it('venado (no-wild) devuelve su habitatManual', () => {
    expect(textoHabitat('venado')).toContain('toda la pampa');
  });

  it('sabueso (no-wild) devuelve su habitatManual', () => {
    expect(textoHabitat('sabueso')).toContain('anda con el cazador');
  });

  it('hornero tiene habitatManual y muestra ese texto, no el fallback de "crían"', () => {
    const t = textoHabitat('hornero');
    expect(t).toBe('Pampa húmeda — campos y poblados');
    expect(t).not.toContain('crían');
  });

  it('nunca devuelve string vacío para ninguna especie conocida', () => {
    for (const especieId of Object.keys(ESPECIES)) {
      const t = textoHabitat(especieId);
      expect(t.length).toBeGreaterThan(0);
    }
  });

  it('especie inexistente no lanza error y devuelve fallback', () => {
    expect(() => textoHabitat('pikachu')).not.toThrow();
    expect(textoHabitat('pikachu').length).toBeGreaterThan(0);
  });
});

// ── biomaDeEspecie — primera aparición ──────────────────────────────────────

describe('biomaDeEspecie', () => {
  it('liebre → pampa (wild)', () => {
    expect(biomaDeEspecie('liebre')).toBe('pampa');
  });

  it('yarara → pampa (wild)', () => {
    expect(biomaDeEspecie('yarara')).toBe('pampa');
  });

  it('venado → pampa (equipo del capataz)', () => {
    expect(biomaDeEspecie('venado')).toBe('pampa');
  });

  it('sabueso → pampa (equipo de entrenador)', () => {
    expect(biomaDeEspecie('sabueso')).toBe('pampa');
  });

  it('hornero → pampa (equipo de entrenador)', () => {
    expect(biomaDeEspecie('hornero')).toBe('pampa');
  });

  it('especie inexistente → null', () => {
    expect(biomaDeEspecie('pikachu')).toBeNull();
  });

  it('todas las especies activas (con bioma asignado) devuelven su bioma', () => {
    // Especies dormientes (sin bioma aún, esperando expansión futura) se excluyen.
    const dormientes = new Set(['mara']);
    for (const especieId of Object.keys(ESPECIES)) {
      if (dormientes.has(especieId)) continue;
      expect(biomaDeEspecie(especieId)).not.toBeNull();
    }
  });
});

// ── especiesPorBioma — lectura dinámica agrupada ────────────────────────────

describe('especiesPorBioma', () => {
  it('agrupa todas las especies activas bajo pampa', () => {
    const dormientes = new Set(['mara']);
    const ids = Object.keys(ESPECIES).filter((id) => !dormientes.has(id));
    const mapa = especiesPorBioma(ids);
    expect(mapa.has('pampa')).toBe(true);
    expect(mapa.get('pampa')?.length).toBe(ids.length);
  });

  it('mantiene el orden de creatures.json dentro del bioma', () => {
    const ids = Object.keys(ESPECIES);
    const mapa = especiesPorBioma(ids);
    const enPampa = mapa.get('pampa')!;
    expect(enPampa[0]).toBe(ids[0]);
    expect(enPampa[enPampa.length - 1]).toBe(ids[ids.length - 1]);
  });

  it('no genera grupos vacíos', () => {
    const mapa = especiesPorBioma(['hornero', 'liebre']);
    for (const [, especies] of mapa) {
      expect(especies.length).toBeGreaterThan(0);
    }
  });

  it('lista vacía devuelve Map vacío', () => {
    expect(especiesPorBioma([])).toEqual(new Map());
  });
});

// ── biomasDesbloqueados — filtrado por estado de juego ──────────────────────

describe('biomasDesbloqueados', () => {
  it('muestra pampa cuando es el bioma actual', () => {
    const result = biomasDesbloqueados('pampa', () => false, BIOMES);
    expect(result).toContain('pampa');
  });

  it('muestra pampa cuando su flag de completado está activo', () => {
    const result = biomasDesbloqueados('otro', (id) => id === 'biome.pampa_completed', BIOMES);
    expect(result).toContain('pampa');
  });

  it('no muestra pampa si no es el actual ni está completado', () => {
    const result = biomasDesbloqueados('otro', () => false, BIOMES);
    expect(result).not.toContain('pampa');
  });

  it('devuelve array vacío si ningún bioma está desbloqueado', () => {
    const result = biomasDesbloqueados('bioma_inexistente', () => false, BIOMES);
    expect(result).toHaveLength(0);
  });
});

// ── creature.schema — campos opcionales del catálogo ────────────────────────

describe('creature.schema — campos opcionales', () => {
  it('acepta el creatures.json actual sin descripcionCatalogo ni notaVistoSinCapturar', () => {
    expect(() => EspeciesArraySchema.parse(creaturesJson)).not.toThrow();
  });

  it('acepta descripcionCatalogo y notaVistoSinCapturar como strings opcionales', () => {
    const conCampos = { ...creaturesJson[0], descripcionCatalogo: 'Ave del barro.', notaVistoSinCapturar: 'Lo vi una vez.' };
    expect(() => EspeciesArraySchema.parse([conCampos])).not.toThrow();
  });

  it('rechaza descripcionCatalogo no-string', () => {
    const invalido = { ...creaturesJson[0], descripcionCatalogo: 42 };
    expect(() => EspeciesArraySchema.parse([invalido])).toThrow();
  });

  it('rechaza notaVistoSinCapturar no-string', () => {
    const invalido = { ...creaturesJson[0], notaVistoSinCapturar: true };
    expect(() => EspeciesArraySchema.parse([invalido])).toThrow();
  });

  it('ESPECIES cargado tiene descripcionCatalogo como undefined cuando el campo está ausente en JSON', () => {
    // mara no tiene descripcionCatalogo ni notaVistoSinCapturar en creatures.json
    expect(ESPECIES['mara'].descripcionCatalogo).toBeUndefined();
    expect(ESPECIES['mara'].notaVistoSinCapturar).toBeUndefined();
  });

  it('acepta habitatManual como string opcional', () => {
    const conCampo = { ...creaturesJson[0], habitatManual: 'Pampa húmeda — campos y poblados' };
    expect(() => EspeciesArraySchema.parse([conCampo])).not.toThrow();
  });

  it('rechaza habitatManual no-string', () => {
    const invalido = { ...creaturesJson[0], habitatManual: 42 };
    expect(() => EspeciesArraySchema.parse([invalido])).toThrow();
  });

  it('ESPECIES cargado expone habitatManual cuando está presente, y undefined cuando está ausente', () => {
    expect(ESPECIES['hornero'].habitatManual).toBe('Pampa húmeda — campos y poblados');
    // mara no tiene habitatManual en creatures.json
    expect(ESPECIES['mara'].habitatManual).toBeUndefined();
  });
});
