import { type Cuenta, esCuentaReserva } from './proveedores';
import type { ItemAgenda, Recurrente } from './store';
import type { Moneda } from './types';

// "Cómo quedarían tus cuentas": a cada cuenta se le suma lo que falta cobrar y se le resta lo que falta pagar (planificados,
// movimientos programados y recurrentes pendientes). Lo que no tiene cuenta asignada va aparte.

const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const esReserva = (nombre: string) => /reserva/i.test(nombre);

export type Proyeccion = { porCuenta: Map<string, Partial<Record<Moneda, number>>>; sinCuenta: Partial<Record<Moneda, number>> };

// A qué cuenta pertenece un pendiente: la que tenga asignada o, si solo trae el nombre del método, la que se llame igual
export function cuentaDeItem(i: ItemAgenda, cuentas: Cuenta[], recurrentes: Recurrente[]): Cuenta | undefined {
  const porNombre = (n?: string) => (n ? cuentas.find((x) => norm(x.nombre) === norm(n)) : undefined);
  if (i.plan) return cuentas.find((x) => x.id === i.plan!.cuentaId) ?? porNombre(i.plan.metodo);
  if (i.movimiento) return cuentas.find((x) => x.id === i.movimiento!.cuentaId) ?? porNombre(i.movimiento.metodo);
  const rec = i.recurrenteId ? recurrentes.find((r) => r.id === i.recurrenteId) : undefined;
  return porNombre(rec?.metodo);
}

export function proyectar(pendientes: ItemAgenda[], cuentas: Cuenta[], recurrentes: Recurrente[]): Proyeccion {
  const porCuenta = new Map<string, Partial<Record<Moneda, number>>>();
  const sinCuenta: Partial<Record<Moneda, number>> = {};
  for (const i of pendientes) {
    const cta = cuentaDeItem(i, cuentas, recurrentes);
    const destino = cta ? (porCuenta.get(cta.id) ?? {}) : sinCuenta;
    destino[i.moneda] = Math.round(((destino[i.moneda] ?? 0) + i.valor) * 100) / 100;
    if (cta) porCuenta.set(cta.id, destino);
  }
  return { porCuenta, sinCuenta };
}

// Cuánto cambió, en el período, lo que hay apartado en reservas. Una transferencia hacia una reserva suma, una desde una reserva resta
// (entre dos reservas no cambia). Un ingreso o gasto directo en una reserva también la mueve.
import type { Movimiento } from './types';

export function detalleReservas(lista: Movimiento[], reservaIds: ReadonlySet<string>, conv: (v: number, de: Moneda) => number): { entra: number; sale: number } {
  let entra = 0;
  let sale = 0;
  for (const m of lista) {
    if (m.tipo === 'Transferencia') {
      const v = Math.abs(conv(m.valor, m.moneda));
      const haciaReserva = !!m.cuentaDestinoId && reservaIds.has(m.cuentaDestinoId);
      const desdeReserva = !!m.cuentaId && reservaIds.has(m.cuentaId);
      if (haciaReserva && !desdeReserva) entra += v;
      else if (desdeReserva && !haciaReserva) sale += v;
    } else if (m.cuentaId && reservaIds.has(m.cuentaId) && (m.tipo === 'Ingreso' || m.tipo === 'Egreso')) {
      const v = conv(m.valor, m.moneda);
      if (v >= 0) entra += v; else sale -= v;
    }
  }
  return { entra, sale };
}

export function cambioEnReservas(lista: Movimiento[], reservaIds: ReadonlySet<string>, conv: (v: number, de: Moneda) => number): number {
  const { entra, sale } = detalleReservas(lista, reservaIds, conv);
  return entra - sale;
}

// ───────── "Te quedaría" ─────────
// Te quedaría = Para gastar hoy + por cobrar − por pagar. Nada más.
// Para gastar hoy = lo que hay en cuentas para gastar (efectivo, billeteras, bancos), tal cual lo cargaste. Quedan afuera las reservas y las cuentas
// de ahorro o inversión (ej. Binance). Pasar plata a una reserva o al ahorro es una transferencia entre cuentas propias: no suma ni resta, solo cambia
// de lugar, así que lo que hay apartado en reservas (tarjeta "Reservas") no se usa para "cubrir" pagos: antes eso sumaba plata que no estaba en lo libre.
// porCobrar y porPagar son el total de lo pendiente (el mismo que ves en Planificados).
const NO_LIBRES = new Set(['exchange', 'investment', 'savings']);
export const paraGastar = (c: Cuenta) => c.activa && !esCuentaReserva(c) && !NO_LIBRES.has(c.tipo);

export type Quedaria = { libreHoy: number; porCobrar: number; porPagar: number; queda: number };

const centavos = (v: number) => Math.round(v * 100) / 100;

export function calcularQuedaria(p: {
  cuentas: Cuenta[];
  saldos: Map<string, Partial<Record<Moneda, number>>>; // saldosPorCuenta
  ahorrado?: Partial<Record<Moneda, number>>; // ya no se usa en la cuenta; se deja por compatibilidad
  reservado?: Partial<Record<Moneda, number>>; // ya no se usa: las reservas no cubren pagos ni suman a lo libre
  pendientes: ItemAgenda[];
  recurrentes: Recurrente[];
  conv: (v: number, de: Moneda) => number;
  puede: (de: Moneda) => boolean;
}): Quedaria {
  let libreHoy = 0;
  let porCobrar = 0;
  let porPagar = 0;
  // Solo la moneda habitual de cada cuenta: es lo que se carga en Efectivo y digital
  for (const x of p.cuentas) {
    if (!paraGastar(x) || !p.puede(x.moneda)) continue;
    libreHoy += p.conv(p.saldos.get(x.id)?.[x.moneda] ?? 0, x.moneda);
  }
  for (const i of p.pendientes) {
    if (!p.puede(i.moneda)) continue;
    const v = p.conv(Math.abs(i.valor), i.moneda);
    if (i.valor > 0) porCobrar += v; else porPagar += v;
  }
  libreHoy = centavos(libreHoy);
  porCobrar = centavos(porCobrar);
  porPagar = centavos(porPagar);
  return { libreHoy, porCobrar, porPagar, queda: centavos(libreHoy + porCobrar - porPagar) };
}
