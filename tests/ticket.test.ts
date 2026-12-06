import { describe, expect, it } from 'vitest';
import { aParametrosNuevo, validarDatosTicket } from '../src/ticket';

const hoy = '2026-12-05';
const listas = { categorias: ['Comida', 'Transporte'], cuentas: ['Mercado Pago', 'Naranja X'] };
const base = { monto: 3500, moneda: 'ARS', fecha: '2026-12-04', hora: '13:45', concepto: 'Verdulería Don Pepe', metodo: 'Mercado Pago', categoria: 'Comida', tipo: 'Egreso', cuenta_destino: '', confianza: 'alta' };

describe('aParametrosNuevo', () => {
  it('egreso válido: arma los parámetros en texto y marca desdeFoto', () => {
    expect(aParametrosNuevo(base, hoy, listas)).toEqual({ monto: '3500', moneda: 'ARS', tipo: 'Egreso', desdeFoto: '1', concepto: 'Verdulería Don Pepe', fecha: '2026-12-04', hora: '13:45', metodo: 'Mercado Pago', categoria: 'Comida' });
  });
  it('monto 0, negativo o no numérico se rechaza', () => {
    for (const monto of [0, -10, 'abc', null, NaN]) expect(aParametrosNuevo({ ...base, monto }, hoy, listas)).toBeNull();
  });
  it('fecha futura se borra; una inválida también', () => {
    expect(aParametrosNuevo({ ...base, fecha: '2026-12-06' }, hoy, listas)!.fecha).toBeUndefined();
    expect(aParametrosNuevo({ ...base, fecha: '2026-02-31' }, hoy, listas)!.fecha).toBeUndefined();
    expect(aParametrosNuevo({ ...base, fecha: hoy }, hoy, listas)!.fecha).toBe(hoy);
  });
  it('categoría fuera de la lista se borra (y coincide sin importar mayúsculas)', () => {
    expect(aParametrosNuevo({ ...base, categoria: 'Inventada' }, hoy, listas)!.categoria).toBeUndefined();
    expect(aParametrosNuevo({ ...base, categoria: 'comida' }, hoy, listas)!.categoria).toBe('Comida');
  });
  it('Transferencia sin cuentas válidas pasa a Egreso', () => {
    expect(aParametrosNuevo({ ...base, tipo: 'Transferencia', cuenta_destino: '' }, hoy, listas)!.tipo).toBe('Egreso');
    expect(aParametrosNuevo({ ...base, tipo: 'Transferencia', cuenta_destino: 'Otra' }, hoy, listas)!.tipo).toBe('Egreso');
    expect(aParametrosNuevo({ ...base, tipo: 'Transferencia', cuenta_destino: 'Mercado Pago' }, hoy, listas)!.tipo).toBe('Egreso'); // misma cuenta
  });
  it('Transferencia entre dos cuentas propias se conserva y no lleva categoría', () => {
    const p = aParametrosNuevo({ ...base, tipo: 'Transferencia', cuenta_destino: 'Naranja X' }, hoy, listas)!;
    expect(p.tipo).toBe('Transferencia');
    expect(p.cuentaDestino).toBe('Naranja X');
    expect(p.categoria).toBeUndefined();
  });
  it('redondea a centavos y usa coma decimal', () => {
    expect(aParametrosNuevo({ ...base, monto: 1234.567 }, hoy, listas)!.monto).toBe('1234,57');
    expect(aParametrosNuevo({ ...base, monto: 0.1 + 0.2 }, hoy, listas)!.monto).toBe('0,3');
  });
  it('conserva USD y USDT; una moneda desconocida cae a ARS', () => {
    expect(aParametrosNuevo({ ...base, moneda: 'USD' }, hoy, listas)!.moneda).toBe('USD');
    expect(aParametrosNuevo({ ...base, moneda: 'USDT' }, hoy, listas)!.moneda).toBe('USDT');
    expect(aParametrosNuevo({ ...base, moneda: 'EUR' }, hoy, listas)!.moneda).toBe('ARS');
  });
  it('hora inválida se borra y el método fuera de las cuentas también', () => {
    const p = aParametrosNuevo({ ...base, hora: '25:00', metodo: 'Tarjeta fantasma' }, hoy, listas)!;
    expect(p.hora).toBeUndefined();
    expect(p.metodo).toBeUndefined();
  });
});

describe('validarDatosTicket', () => {
  it('algo que no es un objeto se rechaza', () => {
    expect(validarDatosTicket(null, hoy, listas)).toBeNull();
    expect(validarDatosTicket('x', hoy, listas)).toBeNull();
  });
  it('confianza desconocida baja a "baja" y el concepto se acota a 40', () => {
    const d = validarDatosTicket({ ...base, confianza: 'segura', concepto: 'x'.repeat(80) }, hoy, listas)!;
    expect(d.confianza).toBe('baja');
    expect(d.concepto).toHaveLength(40);
  });
});
