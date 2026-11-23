import { describe, expect, it } from 'vitest';
import { aTransferenciaDeReserva, problemasDeDatos, RESERVA_SIN_NOMBRE, reservasSinElegir } from '../src/mantenimiento';
import type { Cuenta } from '../src/proveedores';
import { mov } from './ayudas';

const cta = (o: Partial<Cuenta>): Cuenta => ({ id: 'x', nombre: 'Cuenta', proveedorId: null, tipo: 'wallet', moneda: 'ARS', saldoInicial: 0, activa: true, ...o });
const mp = cta({ id: 'mp', nombre: 'Mercado pago', proveedorId: 'mercadopago' });
const gastos = cta({ id: 'g', nombre: 'MP - Reserva - Gastos' });
const transporte = cta({ id: 't', nombre: 'MP - Reserva - Transporte' });
const cuentas = [mp, gastos, transporte];

describe('reservas de Mercado Pago sin identificar', () => {
  it('lista los movimientos de reserva sin elegir, con la billetera y las reservas posibles', () => {
    const m = mov({ concepto: RESERVA_SIN_NOMBRE.retirado, valor: 10000, tipo: 'Ingreso', metodo: 'Mercado pago', cuentaId: 'mp', origen: 'mercadopago' });
    const [x] = reservasSinElegir([m, mov({ concepto: 'Pago Shein' })], cuentas);
    expect(x.billetera.id).toBe('mp');
    expect(x.candidatas.map((c) => c.id)).toEqual(['g', 't']);
    expect(x.sugerida).toBeNull(); // dos reservas y el concepto no dice cuál
  });

  it('sugiere la reserva que nombra el concepto', () => {
    const m = mov({ concepto: 'Dinero retirado Transporte', valor: 10000, tipo: 'Ingreso', cuentaId: 'mp' });
    expect(reservasSinElegir([m], cuentas)[0].sugerida?.id).toBe('t');
  });

  it('ignora lo que ya es transferencia y los movimientos comunes', () => {
    const ya = mov({ concepto: 'Dinero retirado Transporte', valor: 10000, tipo: 'Transferencia', cuentaId: 't', cuentaDestinoId: 'mp' });
    expect(reservasSinElegir([ya, mov({ concepto: 'Cobro' })], cuentas)).toEqual([]);
  });

  it('retirado: transferencia de la reserva a la billetera, con monto positivo', () => {
    const m = mov({ id: 'a', concepto: RESERVA_SIN_NOMBRE.retirado, valor: 10000, valorArs: 10000, tipo: 'Ingreso', cuentaId: 'mp', externalId: 'mp|1' });
    const t = aTransferenciaDeReserva(m, mp, transporte);
    expect(t).toMatchObject({ id: 'a', tipo: 'Transferencia', valor: 10000, valorArs: 10000, cuentaId: 't', cuentaDestinoId: 'mp', metodo: 'MP - Reserva - Transporte', externalId: 'mp|1', concepto: 'Dinero retirado Transporte' });
  });

  it('reservado: transferencia de la billetera a la reserva', () => {
    const m = mov({ concepto: RESERVA_SIN_NOMBRE.reservado, valor: -21000, valorArs: -21000, tipo: 'Egreso', cuentaId: 'mp' });
    expect(aTransferenciaDeReserva(m, mp, gastos)).toMatchObject({ valor: 21000, valorArs: 21000, cuentaId: 'mp', cuentaDestinoId: 'g', metodo: 'Mercado pago' });
  });

  it('cuenta en el aviso de Revisar, salvo los descartados', () => {
    const m = mov({ id: 'z', concepto: RESERVA_SIN_NOMBRE.retirado, valor: 10000, tipo: 'Ingreso', cuentaId: 'mp' });
    expect(problemasDeDatos([m], cuentas, []).some((p) => p.id === 'dat-reserva')).toBe(true);
    expect(problemasDeDatos([m], cuentas, ['res|z']).some((p) => p.id === 'dat-reserva')).toBe(false);
  });
});

describe('reserva aprendida por su uuid de Mercado Pago', () => {
  const pote = 'c40b9aa7-7fd5-46ba-9e1c-b19620368688';
  const ext = (id: string) => `mp|${id}|||2026-11-18|10000|0|pote:${pote}`;

  it('lee el uuid del externalId', async () => {
    const { poteDe } = await import('../src/mantenimiento');
    expect(poteDe({ externalId: ext('1') })).toBe(pote);
    expect(poteDe({ externalId: 'mp|1|||2026-11-18|10000|0' })).toBeNull();
  });

  it('sugiere la reserva que ya tiene ese uuid guardado', () => {
    const t2 = { ...transporte, mpReservaId: pote };
    const m = mov({ concepto: RESERVA_SIN_NOMBRE.retirado, valor: 10000, tipo: 'Ingreso', cuentaId: 'mp', externalId: ext('1') });
    const [x] = reservasSinElegir([m], [mp, gastos, t2]);
    expect(x.pote).toBe(pote);
    expect(x.sugerida?.id).toBe('t');
  });

  it('aprende de una transferencia anterior con el mismo uuid', () => {
    const antes = mov({ concepto: 'Dinero reservado Transporte', valor: 40000, tipo: 'Transferencia', cuentaId: 'mp', cuentaDestinoId: 't', externalId: ext('0') });
    const m = mov({ concepto: RESERVA_SIN_NOMBRE.retirado, valor: 10000, tipo: 'Ingreso', cuentaId: 'mp', externalId: ext('2') });
    expect(reservasSinElegir([antes, m], cuentas)[0].sugerida?.id).toBe('t');
  });

  it('el concepto usa el nombre corto de la reserva, como el resumen de Mercado Pago', () => {
    const m = mov({ concepto: RESERVA_SIN_NOMBRE.reservado, valor: -21000, tipo: 'Egreso', cuentaId: 'mp' });
    expect(aTransferenciaDeReserva(m, mp, cta({ id: 'g2', nombre: 'MP- Reserva - Gastos' })).concepto).toBe('Dinero reservado Gastos');
  });
});
