import type { EspecieBase } from '@/data/creatures';
import { calcularStat, calcularHP } from '@/data/creatures';
import type { Movimiento } from '@/data/moves';
import { MOVIMIENTOS } from '@/data/moves';
import type { Tipo } from '@/data/types';
import type { StatCombate } from '@/data/schemas/move.schema';
import { movimientosAlNivel } from '@/systems/Movepool';

export type EstadoAlterado = 'envenenado' | 'embarrado' | 'espantado';

export const ETAPA_MAX = 2;
const MULT_VEL_EMBARRADO = 0.5;

const sinEtapas = (): Record<StatCombate, number> => ({ atk: 0, def: 0, atkEsp: 0, defEsp: 0, vel: 0 });

export interface EstadoMovimiento {
  movimiento: Movimiento;
  ppActual: number;
}

export class Criatura {
  readonly especie: EspecieBase;
  readonly nivel: number;
  readonly tipos: readonly Tipo[];

  readonly hpMax: number;
  hpActual: number;

  readonly atk: number;
  readonly def: number;
  readonly atkEsp: number;
  readonly defEsp: number;
  readonly vel: number;

  readonly movimientos: EstadoMovimiento[];

  movimientosAprendidos: string[];

  estadoAlterado: EstadoAlterado | null = null;
  turnosEmbarrado = 0;
  /** El susto funciona una sola vez por criatura y por combate. */
  yaEspantado = false;

  etapas = sinEtapas();
  etapaEvasion = 0;
  /** Fracción de daño que pasa este turno, o null si no está en guardia. */
  guardia: number | null = null;
  guardiaTurnoAnterior = false;
  turnosActivo = 0;

  constructor(especie: EspecieBase, nivel: number, movimientoIds?: string[]) {
    this.especie = especie;
    this.nivel = nivel;
    this.tipos = especie.tipos;

    this.hpMax = calcularHP(especie.hpBase, nivel);
    this.hpActual = this.hpMax;

    this.atk = calcularStat(especie.atkBase, nivel);
    this.def = calcularStat(especie.defBase, nivel);
    this.atkEsp = calcularStat(especie.atkEspBase, nivel);
    this.defEsp = calcularStat(especie.defEspBase, nivel);
    this.vel = calcularStat(especie.velBase, nivel);

    const ids = movimientoIds ?? movimientosAlNivel(especie.id, nivel);
    this.movimientos = ids.map((id) => ({
      movimiento: MOVIMIENTOS[id],
      ppActual: MOVIMIENTOS[id].pp,
    }));
    this.movimientosAprendidos = [...ids];
  }

  get estaVivo(): boolean {
    return this.hpActual > 0;
  }

  get sinPP(): boolean {
    return this.movimientos.every((m) => m.ppActual <= 0);
  }

  /** Con un estado encima o con alguna stat bajada. */
  get debilitado(): boolean {
    return this.estadoAlterado !== null || Object.values(this.etapas).some((e) => e < 0);
  }

  statEfectivo(stat: StatCombate): number {
    const etapa = this.etapas[stat];
    const mult = (2 + Math.max(0, etapa)) / (2 + Math.max(0, -etapa));
    const barro = stat === 'vel' && this.estadoAlterado === 'embarrado' ? MULT_VEL_EMBARRADO : 1;
    return Math.max(1, Math.floor(this[stat] * mult * barro));
  }

  /** Devuelve false si la stat ya estaba en el tope. */
  modificarEtapa(stat: StatCombate, etapas: number): boolean {
    const antes = this.etapas[stat];
    this.etapas[stat] = Math.max(-ETAPA_MAX, Math.min(ETAPA_MAX, antes + etapas));
    return this.etapas[stat] !== antes;
  }

  /** Al salir del campo se pierde todo lo del combate, salvo el veneno. */
  salirDelCampo(): void {
    if (this.estadoAlterado !== 'envenenado') this.estadoAlterado = null;
    this.turnosEmbarrado = 0;
    this.etapas = sinEtapas();
    this.etapaEvasion = 0;
    this.guardia = null;
    this.guardiaTurnoAnterior = false;
    this.turnosActivo = 0;
  }

  recibirDanio(cantidad: number): void {
    this.hpActual = Math.max(0, this.hpActual - cantidad);
  }

  curar(cantidad: number): void {
    this.hpActual = Math.min(this.hpMax, this.hpActual + cantidad);
  }
}
