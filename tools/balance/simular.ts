/**
 * Simulador de balance: combates 1 contra 1 entre todas las criaturas, con el motor real.
 *
 *   npm run balance                 niveles 5, 10 y 15
 *   npm run balance -- 10           un solo nivel
 *   npm run balance -- 10 60        más combates por cruce (más preciso, más lento)
 *   npm run balance -- ia 10        la IA de entrenadores contra "siempre el golpe más fuerte"
 *
 * Cada lado prueba sus movimientos en combates imaginarios y usa el que mejor le va.
 * No simula equipos, cambios ni capturas: sirve para detectar problemas, no reemplaza jugar.
 */
import { Criatura } from '@/entities/Criatura';
import { ESPECIES } from '@/data/creatures';
import { MOVIMIENTOS } from '@/data/moves';
import type { Movimiento } from '@/data/moves';
import { BattleSystem } from '@/systems/BattleSystem';
import { danioEsperado, elegirMovimientoEntrenador, probabilidadAcierto } from '@/systems/IAEntrenador';
import { crearRNG } from '@/utils/rng';

const FUERA = ['mara']; // no aparece en la Pampa
const PRUEBAS = 10;
const TURNOS_MAX = 40;
const SEED = 1888;

type Politica = (propia: Criatura, rival: Criatura) => Movimiento;

const rng = crearRNG(SEED);
const nuevaSeed = (): number => rng.rangoEntero(1, 0x7fffffff);
const especies = Object.values(ESPECIES).filter((e) => !FUERA.includes(e.id));

function clonar(c: Criatura): Criatura {
  const copia = Object.assign(Object.create(Criatura.prototype) as Criatura, c);
  copia.etapas = { ...c.etapas };
  return Object.assign(copia, { movimientos: c.movimientos.map((m) => ({ ...m })) });
}

const disponibles = (c: Criatura): Movimiento[] => {
  const movs = c.movimientos.filter((m) => m.ppActual > 0).map((m) => m.movimiento);
  return movs.length > 0 ? movs : [MOVIMIENTOS.esfuerzo_final];
};

const masFuerte: Politica = (propia, rival) => {
  const puntaje = (m: Movimiento): number => danioEsperado(m, propia, rival, rng) * probabilidadAcierto(m, rival);
  return disponibles(propia).reduce((mejor, m) => (puntaje(m) > puntaje(mejor) ? m : mejor));
};

const ia: Politica = (propia, rival) => elegirMovimientoEntrenador(propia, rival, rng) ?? MOVIMIENTOS.esfuerzo_final;

/** Juega desde el estado actual. Devuelve el resultado para `a`, entre 0 y 1, y los turnos. */
function jugar(a: Criatura, b: Criatura, deA: Politica, deB: Politica, primero?: Movimiento): { gana: number; turnos: number; vida: number } {
  const sys = new BattleSystem([a], [b], { seed: nuevaSeed(), elegirRival: deB });
  sys.iniciar();
  let forzado = primero;
  while (sys.estado.fase !== 'fin' && sys.estado.turno < TURNOS_MAX) {
    const mov = forzado ?? deA(a, b);
    forzado = undefined;
    sys.ejecutarTurno({ tipo: 'atacar', movimientoIdx: Math.max(0, a.movimientos.findIndex((m) => m.movimiento.id === mov.id)) });
  }
  const { resultado, turno } = sys.estado;
  const gana = resultado === 'victoria' ? 1 : resultado === 'derrota' ? 0 : 0.5;
  return { gana, turnos: turno, vida: a.hpActual / a.hpMax - b.hpActual / b.hpMax };
}

const probando: Politica = (propia, rival) => {
  let mejor = disponibles(propia)[0];
  let mejorPuntaje = -Infinity;
  for (const mov of disponibles(propia)) {
    let puntaje = 0;
    for (let i = 0; i < PRUEBAS; i++) {
      const r = jugar(clonar(propia), clonar(rival), masFuerte, masFuerte, mov);
      puntaje += r.gana + 0.4 * r.vida - 0.004 * r.turnos;
    }
    if (puntaje > mejorPuntaje) {
      mejor = mov;
      mejorPuntaje = puntaje;
    }
  }
  return mejor;
};

const pct = (n: number): string => `${Math.round(n * 100)}%`.padStart(4);

function balance(nivel: number, combates: number): void {
  const victorias = new Map(especies.map((e) => [e.id, 0]));
  const usos = new Map(especies.map((e) => [e.id, new Map<string, number>()]));
  let turnos = 0;
  let jugados = 0;
  let desparejos = 0;
  const anotando: Politica = (propia, rival) => {
    const mov = probando(propia, rival);
    const uso = usos.get(propia.especie.id)!;
    uso.set(mov.nombre, (uso.get(mov.nombre) ?? 0) + 1);
    return mov;
  };

  especies.forEach((a, i) => especies.slice(i + 1).forEach((b) => {
    let ganaA = 0;
    for (let n = 0; n < combates; n++) {
      const r = jugar(new Criatura(a, nivel), new Criatura(b, nivel), anotando, anotando);
      ganaA += r.gana;
      turnos += r.turnos;
      jugados++;
    }
    victorias.set(a.id, victorias.get(a.id)! + ganaA / combates);
    victorias.set(b.id, victorias.get(b.id)! + 1 - ganaA / combates);
    if (Math.max(ganaA, combates - ganaA) / combates >= 0.9) desparejos++;
  }));

  const cruces = (especies.length * (especies.length - 1)) / 2;
  console.log(`\nNivel ${nivel}: ${(turnos / jugados).toFixed(1)} turnos por combate, ${desparejos} de ${cruces} cruces muy desparejos (90% o más)`);
  for (const [id, v] of [...victorias].sort((x, y) => y[1] - x[1])) {
    const uso = [...usos.get(id)!].sort((x, y) => y[1] - x[1]);
    const total = uso.reduce((s, [, n]) => s + n, 0);
    console.log(`${pct(v / (especies.length - 1))}  ${ESPECIES[id].nombre.padEnd(9)} ${uso.map(([m, n]) => `${m} ${pct(n / total).trim()}`).join(', ')}`);
  }
}

function compararIA(nivel: number, combates: number): void {
  const total = { gana: 0, n: 0 };
  console.log(`\nNivel ${nivel}: victorias de la IA de entrenadores contra "el golpe más fuerte"`);
  for (const a of especies) {
    let conIA = 0;
    let sinIA = 0;
    for (const b of especies) {
      for (let n = 0; n < combates; n++) {
        conIA += jugar(new Criatura(a, nivel), new Criatura(b, nivel), ia, masFuerte).gana;
        sinIA += jugar(new Criatura(a, nivel), new Criatura(b, nivel), masFuerte, masFuerte).gana;
      }
    }
    const jugados = especies.length * combates;
    total.gana += conIA;
    total.n += jugados;
    console.log(`${pct(sinIA / jugados)} -> ${pct(conIA / jugados)}  ${a.nombre}`);
  }
  console.log(`Promedio con IA: ${pct(total.gana / total.n)}`);
}

const args = process.argv.slice(2);
const modoIA = args[0] === 'ia';
const [nivel, combates] = args.slice(modoIA ? 1 : 0).map(Number);
for (const n of nivel ? [nivel] : [5, 10, 15]) {
  if (modoIA) compararIA(n, combates || 200);
  else balance(n, combates || 20);
}
