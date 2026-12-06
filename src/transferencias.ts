import type { Movimiento } from './types';

// Detecta transferencias entre cuentas propias que quedaron cargadas como un gasto en una cuenta y un ingreso en otra
// (ej. la notificación de "Enviaste $200.000" de Mercado Pago + la de "Recibiste $200.000" de Naranja X).
// Contadas así inflan ingresos y gastos: Yuro lo propone como una sola Transferencia y el usuario confirma.

// comision: lo que se quedó el banco en el camino (sale más de lo que llega); 0 si los importes son idénticos
export type ParTransferencia = { clave: string; egreso: Movimiento; ingreso: Movimiento; segura: boolean; comision: number };

const AUTOMATICOS = new Set(['notificacion', 'mercadopago', 'importacion']);
const minutos = (h?: string | null) => (h ? +h.slice(0, 2) * 60 + +h.slice(3, 5) : null);
const dias = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;

// Entre minutos de diferencia dentro del mismo día se considera instantánea
const VENTANA_MIN = 30;
// Hasta qué parte del importe puede quedarse una comisión para seguir considerándolo la misma transferencia
const TOPE_COMISION = 0.02;

export const claveDePar = (egreso: Movimiento, ingreso: Movimiento) => `${egreso.id}|${ingreso.id}`;

// ¿Un aviso del banco es una punta de una transferencia entre tus cuentas que ya está cargada (a mano o al responder "¿de qué cuenta vino?")?
// Plata que entró (valor > 0) tiene que ser el DESTINO de esa transferencia y plata que salió, el ORIGEN. Sin mirar la dirección,
// la vuelta (Naranja X → Mercado Pago) se confundía con la ida del mismo importe (Mercado Pago → Naranja X) y no se anotaba.
export const transferenciaQueCubre = (
  aviso: { fecha: string; valor: number; moneda: Movimiento['moneda'] }, cuentasDelBanco: string[], existentes: Movimiento[], reclamados: ReadonlySet<string> = new Set(),
) => existentes.find((e) => e.tipo === 'Transferencia' && !reclamados.has(e.id) && e.moneda === aviso.moneda && Math.abs(e.valor) === Math.abs(aviso.valor)
  && dias(e.fecha, aviso.fecha) <= 1
  && (aviso.valor > 0 ? !!e.cuentaDestinoId && cuentasDelBanco.includes(e.cuentaDestinoId) : !!e.cuentaId && cuentasDelBanco.includes(e.cuentaId)));

// Con qué se compara un aviso para saber si ya estaba cargado: las transferencias no (eso lo decide transferenciaQueCubre, con dirección),
// porque una transferencia de $X "Mercado Pago → Naranja X" tiene el mismo importe y cuenta que el aviso de la vuelta.
export const comparablesConAviso = (movs: Movimiento[]) => movs.filter((m) => m.tipo !== 'Transferencia');

export function detectarTransferencias(movs: Movimiento[], descartadas: ReadonlySet<string>): ParTransferencia[] {
  const egresos = movs.filter((m) => m.tipo === 'Egreso' && m.valor < 0 && m.cuentaId);
  const ingresos = movs.filter((m) => m.tipo === 'Ingreso' && m.valor > 0 && m.cuentaId);
  const usados = new Set<string>();
  const candidatos: { e: Movimiento; i: Movimiento; comision: number; peso: number }[] = [];
  for (const e of egresos) {
    for (const i of ingresos) {
      if (e.moneda !== i.moneda || e.cuentaId === i.cuentaId || dias(e.fecha, i.fecha) > 1) continue;
      const comision = Math.round((Math.abs(e.valor) - i.valor) * 100) / 100;
      if (comision < 0 || comision > Math.abs(e.valor) * TOPE_COMISION) continue; // llega igual o un poco menos, nunca más
      const he = minutos(e.hora);
      const hi = minutos(i.hora);
      const dm = he !== null && hi !== null && e.fecha === i.fecha ? Math.abs(he - hi) : 0;
      if (dm > VENTANA_MIN) continue;
      candidatos.push({ e, i, comision, peso: dm + dias(e.fecha, i.fecha) * 1440 + (comision > 0 ? 5000 : 0) }); // a igual cercanía, gana el de importe idéntico
    }
  }
  const out: ParTransferencia[] = [];
  for (const { e, i, comision } of candidatos.sort((a, b) => a.peso - b.peso)) {
    const clave = claveDePar(e, i);
    if (usados.has(e.id) || usados.has(i.id) || descartadas.has(clave)) continue;
    usados.add(e.id);
    usados.add(i.id);
    out.push({ clave, egreso: e, ingreso: i, comision, segura: comision === 0 && !!e.origen && !!i.origen && AUTOMATICOS.has(e.origen) && AUTOMATICOS.has(i.origen) && e.fecha === i.fecha });
  }
  return out.sort((a, b) => b.egreso.fecha.localeCompare(a.egreso.fecha));
}

// ───────── Transferencias entre cuentas propias que se unen solas ─────────
// El aviso del banco destino ("Te transferiste $1.000") ya quedó como ingreso con su "entrante" pendiente; si Mercado Pago bajó el
// egreso "Transferencia enviada a CBU/CVU" del mismo importe, son la misma operación: se une sin preguntar.
import type { Entrante } from './entrantes';

const PINTA_TRANSFERENCIA = /transferencia enviada|cbu|cvu|transferiste|enviaste|transferencia a /i;
const VENTANA_PROPIAS_MIN = 120;
const centavos = (n: number) => Math.round(n * 100) / 100;

export function unirPropias(movs: Movimiento[], entrantes: Entrante[]): { egreso: Movimiento; ingreso: Movimiento }[] {
  const usados = new Set<string>();
  const out: { egreso: Movimiento; ingreso: Movimiento }[] = [];
  for (const en of entrantes) {
    const ingreso = movs.find((m) => m.id === en.movId);
    if (!ingreso || ingreso.tipo !== 'Ingreso') continue;
    const monto = centavos(ingreso.valor);
    let mejor: { e: Movimiento; peso: number } | null = null;
    for (const e of movs) {
      if (e.tipo !== 'Egreso' || usados.has(e.id) || e.moneda !== ingreso.moneda || centavos(Math.abs(e.valor)) !== monto) continue;
      if (dias(e.fecha, ingreso.fecha) > 1 || !PINTA_TRANSFERENCIA.test(e.concepto)) continue;
      if (e.cuentaId && ingreso.cuentaId ? e.cuentaId === ingreso.cuentaId : norm(e.metodo) === norm(ingreso.metodo)) continue; // tiene que ser otra cuenta
      const he = minutos(e.hora);
      const hi = minutos(ingreso.hora);
      const dm = he !== null && hi !== null && e.fecha === ingreso.fecha ? Math.abs(he - hi) : 0;
      if (dm > VENTANA_PROPIAS_MIN) continue;
      const peso = dm + dias(e.fecha, ingreso.fecha) * 1440;
      if (!mejor || peso < mejor.peso) mejor = { e, peso };
    }
    if (!mejor) continue;
    usados.add(mejor.e.id);
    out.push({ egreso: mejor.e, ingreso });
  }
  return out;
}

// ───────── Depósitos a una reserva ─────────
// Plata que pasaste de la cuenta principal a una reserva (ej. Mercado Pago → "MP Reserva - Gastos") suele quedar cargada como un gasto
// de categoría "Reserva" dentro de la propia reserva. No es un gasto: es una transferencia entre tus cuentas.

import { type Cuenta, esCuentaReserva } from './proveedores';

export type DepositoReserva = { clave: string; mov: Movimiento; destino: Cuenta; origen: Cuenta };

const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function detectarDepositosReserva(movs: Movimiento[], cuentas: Cuenta[], descartadas: ReadonlySet<string>): DepositoReserva[] {
  const out: DepositoReserva[] = [];
  for (const m of movs) {
    if (m.tipo !== 'Egreso' || m.valor >= 0 || !m.cuentaId || norm(m.categoria) !== 'reserva') continue;
    const destino = cuentas.find((x) => x.id === m.cuentaId);
    if (!destino || !esCuentaReserva(destino)) continue;
    const clave = `dep|${m.id}`;
    if (descartadas.has(clave)) continue;
    // La cuenta de la que salió: la principal del mismo proveedor (Mercado Pago), la que no es una reserva
    const origen = cuentas.find((x) => x.activa && x.id !== destino.id && !esCuentaReserva(x) && !!destino.proveedorId && x.proveedorId === destino.proveedorId && x.moneda === m.moneda);
    if (!origen) continue;
    out.push({ clave, mov: m, destino, origen });
  }
  return out;
}
