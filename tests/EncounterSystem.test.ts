import { describe, it, expect } from 'vitest';
import { intentarEncuentro } from '@/systems/EncounterSystem';
import { TABLAS_ENCUENTROS } from '@/data/loaders/loadEncounters';
import { EncuentrosSchema } from '@/data/schemas/encounter.schema';
import { crearRNG } from '@/utils/rng';

// ---------------------------------------------------------------------------
// Anidación bioma → zoneId → tabla
// ---------------------------------------------------------------------------

describe('intentarEncuentro — bioma inexistente', () => {
  it('bioma sin tablas devuelve null sin error', () => {
    const rng = crearRNG(1);
    expect(intentarEncuentro('patagonia', 'patagonia_wild', 'pasto_alto', rng)).toBeNull();
    expect(intentarEncuentro('', 'pampa_wild_low', 'pasto_alto', rng)).toBeNull();
  });
});

describe('intentarEncuentro — zoneId sin tabla dentro del bioma', () => {
  it('zona sin tabla devuelve null sin error', () => {
    const rng = crearRNG(1);
    expect(intentarEncuentro('pampa', 'pampa_pueblo', 'pasto_alto', rng)).toBeNull();
    expect(intentarEncuentro('pampa', 'zona_inexistente', 'pasto_alto', rng)).toBeNull();
  });
});

describe('intentarEncuentro — tipoTile no coincide', () => {
  it('pasto_alto en pampa_cazadores (tabla exige monte) → null', () => {
    const rng = crearRNG(42);
    let alguno = false;
    for (let i = 0; i < 100; i++) {
      if (intentarEncuentro('pampa', 'pampa_cazadores', 'pasto_alto', rng) !== null) alguno = true;
    }
    expect(alguno).toBe(false);
  });

  it('pasto bajo en pampa_wild_low (tabla exige pasto_alto) → null', () => {
    const rng = crearRNG(7);
    let alguno = false;
    for (let i = 0; i < 100; i++) {
      if (intentarEncuentro('pampa', 'pampa_wild_low', 'pasto', rng) !== null) alguno = true;
    }
    expect(alguno).toBe(false);
  });
});

describe('intentarEncuentro — pampa_wild_low', () => {
  it('pasto_alto en pampa_wild_low produce encuentros con niveles 3-7', () => {
    const rng = crearRNG(1234);
    const encuentros: Array<{ especieId: string; nivel: number }> = [];
    for (let i = 0; i < 2000; i++) {
      const r = intentarEncuentro('pampa', 'pampa_wild_low', 'pasto_alto', rng);
      if (r) encuentros.push(r);
    }
    expect(encuentros.length).toBeGreaterThan(0);
    for (const e of encuentros) {
      expect(e.nivel).toBeGreaterThanOrEqual(3);
      expect(e.nivel).toBeLessThanOrEqual(7);
    }
  });

  it('criaturas de pampa_wild_low son del set esperado', () => {
    const permitidas = new Set(['liebre', 'vizcacha', 'nandu', 'peludo', 'yarara']);
    const rng = crearRNG(9999);
    for (let i = 0; i < 2000; i++) {
      const r = intentarEncuentro('pampa', 'pampa_wild_low', 'pasto_alto', rng);
      if (r) expect(permitidas.has(r.especieId)).toBe(true);
    }
  });
});

describe('intentarEncuentro — pampa_wild_high', () => {
  it('pasto_alto en pampa_wild_high produce encuentros con niveles 8-12', () => {
    const rng = crearRNG(5678);
    const encuentros: Array<{ especieId: string; nivel: number }> = [];
    for (let i = 0; i < 2000; i++) {
      const r = intentarEncuentro('pampa', 'pampa_wild_high', 'pasto_alto', rng);
      if (r) encuentros.push(r);
    }
    expect(encuentros.length).toBeGreaterThan(0);
    for (const e of encuentros) {
      expect(e.nivel).toBeGreaterThanOrEqual(8);
      expect(e.nivel).toBeLessThanOrEqual(12);
    }
  });
});

describe('intentarEncuentro — pampa_cazadores', () => {
  it('monte en pampa_cazadores produce solo jabalí', () => {
    const rng = crearRNG(1111);
    const encuentros: Array<{ especieId: string; nivel: number }> = [];
    for (let i = 0; i < 5000; i++) {
      const r = intentarEncuentro('pampa', 'pampa_cazadores', 'monte', rng);
      if (r) encuentros.push(r);
    }
    expect(encuentros.length).toBeGreaterThan(0);
    for (const e of encuentros) {
      expect(e.especieId).toBe('jabali');
      expect(e.nivel).toBeGreaterThanOrEqual(7);
      expect(e.nivel).toBeLessThanOrEqual(10);
    }
  });
});

describe('intentarEncuentro — pampa_orilla (Coipo)', () => {
  it('orilla en pampa_orilla produce solo coipo a Lv 3-7', () => {
    const rng = crearRNG(2222);
    const encuentros: Array<{ especieId: string; nivel: number }> = [];
    for (let i = 0; i < 2000; i++) {
      const r = intentarEncuentro('pampa', 'pampa_orilla', 'orilla', rng);
      if (r) encuentros.push(r);
    }
    expect(encuentros.length).toBeGreaterThan(0);
    for (const e of encuentros) {
      expect(e.especieId).toBe('coipo');
      expect(e.nivel).toBeGreaterThanOrEqual(3);
      expect(e.nivel).toBeLessThanOrEqual(7);
    }
  });

  it('pasto_alto en pampa_orilla → null (tipoTile no coincide)', () => {
    const rng = crearRNG(3333);
    let alguno = false;
    for (let i = 0; i < 500; i++) {
      if (intentarEncuentro('pampa', 'pampa_orilla', 'pasto_alto', rng) !== null) alguno = true;
    }
    expect(alguno).toBe(false);
  });

  it('pasto_alto en pampa_wild_low nunca produce coipo', () => {
    const rng = crearRNG(4444);
    for (let i = 0; i < 2000; i++) {
      const r = intentarEncuentro('pampa', 'pampa_wild_low', 'pasto_alto', rng);
      if (r) expect(r.especieId).not.toBe('coipo');
    }
  });
});

describe('intentarEncuentro — pampa_wild_high con Zorro', () => {
  it('pampa_wild_high puede producir zorro al rango Lv 8-12', () => {
    const rng = crearRNG(5555);
    const especieIds = new Set<string>();
    for (let i = 0; i < 5000; i++) {
      const r = intentarEncuentro('pampa', 'pampa_wild_high', 'pasto_alto', rng);
      if (r) {
        especieIds.add(r.especieId);
        expect(r.nivel).toBeGreaterThanOrEqual(8);
        expect(r.nivel).toBeLessThanOrEqual(12);
      }
    }
    expect(especieIds.has('zorro')).toBe(true);
  });

  it('zorro no domina la tabla de wild_high (peso bajo-medio)', () => {
    const rng = crearRNG(6666);
    const conteo: Record<string, number> = {};
    for (let i = 0; i < 10000; i++) {
      const r = intentarEncuentro('pampa', 'pampa_wild_high', 'pasto_alto', rng);
      if (r) conteo[r.especieId] = (conteo[r.especieId] ?? 0) + 1;
    }
    const totalEncuentros = Object.values(conteo).reduce((a, b) => a + b, 0);
    const zorroShare = (conteo['zorro'] ?? 0) / totalEncuentros;
    // peso 15/115 ≈ 13% — esperamos entre 7% y 22% con margen estadístico
    expect(zorroShare).toBeGreaterThan(0.07);
    expect(zorroShare).toBeLessThan(0.22);
  });
});

// ---------------------------------------------------------------------------
// Validación de tipoTile contra catálogo global
// ---------------------------------------------------------------------------

describe('schema Zod — tipoTile desconocido lanza error', () => {
  it('un tipoTile fuera del catálogo global hace throw en parse', () => {
    const jsonInvalido = {
      biomas: {
        pampa: {
          zona_test: {
            rate: 0.1,
            tipoTile: 'jungla_tropical',
            criaturas: [{ especieId: 'mara', peso: 100, nivelMin: 1, nivelMax: 5 }],
          },
        },
      },
    };
    expect(() => EncuentrosSchema.parse(jsonInvalido)).toThrow();
  });

  it('todos los tipoTile de pampa son válidos según el catálogo global', () => {
    const tablasbioma = TABLAS_ENCUENTROS.get('pampa');
    expect(tablasbioma).toBeDefined();
    for (const [, tabla] of tablasbioma!) {
      expect(() => EncuentrosSchema.parse({
        biomas: { pampa: { dummy: { rate: tabla.rate, tipoTile: tabla.tipoTile, criaturas: tabla.criaturas } } },
      })).not.toThrow();
    }
  });
});

// ---------------------------------------------------------------------------
// Paridad de tablas de Pampa tras la migración
// ---------------------------------------------------------------------------

describe('tablas de Pampa — paridad tras migración a estructura anidada', () => {
  const tablasbioma = TABLAS_ENCUENTROS.get('pampa')!;

  it('existen exactamente las 4 zonas de Pampa', () => {
    const zonas = [...tablasbioma.keys()].sort();
    expect(zonas).toEqual(['pampa_cazadores', 'pampa_orilla', 'pampa_wild_high', 'pampa_wild_low']);
  });

  it('pampa_wild_low: rate 0.10, tipoTile pasto_alto, 5 criaturas sin coipo ni zorro', () => {
    const t = tablasbioma.get('pampa_wild_low')!;
    expect(t.rate).toBe(0.10);
    expect(t.tipoTile).toBe('pasto_alto');
    expect(t.criaturas).toHaveLength(5);
    const ids = t.criaturas.map(c => c.especieId);
    expect(ids).toContain('liebre');
    expect(ids).toContain('vizcacha');
    expect(ids).toContain('nandu');
    expect(ids).toContain('peludo');
    expect(ids).toContain('yarara');
    expect(ids).not.toContain('coipo');
    expect(ids).not.toContain('zorro');
    for (const c of t.criaturas) {
      expect(c.nivelMin).toBe(3);
      expect(c.nivelMax).toBe(7);
    }
  });

  it('pampa_cazadores: rate 0.05, tipoTile monte, solo jabalí Lv 7-10', () => {
    const t = tablasbioma.get('pampa_cazadores')!;
    expect(t.rate).toBe(0.05);
    expect(t.tipoTile).toBe('monte');
    expect(t.criaturas).toHaveLength(1);
    expect(t.criaturas[0].especieId).toBe('jabali');
    expect(t.criaturas[0].nivelMin).toBe(7);
    expect(t.criaturas[0].nivelMax).toBe(10);
  });

  it('pampa_wild_high: rate 0.10, tipoTile pasto_alto, 6 criaturas con zorro Lv 8-12', () => {
    const t = tablasbioma.get('pampa_wild_high')!;
    expect(t.rate).toBe(0.10);
    expect(t.tipoTile).toBe('pasto_alto');
    expect(t.criaturas).toHaveLength(6);
    const ids = t.criaturas.map(c => c.especieId);
    expect(ids).toContain('zorro');
    for (const c of t.criaturas) {
      expect(c.nivelMin).toBe(8);
      expect(c.nivelMax).toBe(12);
    }
  });

  it('pampa_orilla: rate 0.10, tipoTile orilla, solo coipo Lv 3-7', () => {
    const t = tablasbioma.get('pampa_orilla')!;
    expect(t.rate).toBe(0.10);
    expect(t.tipoTile).toBe('orilla');
    expect(t.criaturas).toHaveLength(1);
    expect(t.criaturas[0].especieId).toBe('coipo');
    expect(t.criaturas[0].nivelMin).toBe(3);
    expect(t.criaturas[0].nivelMax).toBe(7);
  });

  it('pesos de pampa_wild_low suman 100', () => {
    const t = tablasbioma.get('pampa_wild_low')!;
    const suma = t.criaturas.reduce((s, c) => s + c.peso, 0);
    expect(suma).toBe(100);
  });

  it('pesos de pampa_wild_high suman 115', () => {
    const t = tablasbioma.get('pampa_wild_high')!;
    const suma = t.criaturas.reduce((s, c) => s + c.peso, 0);
    expect(suma).toBe(115);
  });
});
