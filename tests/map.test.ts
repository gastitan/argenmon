import { describe, it, expect } from 'vitest';
import { getTileData } from '@/data/maps';

const BIOMA = 'pampa';
const FILAS = 30;
const COLS = 60;

describe('mapa pampa — dimensiones', () => {
  it('tiene 30 filas', () => {
    for (let y = 0; y < FILAS; y++) {
      expect(getTileData(0, y, BIOMA)).toBeDefined();
    }
    expect(getTileData(0, FILAS, BIOMA)).toBeUndefined();
  });

  it('cada fila tiene 60 columnas', () => {
    for (let y = 0; y < FILAS; y++) {
      expect(getTileData(COLS - 1, y, BIOMA)).toBeDefined();
      expect(getTileData(COLS, y, BIOMA)).toBeUndefined();
    }
  });
});

describe('mapa pampa — zoneId por X', () => {
  const ZONAS: Array<[number, number, string]> = [
    [0, 5, 'pampa_entrada'],
    [6, 15, 'pampa_wild_low'],
    [16, 25, 'pampa_tres_sombras'],
    [26, 35, 'pampa_cazadores'],
    [36, 47, 'pampa_wild_high'],
    [48, 59, 'pampa_estancia'],
  ];

  for (const [xMin, xMax, zoneId] of ZONAS) {
    it(`x ${xMin}-${xMax} → zoneId "${zoneId}"`, () => {
      for (let x = xMin; x <= xMax; x++) {
        const tile = getTileData(x, 15, BIOMA);
        expect(tile?.zoneId).toBe(zoneId);
      }
    });
  }
});

describe('mapa pampa — bordes', () => {
  it('fila 0 es toda árboles', () => {
    for (let x = 0; x < COLS; x++) {
      expect(getTileData(x, 0, BIOMA)?.terreno).toBe('arbol');
    }
  });

  it('fila 29 es toda árboles', () => {
    for (let x = 0; x < COLS; x++) {
      expect(getTileData(x, 29, BIOMA)?.terreno).toBe('arbol');
    }
  });

  it('columna 0 es toda árboles', () => {
    for (let y = 0; y < FILAS; y++) {
      expect(getTileData(0, y, BIOMA)?.terreno).toBe('arbol');
    }
  });

  it('columna 59 es toda árboles salvo la abertura del paso al Delta', () => {
    const abertura = [22, 23, 24];
    for (let y = 0; y < FILAS; y++) {
      if (abertura.includes(y)) continue;
      expect(getTileData(59, y, BIOMA)?.terreno).toBe('arbol');
    }
  });
});

describe('mapa pampa — spawn', () => {
  it('spawn (2, 15) está en pampa_entrada y es caminable', () => {
    const tile = getTileData(2, 15, BIOMA);
    expect(tile).toBeDefined();
    expect(tile!.zoneId).toBe('pampa_entrada');
    expect(tile!.terreno).not.toBe('arbol');
    expect(tile!.terreno).not.toBe('agua');
  });
});

describe('mapa pampa — manchones pasto alto (wild low)', () => {
  it('manchón A (x 8-10, y 8-12) es pasto_alto en pampa_wild_low', () => {
    for (let y = 8; y <= 12; y++) {
      for (let x = 8; x <= 10; x++) {
        const tile = getTileData(x, y, BIOMA)!;
        expect(tile.terreno).toBe('pasto_alto');
        expect(tile.zoneId).toBe('pampa_wild_low');
      }
    }
  });
});

describe('mapa pampa — manchones monte (cazadores)', () => {
  it('columna x=28 (y 8-11) es monte en pampa_cazadores', () => {
    // x=29 tiene un árbol en y=9 que oculta el tile monte; se usa x=28 que no tiene árboles
    for (let y = 8; y <= 11; y++) {
      const tile = getTileData(28, y, BIOMA)!;
      expect(tile.terreno).toBe('monte');
      expect(tile.zoneId).toBe('pampa_cazadores');
    }
  });
});

describe('mapa pampa — aguada wild high', () => {
  it('agua en (x 43-45, y 8-10)', () => {
    for (let y = 8; y <= 10; y++) {
      for (let x = 43; x <= 45; x++) {
        expect(getTileData(x, y, BIOMA)!.terreno).toBe('agua');
      }
    }
  });
});

describe('getTileData — fuera de rango', () => {
  it('fuera del mapa devuelve undefined', () => {
    expect(getTileData(-1, 0, BIOMA)).toBeUndefined();
    expect(getTileData(0, -1, BIOMA)).toBeUndefined();
    expect(getTileData(60, 0, BIOMA)).toBeUndefined();
    expect(getTileData(0, 30, BIOMA)).toBeUndefined();
  });
});
