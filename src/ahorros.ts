import type { Moneda, Movimiento } from './types';
import { norm } from './util';

// Varios ahorros con nombre ("Viaje", "Emergencias"…) sin tabla nueva: el nombre vive en `categoria` de los movimientos de tipo Ahorro.
// Guardar = valor negativo (como siempre); retirar = valor positivo. Un retiro no es ingreso ni gasto: solo vuelve la plata a "disponible".
export const AHORRO_GENERAL = 'General';

export type AhorroNombrado = { nombre: string; porMoneda: Record<Moneda, number>; ultimo: string };

const redondear = (n: number) => Math.round(n * 100) / 100;
// '' y 'Ahorro' (la categoría de siempre) son el ahorro "General"
const clave = (categoria: string) => { const k = norm(categoria); return !k || k === 'ahorro' ? norm(AHORRO_GENERAL) : k; };
const vacio = (): Record<Moneda, number> => ({ ARS: 0, USD: 0, USDT: 0 });

// Lo ahorrado neto por nombre (guardado − retirado) con lo que ya pasó (fecha ≤ hoy). Mayor monto primero.
export const ahorrosPorNombre = (movs: Movimiento[], hoy: string): AhorroNombrado[] => {
  const grupos = new Map<string, AhorroNombrado & { fechaNombre: string }>();
  for (const m of movs) {
    if (m.tipo !== 'Ahorro' || m.fecha > hoy) continue;
    const k = clave(m.categoria);
    const general = k === norm(AHORRO_GENERAL);
    const g = grupos.get(k) ?? { nombre: general ? AHORRO_GENERAL : m.categoria.trim(), porMoneda: vacio(), ultimo: '', fechaNombre: '' };
    g.porMoneda[m.moneda] = redondear(g.porMoneda[m.moneda] - m.valor);
    if (m.fecha > g.ultimo) g.ultimo = m.fecha;
    // El nombre que se muestra es la grafía del movimiento más reciente
    if (!general && m.fecha >= g.fechaNombre) { g.nombre = m.categoria.trim(); g.fechaNombre = m.fecha; }
    grupos.set(k, g);
  }
  const suma = (x: AhorroNombrado) => x.porMoneda.ARS + x.porMoneda.USD + x.porMoneda.USDT; // orden aproximado: no mezcla cotizaciones
  return [...grupos.values()]
    .map(({ fechaNombre: _f, ...x }) => x)
    .sort((a, b) => suma(b) - suma(a) || a.nombre.localeCompare(b.nombre));
};

// Cuánto hay ahorrado en un ahorro y moneda. `excluirId` deja afuera el movimiento que se está editando.
export const saldoDeAhorro = (movs: Movimiento[], nombre: string, moneda: Moneda, hoy: string, excluirId?: string): number => {
  const k = clave(nombre);
  let total = 0;
  for (const m of movs) {
    if (m.tipo !== 'Ahorro' || m.moneda !== moneda || m.fecha > hoy || m.id === excluirId || clave(m.categoria) !== k) continue;
    total = redondear(total - m.valor);
  }
  return total;
};

// Error para mostrar al usuario si el retiro no se puede hacer, o null si está bien.
export const validarRetiro = (monto: number, disponibleEnAhorro: number): string | null => {
  if (!Number.isFinite(monto) || monto <= 0) return 'Ingresá cuánto querés retirar';
  if (redondear(monto) > redondear(disponibleEnAhorro)) return 'No podés retirar más de lo que tenés en este ahorro';
  return null;
};
