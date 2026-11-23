import { describe, expect, it } from 'vitest';
import { type Cuenta, cuentasParaIA, esCuentaReserva } from '../src/proveedores';
import { paraGastar } from '../src/proyeccion';

const cta = (o: Partial<Cuenta>): Cuenta => ({ id: 'x', nombre: 'Cuenta', proveedorId: null, tipo: 'wallet', moneda: 'ARS', saldoInicial: 0, activa: true, ...o });

describe('cuentas de reserva', () => {
  it('sin marca decide por el nombre', () => {
    expect(esCuentaReserva(cta({ nombre: 'MP - Reserva - Gastos' }))).toBe(true);
    expect(esCuentaReserva(cta({ nombre: 'Mercado pago' }))).toBe(false);
  });

  it('la marca manda sobre el nombre', () => {
    expect(esCuentaReserva(cta({ nombre: 'Colchón', esReserva: true }))).toBe(true);
    expect(esCuentaReserva(cta({ nombre: 'Reserva vieja', esReserva: false }))).toBe(false);
  });

  it('una reserva marcada no es plata para gastar', () => {
    expect(paraGastar(cta({ nombre: 'Colchón', esReserva: true }))).toBe(false);
    expect(paraGastar(cta({ nombre: 'Reserva vieja', esReserva: false }))).toBe(true);
  });

  it('la IA recibe si la cuenta es de Mercado Pago y si es reserva', () => {
    const r = cuentasParaIA([
      cta({ nombre: 'Mercado pago', proveedorId: 'mercadopago' }),
      cta({ nombre: 'MP - Reserva - Transporte' }),
      cta({ nombre: 'Naranja X' }),
      cta({ nombre: 'Archivada', activa: false }),
    ]);
    expect(r).toEqual([
      { nombre: 'Mercado pago', tipo: 'wallet', mercadopago: true, reserva: false },
      { nombre: 'MP - Reserva - Transporte', tipo: 'wallet', mercadopago: true, reserva: true },
      { nombre: 'Naranja X', tipo: 'wallet', mercadopago: false, reserva: false },
    ]);
  });
});
