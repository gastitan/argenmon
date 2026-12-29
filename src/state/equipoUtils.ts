import { Criatura } from '@/entities/Criatura';
import { ESPECIES } from '@/data/creatures';
import type { CriaturaGuardada } from '@/state/GameState';

export function primeraVivaIdx(equipo: Criatura[]): number {
  return equipo.findIndex((c) => c.estaVivo);
}

export function hayAlgunaViva(equipo: Criatura[]): boolean {
  return equipo.some((c) => c.estaVivo);
}

export function restaurarCriatura(guardada: CriaturaGuardada): Criatura {
  const criatura = new Criatura(ESPECIES[guardada.especieId], guardada.nivel, guardada.movimientosActuales);
  criatura.hpActual = guardada.hpActual;
  criatura.estadoAlterado = guardada.estadoAlterado === 'envenenado' ? 'envenenado' : null;
  criatura.movimientosAprendidos = [...guardada.movimientosAprendidos];
  guardada.ppActuales.forEach((pp, i) => {
    if (criatura.movimientos[i]) criatura.movimientos[i].ppActual = pp;
  });
  return criatura;
}
