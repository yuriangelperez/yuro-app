import type { Cuenta } from './proveedores';
import type { Moneda, Movimiento } from './types';

// Plata que entró a una cuenta desde otra tuya ("Te transferiste $X" de Naranja X, "Ingresaste $X" de Mercado Pago).
// Se anota como ingreso y Yuro pregunta de qué cuenta vino: con la respuesta pasa a ser una Transferencia, que no suma ni resta.
export type Entrante = { movId: string; app: string; valor: number; moneda: Moneda; fecha: string };

// Los que siguen sin responder: el movimiento existe y sigue siendo un ingreso (si lo cambiaste a mano, ya no se pregunta)
export const pendientesDe = (es: Entrante[], movs: Movimiento[]) =>
  es.flatMap((e) => {
    const m = movs.find((x) => x.id === e.movId);
    return m && m.tipo === 'Ingreso' ? [{ e, m }] : [];
  });

// De dónde pudo venir: cuentas activas en la misma moneda, menos la que la recibió
export const origenesPosibles = (m: Movimiento, cuentas: Cuenta[]) => cuentas.filter((c) => c.activa && c.id !== m.cuentaId && c.moneda === m.moneda);

// El ingreso pasa a ser una Transferencia origen → destino con el mismo importe (positivo), sin categoría
export const aTransferencia = (m: Movimiento, origen: Cuenta, destino?: Cuenta): Movimiento => ({
  ...m,
  tipo: 'Transferencia',
  valor: Math.abs(m.valor),
  valorArs: m.valorArs == null ? null : Math.abs(m.valorArs),
  concepto: `Transferencia ${origen.nombre} → ${destino?.nombre ?? m.metodo}`,
  metodo: origen.nombre,
  cuentaId: origen.id,
  cuentaDestinoId: destino?.id ?? m.cuentaId ?? null,
  categoria: '',
  categoria2: '',
});
