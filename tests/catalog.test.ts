import { describe, it, expect } from 'vitest';
import {
  habitatPorEspecie,
  textoHabitat,
  biomaDeEspecie,
  especiesPorBioma,
  biomasDesbloqueados,
  calcularScrollOffset,
  formaSello,
  contarCapturasPorBioma,
  MAPA_ESPECIES_POR_BIOMA,
} from '@/data/loaders/catalogHelpers';
import { ESPECIES } from '@/data/loaders/loadCreatures';
import { EspeciesArraySchema } from '@/data/schemas/creature.schema';
import creaturesJson from '@/data/json/creatures.json';
import { BIOMES } from '@/data/loaders/loadBiomes';
import { CATALOG_LAYOUT } from '@/config/layout';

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

// ── calcularScrollOffset — lógica de scroll pura ────────────────────────────

describe('calcularScrollOffset', () => {
  it('test 1 — caso real Pampa: totalFilas < viewportRows, offset siempre 0', () => {
    // 12 filas (1 separador + 11 criaturas), viewport 14 — sin overflow en ninguna posición
    for (let cursor = 0; cursor < 12; cursor++) {
      expect(calcularScrollOffset(cursor, 0, 14, 12)).toBe(0);
    }
  });

  it('test 2 — cruce del borde inferior: offset ancla abajo', () => {
    // viewport 6, cursor en 7 (fuera de la ventana 0..5): offset = 7 - 6 + 1 = 2
    expect(calcularScrollOffset(7, 0, 6, 20)).toBe(2);
  });

  it('test 3 — vuelta arriba: cursor sube por encima de la ventana, offset ancla arriba', () => {
    // scrollOffset 5, viewport 6, cursor en 3 (por encima de la ventana 5..10)
    expect(calcularScrollOffset(3, 5, 6, 20)).toBe(3);
  });

  it('test 4 — salto de más de una fila cruzando el borde: offset cubre el salto completo', () => {
    // Simula cursor saltando sobre dos filas ??? de posición 4 a 7 (sale de ventana 0..5)
    expect(calcularScrollOffset(7, 0, 6, 20)).toBe(2);
    // Salto grande: de 0 a 10
    expect(calcularScrollOffset(10, 0, 6, 20)).toBe(5);
  });

  it('test 5 — límite inferior: offset nunca negativo', () => {
    expect(calcularScrollOffset(0, 0, 6, 20)).toBe(0);
  });

  it('test 6 — límite superior: offset nunca mayor que max(0, totalFilas - viewportRows)', () => {
    // totalFilas 20, viewportRows 6, maxOffset = 14
    // cursor en la última fila (19): 19 - 6 + 1 = 14 = maxOffset
    expect(calcularScrollOffset(19, 0, 6, 20)).toBe(14);
  });

  it('test 7 — posición intermedia estable: cursor dentro de la ventana, offset no cambia', () => {
    // scrollOffset 3, viewport 6 → ventana 3..8; cursor en 5 (dentro)
    expect(calcularScrollOffset(5, 3, 6, 20)).toBe(3);
  });

  it('test 8 — cursorIdx < 0: devuelve el offset actual sin cambio', () => {
    expect(calcularScrollOffset(-1, 4, 6, 20)).toBe(4);
    expect(calcularScrollOffset(-1, 0, 6, 12)).toBe(0);
  });
});

// ── formaSello — forma compartida índice/ficha ──────────────────────────────

describe('formaSello', () => {
  it('capturado → relleno', () => {
    expect(formaSello('capturado')).toBe('relleno');
  });

  it('visto → hueco', () => {
    expect(formaSello('visto')).toBe('hueco');
  });
});

// ── Guardrail de layout — el nombre no pisa la columna de tipo ──────────────

describe('largo de nombre en el índice del catálogo', () => {
  const { NOMBRE_X, TIPO_X, LIST_CHAR_W, NOMBRE_TIPO_GAP } = CATALOG_LAYOUT;

  // El tipo está alineado a la derecha en TIPO_X, así que su borde izquierdo
  // depende del largo del texto de tipo de cada especie.
  function maxCaracteresNombre(textoTipo: string): number {
    const tipoIzquierda = TIPO_X - textoTipo.length * LIST_CHAR_W;
    return Math.floor((tipoIzquierda - NOMBRE_TIPO_GAP - NOMBRE_X) / LIST_CHAR_W);
  }

  for (const especie of Object.values(ESPECIES)) {
    const textoTipo = especie.tipos.join('/');
    it(`${especie.nombre} (${textoTipo}) entra en la fila`, () => {
      expect(especie.nombre.length).toBeLessThanOrEqual(maxCaracteresNombre(textoTipo));
    });
  }
});

// ── contarCapturasPorBioma — contador de progreso por bioma ─────────────────

describe('contarCapturasPorBioma', () => {
  const especiesPampa = MAPA_ESPECIES_POR_BIOMA.get('pampa') ?? [];

  it('bioma vacío (sin capturas): capturados 0, total = cantidad de especies del bioma', () => {
    const result = contarCapturasPorBioma({}, 'pampa');
    expect(result).toEqual({ capturados: 0, total: especiesPampa.length });
  });

  it('bioma completo: todas las especies capturadas', () => {
    const catalogoCompleto = Object.fromEntries(
      especiesPampa.map((especieId) => [especieId, 'capturado' as const]),
    );
    const result = contarCapturasPorBioma(catalogoCompleto, 'pampa');
    expect(result).toEqual({ capturados: especiesPampa.length, total: especiesPampa.length });
  });

  it('bioma parcial: cuenta solo "capturado", no "visto"', () => {
    const catalogoParcial = {
      [especiesPampa[0]]: 'capturado' as const,
      [especiesPampa[1]]: 'visto' as const,
    };
    const result = contarCapturasPorBioma(catalogoParcial, 'pampa');
    expect(result).toEqual({ capturados: 1, total: especiesPampa.length });
  });

  it('bioma inexistente: devuelve { capturados: 0, total: 0 }', () => {
    const result = contarCapturasPorBioma({}, 'bioma_inexistente');
    expect(result).toEqual({ capturados: 0, total: 0 });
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
