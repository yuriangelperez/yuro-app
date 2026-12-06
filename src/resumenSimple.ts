import { MONEDAS, type Moneda } from './types';

const r2 = (x: number) => Math.round(x * 100) / 100;

export type ResumenSimple = {
  disponible: number; // para gastar, en la moneda de vista
  total: number;
  apartado: number;
  monedas: { moneda: Moneda; disponible: number }[]; // disponible en su propia moneda
  sinCotizacion: Moneda[]; // quedan afuera de los totales
};

// Resumen simple del Inicio: cuánto tenés, cuánto está apartado y cuánto queda para gastar.
// Apartado = ahorrado + lo que hay en cuentas de reserva (por moneda). Lo disponible nunca baja de 0 por moneda.
export const resumenSimple = (
  porMoneda: Record<Moneda, { total: number; ahorrado: number }>,
  enReservas: Record<Moneda, number>,
  convertirArs: (v: number, m: Moneda) => number | null,
): ResumenSimple => {
  let disponible = 0, total = 0, apartado = 0;
  const monedas: ResumenSimple['monedas'] = [];
  const sinCotizacion: Moneda[] = [];
  for (const moneda of MONEDAS) {
    const x = porMoneda[moneda] ?? { total: 0, ahorrado: 0 };
    const apart = r2(Math.max(0, x.ahorrado) + Math.max(0, enReservas[moneda] ?? 0));
    const disp = r2(Math.max(0, x.total - apart));
    if (x.total === 0 && apart === 0) continue;
    monedas.push({ moneda, disponible: disp });
    const t = convertirArs(x.total, moneda);
    const a = convertirArs(apart, moneda);
    const d = convertirArs(disp, moneda);
    if (t === null || a === null || d === null) { sinCotizacion.push(moneda); continue; }
    total += t; apartado += a; disponible += d;
  }
  return { disponible: r2(disponible), total: r2(total), apartado: r2(apartado), monedas, sinCotizacion };
};
