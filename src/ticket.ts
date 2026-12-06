import type { Moneda } from './types';

// Lectura de fotos de tickets/comprobantes: validación pura de lo que devuelve la función "ia-ticket" y paso a los parámetros de /nuevo.
// Se revalida acá aunque el servidor ya lo hizo: nunca se confía en una respuesta de IA.
export type DatosTicket = {
  monto: number;
  moneda: Moneda;
  fecha: string; // '' si no se leyó
  hora: string; // '' si no se leyó
  concepto: string;
  metodo: string; // nombre de una cuenta del usuario o ''
  categoria: string; // de la lista del usuario o ''
  tipo: 'Egreso' | 'Ingreso' | 'Transferencia';
  cuentaDestino: string; // solo en una transferencia entre cuentas propias
  confianza: 'alta' | 'media' | 'baja';
};

export type ListasTicket = { categorias: string[]; cuentas: string[] };

const MONEDAS: Moneda[] = ['ARS', 'USD', 'USDT'];
const CONFIANZAS = ['alta', 'media', 'baja'] as const;

const ymdValido = (f: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const d = new Date(`${f}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
};
const horaValida = (h: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
const delaLista = (lista: string[], x: unknown) => {
  const q = String(x ?? '').trim().toLowerCase();
  return q ? lista.find((n) => n.trim().toLowerCase() === q) ?? '' : '';
};

// Devuelve los datos limpios o null si no sirven (sin monto válido). Acepta tanto cuenta_destino (servidor) como cuentaDestino.
export const validarDatosTicket = (crudo: unknown, hoy: string, listas: ListasTicket): DatosTicket | null => {
  if (!crudo || typeof crudo !== 'object') return null;
  const o = crudo as Record<string, unknown>;
  const monto = Math.round(Number(o.monto) * 100) / 100;
  if (!Number.isFinite(monto) || monto <= 0) return null;
  const fecha = String(o.fecha ?? '').trim();
  const hora = String(o.hora ?? '').trim();
  const metodo = delaLista(listas.cuentas, o.metodo);
  const destino = delaLista(listas.cuentas, o.cuenta_destino ?? o.cuentaDestino);
  const pideTransf = o.tipo === 'Transferencia' && !!metodo && !!destino && metodo.toLowerCase() !== destino.toLowerCase();
  const tipo = pideTransf ? 'Transferencia' : o.tipo === 'Ingreso' ? 'Ingreso' : 'Egreso';
  return {
    monto,
    moneda: MONEDAS.includes(o.moneda as Moneda) ? (o.moneda as Moneda) : 'ARS',
    fecha: ymdValido(fecha) && fecha <= hoy ? fecha : '',
    hora: horaValida(hora) ? hora : '',
    concepto: String(o.concepto ?? '').trim().slice(0, 40),
    metodo,
    categoria: tipo === 'Transferencia' ? '' : delaLista(listas.categorias, o.categoria),
    tipo,
    cuentaDestino: pideTransf ? destino : '',
    confianza: CONFIANZAS.includes(o.confianza as (typeof CONFIANZAS)[number]) ? (o.confianza as DatosTicket['confianza']) : 'baja',
  };
};

// Parámetros (todos texto) para abrir /nuevo precargado. Los vacíos no se mandan. El monto va en formato de la pantalla (coma decimal).
export const aParametrosNuevo = (crudo: unknown, hoy: string, listas: ListasTicket): Record<string, string> | null => {
  const d = validarDatosTicket(crudo, hoy, listas);
  if (!d) return null;
  const p: Record<string, string> = {
    monto: String(d.monto).replace('.', ','),
    moneda: d.moneda,
    tipo: d.tipo,
    desdeFoto: '1',
  };
  if (d.concepto) p.concepto = d.concepto;
  if (d.fecha) p.fecha = d.fecha;
  if (d.hora) p.hora = d.hora;
  if (d.metodo) p.metodo = d.metodo;
  if (d.categoria) p.categoria = d.categoria;
  if (d.cuentaDestino) p.cuentaDestino = d.cuentaDestino;
  return p;
};
