import type { Movimiento } from './types';
import { norm } from './util';

// Reglas por palabra: si el concepto contiene `patron`, el movimiento va a esa categoría. Instantáneas, sin IA ni internet.
export type Regla = { id: string; patron: string; categoria: string; categoria2: string };

// Palabra del comercio con la que se arma la regla de "recordar siempre" (ej. "UBER *TRIP" → "uber trip")
export const palabraDe = (concepto: string) => norm(concepto).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !/^\d+$/.test(w)).slice(0, 2).join(' ');

// Gana la regla con la palabra más larga (la más específica: "uber eats" antes que "uber")
export const buscarRegla = (reglas: Regla[], concepto: string): Regla | null => {
  const c = norm(concepto);
  let mejor: Regla | null = null;
  for (const r of reglas) {
    const p = norm(r.patron);
    if (p && c.includes(p) && (!mejor || p.length > norm(mejor.patron).length)) mejor = r;
  }
  return mejor;
};

// Movimientos ya ocurridos, sin categoría, que alguna regla clasificaría
export const aplicables = (reglas: Regla[], movs: Movimiento[], desde: string, hoy: string) =>
  movs.flatMap((m) => {
    if ((m.tipo !== 'Ingreso' && m.tipo !== 'Egreso') || m.categoria || m.fecha < desde || m.fecha > hoy) return [];
    const regla = buscarRegla(reglas, m.concepto);
    return regla ? [{ m, regla }] : [];
  });

// Categoría sugerida sin IA para un movimiento sin categoría: primero una regla tuya y, si no hay,
// la categoría que más usaste antes con el mismo concepto (mismo tipo). null si no hay pista.
export const sugerirCategoria = (m: Movimiento, reglas: Regla[], historial: Movimiento[]): string | null => {
  const regla = buscarRegla(reglas, m.concepto);
  if (regla?.categoria) return regla.categoria;
  const c = norm(m.concepto);
  if (!c) return null;
  const cuenta: Record<string, number> = {};
  for (const x of historial) {
    if (x.id === m.id || x.tipo !== m.tipo || !x.categoria || norm(x.concepto) !== c) continue;
    cuenta[x.categoria] = (cuenta[x.categoria] ?? 0) + 1;
  }
  const [mejor] = Object.entries(cuenta).sort((a, b) => b[1] - a[1]);
  return mejor?.[0] ?? null;
};
