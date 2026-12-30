import { Criatura, ETAPA_MAX } from '@/entities/Criatura';
import type { EstadoAlterado } from '@/entities/Criatura';
import type { EfectoMovimiento, Movimiento } from '@/data/moves';
import type { StatCombate } from '@/data/schemas/move.schema';
import { MOVIMIENTOS } from '@/data/moves';
import type { Trampa } from '@/data/items';
import { damageFormula } from '@/utils/formulas';
import { efectividadCombinada } from '@/data/types';
import { intentarCaptura } from './CaptureSystem';
import type { RNG } from '@/utils/rng';
import { crearRNG } from '@/utils/rng';

// ── Tipos ────────────────────────────────────────────────────────────────────

export type FaseBatalla =
  | 'inicio'
  | 'esperando_input'
  | 'seleccionando_mov'
  | 'resolviendo_turno'
  | 'fin';

export type ResultadoBatalla = 'victoria' | 'derrota' | 'huida' | 'captura';

export type AccionJugador =
  | { tipo: 'atacar'; movimientoIdx: number }
  | { tipo: 'trampa'; trampa: Trampa }
  | { tipo: 'cambiar'; idx: number }
  | { tipo: 'huir' };

export interface EventoBatalla {
  tipo:
    | 'mensaje'
    | 'danio_jugador'
    | 'danio_rival'
    | 'desmayo_jugador'
    | 'desmayo_rival'
    | 'cambio_jugador'
    | 'cambio_rival'
    | 'cambio_estado'
    | 'danio_veneno_jugador'
    | 'danio_veneno_rival'
    | 'evasion_sube'
    | 'cura_jugador'
    | 'cura_rival'
    | 'captura_sacudida'
    | 'captura_exito'
    | 'captura_fallo'
    | 'batalla_fin'
    | 'sube_nivel'
    | 'aprende_movimiento'
    | 'intenta_aprender_movimiento'
    | 'cancela_aprendizaje'
    | 'cambio_stat';
  mensaje?: string;
  cantidad?: number;
  nuevoHp?: number;
  resultado?: ResultadoBatalla;
  critico?: boolean;
  efectividad?: number;
  movimientoId?: string;
  slot?: number;
  automatico?: boolean;
  nivelNuevo?: number;
  /** En cambio_estado: de quién es el estado. */
  esJugador?: boolean;
  /** En cambio_estado y cambio_*: el estado que hay que mostrar en ese momento. */
  estado?: EstadoAlterado | null;
  /** En cambio_*: la criatura que entra. */
  criatura?: Criatura;
}

export interface EstadoBatalla {
  fase: FaseBatalla;
  jugador: Criatura;
  rival: Criatura;
  equipoJugador: Criatura[];
  equipoRival: Criatura[];
  turno: number;
  resultado?: ResultadoBatalla;
}

export interface OpcionesBattle {
  seed?: number;
  esWild?: boolean;
  entrenadorNombre?: string;
  iniciarDesde?: number;
  /** Reemplaza la elección del rival (tests y simulador de balance). */
  elegirRival?: (rival: Criatura, jugador: Criatura) => Movimiento;
}

// Ataque de emergencia cuando una criatura agotó los PP de todos sus movimientos.
const MOV_SIN_PP = 'esfuerzo_final';

const MULT_EVASION = [1.0, 0.75, 0.60] as const;

const NOMBRE_STAT: Record<StatCombate, string> = {
  atk: 'Ataque',
  def: 'Defensa',
  atkEsp: 'Ataque Especial',
  defEsp: 'Defensa Especial',
  vel: 'Velocidad',
};

/** Poder del movimiento contando su condición, si la cumple. */
export function poderEfectivo(movimiento: Movimiento, atacante: Criatura, defensor: Criatura): number {
  const extra = movimiento.potenciaCondicional;
  if (!extra) return movimiento.poder;
  const cumple =
    extra.condicion === 'vida_baja' ? atacante.hpActual < atacante.hpMax / 2 :
    extra.condicion === 'primer_turno' ? atacante.turnosActivo === 0 :
    defensor.debilitado;
  return cumple ? movimiento.poder * extra.multiplicador : movimiento.poder;
}

// ── BattleSystem ─────────────────────────────────────────────────────────────

export class BattleSystem {
  private _estado: EstadoBatalla;
  private rng: RNG;
  private cola: EventoBatalla[] = [];
  private esWild: boolean;
  private entrenadorNombre: string;
  private elegirRival?: OpcionesBattle['elegirRival'];
  private activoJugadorIdx = 0;
  private activoRivalIdx = 0;

  constructor(equipoJugador: Criatura[], equipoRival: Criatura[], opciones: OpcionesBattle = {}) {
    const seed = opciones.seed ?? Math.floor(Math.random() * 0xffffffff);
    this.rng = crearRNG(seed);
    this.esWild = opciones.esWild ?? true;
    this.entrenadorNombre = opciones.entrenadorNombre ?? 'El rival';
    this.elegirRival = opciones.elegirRival;

    const iniciarDesde = opciones.iniciarDesde ?? 0;
    this.activoJugadorIdx = iniciarDesde;
    this._estado = {
      fase: 'inicio',
      jugador: equipoJugador[iniciarDesde] ?? equipoJugador[0],
      rival: equipoRival[0],
      equipoJugador,
      equipoRival,
      turno: 0,
    };
  }

  get estado(): Readonly<EstadoBatalla> {
    return this._estado;
  }

  iniciar(): EventoBatalla[] {
    this.cola = [];
    if (this.esWild) {
      this.emitir({ tipo: 'mensaje', mensaje: `¡Apareció ${this._estado.rival.especie.nombre} salvaje!` });
    } else {
      this.emitir({ tipo: 'mensaje', mensaje: `¡${this.entrenadorNombre} quiere combatir!` });
    }
    this.emitir({ tipo: 'mensaje', mensaje: `¡${this._estado.jugador.especie.nombre}, adelante!` });
    this._estado.fase = 'esperando_input';
    return this.vaciarCola();
  }

  ejecutarTurno(accionJugador: AccionJugador): EventoBatalla[] {
    if (this._estado.fase !== 'esperando_input' && this._estado.fase !== 'seleccionando_mov') {
      return [];
    }
    this.cola = [];
    this._estado.fase = 'resolviendo_turno';

    if (accionJugador.tipo === 'huir') {
      if (!this.esWild) {
        this.emitir({ tipo: 'mensaje', mensaje: '¡No podés huir de un combate de entrenador!' });
        this._estado.fase = 'esperando_input';
        return this.vaciarCola();
      }
      this.emitir({ tipo: 'mensaje', mensaje: '¡Huiste de la batalla!' });
      this._estado.resultado = 'huida';
      this._estado.fase = 'fin';
      this.emitir({ tipo: 'batalla_fin', resultado: 'huida' });
      return this.vaciarCola();
    }

    if (accionJugador.tipo === 'cambiar') {
      return this.resolverCambio(accionJugador.idx);
    }

    if (accionJugador.tipo === 'trampa') {
      return this.resolverTrampa(accionJugador.trampa);
    }

    return this.resolverAtaque(accionJugador.movimientoIdx);
  }

  // ── Cambio manual ───────────────────────────────────────────────────────────

  private resolverCambio(idx: number): EventoBatalla[] {
    const nueva = this._estado.equipoJugador[idx];
    if (!nueva || !nueva.estaVivo || idx === this.activoJugadorIdx) {
      this.emitir({ tipo: 'mensaje', mensaje: 'No se puede cambiar a esa criatura.' });
      this._estado.fase = 'esperando_input';
      return this.vaciarCola();
    }
    this.entrarJugador(idx);

    // El rival ataca después del cambio
    const movRival = this.elegirMovimientoRival();
    this.aplicarAtaque(this._estado.rival, movRival, this._estado.jugador, true);
    this.cerrarTurno(nueva);
    return this.vaciarCola();
  }

  private entrarJugador(idx: number): void {
    this._estado.jugador.salirDelCampo();
    const nueva = this._estado.equipoJugador[idx];
    this.activoJugadorIdx = idx;
    this._estado.jugador = nueva;
    this.emitir({
      tipo: 'cambio_jugador',
      mensaje: `¡${nueva.especie.nombre}, adelante!`,
      criatura: nueva,
      nuevoHp: nueva.hpActual,
      estado: nueva.estadoAlterado,
    });
  }

  // ── Trampa ──────────────────────────────────────────────────────────────────

  private resolverTrampa(trampa: Trampa): EventoBatalla[] {
    if (!this.esWild) {
      this.emitir({ tipo: 'mensaje', mensaje: '¡No podés usar trampas en combate de entrenador!' });
      this._estado.fase = 'esperando_input';
      return this.vaciarCola();
    }

    const resultado = intentarCaptura(this._estado.rival, trampa, this.rng);
    for (let i = 0; i < resultado.sacudidas; i++) {
      this.emitir({ tipo: 'captura_sacudida', mensaje: `¡Sacudida ${i + 1}!` });
    }

    if (resultado.exito) {
      this.emitir({ tipo: 'captura_exito', mensaje: `¡${this._estado.rival.especie.nombre} fue atrapado!` });
      this._estado.resultado = 'captura';
      this._estado.fase = 'fin';
      this.emitir({ tipo: 'batalla_fin', resultado: 'captura' });
    } else {
      this.emitir({ tipo: 'captura_fallo', mensaje: `¡${this._estado.rival.especie.nombre} escapó de la trampa!` });
      const movRival = this.elegirMovimientoRival();
      this.aplicarAtaque(this._estado.rival, movRival, this._estado.jugador, true);
      this.cerrarTurno();
    }

    return this.vaciarCola();
  }

  // ── Ataque ──────────────────────────────────────────────────────────────────

  private resolverAtaque(movimientoIdx: number): EventoBatalla[] {
    const elegido = this._estado.jugador.movimientos[movimientoIdx];
    const sinPP = this._estado.jugador.sinPP;
    if (!sinPP && (!elegido || elegido.ppActual <= 0)) {
      this.emitir({ tipo: 'mensaje', mensaje: '¡No quedan PP para ese movimiento!' });
      this._estado.fase = 'esperando_input';
      return this.vaciarCola();
    }
    const movJugador = sinPP ? MOVIMIENTOS[MOV_SIN_PP] : elegido.movimiento;

    const movRival = this.elegirMovimientoRival();
    const jugadorPrimero = this.determinarOrden(
      this._estado.jugador, movJugador,
      this._estado.rival, movRival,
    );

    if (jugadorPrimero) {
      this.aplicarAtaque(this._estado.jugador, movJugador, this._estado.rival, false);
      if (this._estado.rival.estaVivo) {
        this.aplicarAtaque(this._estado.rival, movRival, this._estado.jugador, true);
      }
    } else {
      this.aplicarAtaque(this._estado.rival, movRival, this._estado.jugador, true);
      if (this._estado.jugador.estaVivo) {
        this.aplicarAtaque(this._estado.jugador, movJugador, this._estado.rival, false);
      }
    }

    this.cerrarTurno();
    return this.vaciarCola();
  }

  // ── Fin de turno + switches automáticos ────────────────────────────────────

  /** `recienEntrada` no gasta su primer turno: entró cuando el turno ya había empezado. */
  private cerrarTurno(recienEntrada?: Criatura): void {
    this._estado.turno++;
    if (this._estado.rival.estaVivo) this.aplicarVeneno(this._estado.rival, false);
    if (this._estado.jugador.estaVivo) this.aplicarVeneno(this._estado.jugador, true);
    for (const criatura of [this._estado.rival, this._estado.jugador]) {
      this.secarBarro(criatura);
      criatura.guardiaTurnoAnterior = criatura.guardia !== null;
      criatura.guardia = null;
      if (criatura !== recienEntrada) criatura.turnosActivo++;
    }
    this.verificarFinTurno();
  }

  private verificarFinTurno(): void {
    // Auto-switch rival si se desmayó y quedan criaturas
    if (!this._estado.rival.estaVivo) {
      const siguiente = this._estado.equipoRival.find((c, i) => i > this.activoRivalIdx && c.estaVivo)
        ?? this._estado.equipoRival.find((c) => c.estaVivo);
      if (siguiente) {
        this.activoRivalIdx = this._estado.equipoRival.indexOf(siguiente);
        this._estado.rival.salirDelCampo();
        this._estado.rival = siguiente;
        const quienManda = this.esWild ? '' : `¡${this.entrenadorNombre} envió a `;
        this.emitir({ tipo: 'cambio_rival', mensaje: `${quienManda}${siguiente.especie.nombre}!`,
          criatura: siguiente, nuevoHp: siguiente.hpActual, estado: siguiente.estadoAlterado });
      } else {
        this._estado.resultado = 'victoria';
        this._estado.fase = 'fin';
        this.emitir({ tipo: 'batalla_fin', resultado: 'victoria' });
        return;
      }
    }

    // Auto-switch jugador si se desmayó y quedan criaturas
    if (!this._estado.jugador.estaVivo) {
      const siguiente = this._estado.equipoJugador.findIndex((c) => c.estaVivo);
      if (siguiente !== -1) {
        this.entrarJugador(siguiente);
      } else {
        this._estado.resultado = 'derrota';
        this._estado.fase = 'fin';
        this.emitir({ tipo: 'batalla_fin', resultado: 'derrota' });
        return;
      }
    }

    this._estado.fase = 'esperando_input';
  }

  // ── Veneno ──────────────────────────────────────────────────────────────────

  private aplicarVeneno(criatura: Criatura, esJugador: boolean): void {
    if (criatura.estadoAlterado !== 'envenenado') return;
    const danio = Math.max(1, Math.floor(criatura.hpMax / 8));
    criatura.recibirDanio(danio);
    this.emitir({
      tipo: esJugador ? 'danio_veneno_jugador' : 'danio_veneno_rival',
      mensaje: `${criatura.especie.nombre} sufre daño por veneno.`,
      cantidad: danio,
      nuevoHp: criatura.hpActual,
    });
    if (!criatura.estaVivo) {
      this.emitir({
        tipo: esJugador ? 'desmayo_jugador' : 'desmayo_rival',
        mensaje: `¡${criatura.especie.nombre} se desmayó por el veneno!`,
      });
    }
  }

  // ── Estados ─────────────────────────────────────────────────────────────────

  /** Una criatura tiene un solo estado a la vez. */
  private aplicarEstado(criatura: Criatura, estado: EstadoAlterado, mensaje: string): boolean {
    if (!criatura.estaVivo || criatura.estadoAlterado !== null) return false;
    criatura.estadoAlterado = estado;
    this.emitirEstado(criatura, mensaje);
    return true;
  }

  private quitarEstado(criatura: Criatura, mensaje: string): void {
    criatura.estadoAlterado = null;
    this.emitirEstado(criatura, mensaje);
  }

  private emitirEstado(criatura: Criatura, mensaje: string): void {
    this.emitir({
      tipo: 'cambio_estado',
      esJugador: criatura === this._estado.jugador,
      estado: criatura.estadoAlterado,
      mensaje,
    });
  }

  private secarBarro(criatura: Criatura): void {
    if (!criatura.estaVivo || criatura.estadoAlterado !== 'embarrado') return;
    criatura.turnosEmbarrado--;
    if (criatura.turnosEmbarrado <= 0) {
      this.quitarEstado(criatura, `${criatura.especie.nombre} se sacudió el barro.`);
    }
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  private elegirMovimientoRival(): Movimiento {
    if (this.elegirRival) return this.elegirRival(this._estado.rival, this._estado.jugador);
    const movs = this._estado.rival.movimientos.filter((m) => m.ppActual > 0);
    if (movs.length === 0) return MOVIMIENTOS[MOV_SIN_PP];

    // AI de entrenador: elige el movimiento de mayor daño esperado
    if (!this.esWild) {
      const movsDanio = movs.filter((m) => m.movimiento.categoria !== 'estado');
      if (movsDanio.length > 0) {
        const mejor = movsDanio.reduce((best, m) => {
          const efect = efectividadCombinada(m.movimiento.tipo, this._estado.jugador.tipos);
          const stab = this._estado.rival.tipos.includes(m.movimiento.tipo) ? 1.5 : 1;
          const score = m.movimiento.poder * efect * stab;
          const bestEfect = efectividadCombinada(best.movimiento.tipo, this._estado.jugador.tipos);
          const bestStab = this._estado.rival.tipos.includes(best.movimiento.tipo) ? 1.5 : 1;
          const bestScore = best.movimiento.poder * bestEfect * bestStab;
          return score > bestScore ? m : best;
        });
        return mejor.movimiento;
      }
    }

    // Wild o solo movimientos de estado: random
    const idx = this.rng.rangoEntero(0, movs.length - 1);
    return movs[idx].movimiento;
  }

  private determinarOrden(a: Criatura, movA: Movimiento, b: Criatura, movB: Movimiento): boolean {
    if (movA.prioridad !== movB.prioridad) return movA.prioridad > movB.prioridad;
    const velA = a.statEfectivo('vel');
    const velB = b.statEfectivo('vel');
    if (velA !== velB) return velA > velB;
    return this.rng.chance(0.5);
  }

  private aplicarAtaque(atacante: Criatura, movimiento: Movimiento, defensor: Criatura, defiendeJugador: boolean): void {
    const nombre = atacante.especie.nombre;
    if (atacante.estadoAlterado === 'espantado') {
      this.quitarEstado(atacante, `¡${nombre} se asustó y no atacó!`);
      return;
    }

    const ppEntry = atacante.movimientos.find((m) => m.movimiento.id === movimiento.id);
    if (ppEntry) ppEntry.ppActual = Math.max(0, ppEntry.ppActual - 1);

    const { efecto } = movimiento;

    if (movimiento.categoria === 'estado') {
      this.emitir({ tipo: 'mensaje', mensaje: `¡${nombre} usó ${movimiento.nombre}!` });
      if (efecto?.objetivo === 'defensor' && !this.rng.chance(movimiento.precision / 100)) {
        this.emitir({ tipo: 'mensaje', mensaje: '¡Pero falló!' });
        return;
      }
      if (!efecto || !this.aplicarEfecto(efecto, atacante, defensor)) {
        this.emitir({ tipo: 'mensaje', mensaje: 'No pasó nada.' });
      }
      return;
    }

    if (!movimiento.infalible) {
      const evasionMult = MULT_EVASION[Math.min(defensor.etapaEvasion, 2) as 0 | 1 | 2];
      if (!this.rng.chance((movimiento.precision / 100) * evasionMult)) {
        this.emitir({ tipo: 'mensaje', mensaje: `${nombre} usó ${movimiento.nombre}... ¡Pero falló!` });
        return;
      }
    }

    const fisico = movimiento.categoria === 'fisico';
    const resultado = damageFormula(
      { nivel: atacante.nivel, atk: atacante.statEfectivo(fisico ? 'atk' : 'atkEsp'), tipos: atacante.tipos },
      { def: defensor.statEfectivo(fisico ? 'def' : 'defEsp'), tipos: defensor.tipos },
      { poder: poderEfectivo(movimiento, atacante, defensor), tipo: movimiento.tipo },
      this.rng,
    );
    const danio = defensor.guardia === null
      ? resultado.danio
      : Math.max(1, Math.floor(resultado.danio * defensor.guardia));

    defensor.recibirDanio(danio);

    const sufijo =
      resultado.esCritico ? ' — ¡Golpe crítico!' :
      resultado.efectividad > 1 ? ' — ¡Es muy efectivo!' :
      resultado.efectividad < 1 ? ' — No es muy efectivo...' : '';

    this.emitir({ tipo: 'mensaje', mensaje: `${nombre} usó ${movimiento.nombre}${sufijo}` });
    this.emitir({
      tipo: defiendeJugador ? 'danio_jugador' : 'danio_rival',
      cantidad: danio,
      nuevoHp: defensor.hpActual,
      critico: resultado.esCritico,
      efectividad: resultado.efectividad,
    });

    if (!defensor.estaVivo) {
      this.emitir({
        tipo: defiendeJugador ? 'desmayo_jugador' : 'desmayo_rival',
        mensaje: `¡${defensor.especie.nombre} se desmayó!`,
      });
      return;
    }
    if (efecto) this.aplicarEfecto(efecto, atacante, defensor);
  }

  /** Devuelve false si el efecto no cambió nada. */
  private aplicarEfecto(efecto: EfectoMovimiento, atacante: Criatura, defensor: Criatura): boolean {
    switch (efecto.tipo) {
      case 'envenenar':
        return this.aplicarEstado(defensor, 'envenenado', `¡${defensor.especie.nombre} fue envenenado!`);

      case 'embarrar':
        if (!this.aplicarEstado(defensor, 'embarrado', `¡${defensor.especie.nombre} se llenó de barro!`)) return false;
        defensor.turnosEmbarrado = efecto.turnos;
        return true;

      case 'espantar':
        if (defensor.yaEspantado) return false;
        if (!this.aplicarEstado(defensor, 'espantado', `¡${defensor.especie.nombre} se pegó un susto!`)) return false;
        defensor.yaEspantado = true;
        return true;

      case 'evasion': {
        const antes = atacante.etapaEvasion;
        atacante.etapaEvasion = Math.max(antes, Math.min(efecto.maximo ?? ETAPA_MAX, antes + efecto.etapas));
        if (atacante.etapaEvasion === antes) return false;
        this.emitir({ tipo: 'evasion_sube', mensaje: `¡Ahora cuesta más acertarle a ${atacante.especie.nombre}!` });
        return true;
      }

      case 'guardia': {
        if (atacante.guardiaTurnoAnterior) return false;
        atacante.guardia = efecto.fraccionDanio;
        atacante.curar(Math.floor(atacante.hpMax * efecto.fraccionCura));
        this.emitir({
          tipo: atacante === this._estado.jugador ? 'cura_jugador' : 'cura_rival',
          nuevoHp: atacante.hpActual,
          mensaje: `¡${atacante.especie.nombre} se puso a cubierto!`,
        });
        return true;
      }

      case 'modificador_stat':
      case 'modificador_multiple': {
        const criatura = efecto.objetivo === 'atacante' ? atacante : defensor;
        const stats = efecto.tipo === 'modificador_stat' ? [efecto.stat] : efecto.stats;
        const cambiadas = stats.filter((stat) => criatura.modificarEtapa(stat, efecto.etapas));
        if (cambiadas.length === 0) return false;
        const verbo = efecto.etapas > 0 ? 'aumentó' : 'bajó';
        const lista = cambiadas.map((stat) => `su ${NOMBRE_STAT[stat]}`).join(' y ');
        this.emitir({ tipo: 'cambio_stat', mensaje: `¡${criatura.especie.nombre} ${verbo} ${lista}!` });
        return true;
      }
    }
  }

  private emitir(evento: EventoBatalla): void { this.cola.push(evento); }
  private vaciarCola(): EventoBatalla[] { const e = [...this.cola]; this.cola = []; return e; }
}
