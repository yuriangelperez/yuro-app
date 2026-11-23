import { diasDelMes } from './util';

// Rangos para pedir a mano el reporte de Mercado Pago: el mes actual (hasta hoy), el mes pasado completo, o uno elegido.
// Fechas YYYY-MM-DD en hora local; "hoy" se pasa de afuera para poder probarlo.

export function rangoMes(ym: string, hoy: string): { desde: string; hasta: string } {
  const fin = `${ym}-${String(diasDelMes(ym)).padStart(2, '0')}`;
  return { desde: `${ym}-01`, hasta: fin < hoy ? fin : hoy };
}

export const mesAnterior = (ym: string) => {
  const [a, m] = ym.split('-').map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
};

// Devuelve el error para mostrar, o null si el rango está bien
export function validarRango(desde: string, hasta: string, hoy: string): string | null {
  const ok = (f: string) => /^\d{4}-\d{2}-\d{2}$/.test(f);
  if (!ok(desde) || !ok(hasta)) return 'Elegí las dos fechas';
  if (desde > hoy) return 'La fecha "desde" no puede ser futura';
  if (hasta < desde) return 'La fecha "hasta" tiene que ser igual o posterior a "desde"';
  return null;
}
