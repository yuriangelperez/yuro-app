import { describe, expect, it } from 'vitest';
import { ahorrosPorNombre, saldoDeAhorro, validarRetiro } from '../src/ahorros';
import { mov } from './ayudas';

const HOY = '2026-10-15';
const ah = (valor: number, categoria = '', o = {}) => mov({ tipo: 'Ahorro', valor, categoria, ...o });

describe('ahorrosPorNombre', () => {
  it('depósitos y retiros se compensan sin errores de centavos', () => {
    const r = ahorrosPorNombre([ah(-0.1, 'Viaje'), ah(-0.2, 'Viaje'), ah(0.1, 'Viaje')], HOY);
    expect(r).toHaveLength(1);
    expect(r[0].porMoneda.ARS).toBe(0.2);
  });
  it('separa las monedas', () => {
    const r = ahorrosPorNombre([ah(-1000, 'Viaje'), ah(-50, 'Viaje', { moneda: 'USD' })], HOY);
    expect(r[0].porMoneda).toEqual({ ARS: 1000, USD: 50, USDT: 0 });
  });
  it('ignora lo que tiene fecha futura y lo que no es ahorro', () => {
    const r = ahorrosPorNombre([ah(-500, 'Viaje'), ah(-900, 'Viaje', { fecha: '2026-11-01' }), mov({ valor: -300, categoria: 'Viaje' })], HOY);
    expect(r[0].porMoneda.ARS).toBe(500);
  });
  it("junta '' y 'Ahorro' en General", () => {
    const r = ahorrosPorNombre([ah(-100, ''), ah(-200, 'Ahorro'), ah(-50, 'Viaje')], HOY);
    expect(r.map((x) => x.nombre)).toEqual(['General', 'Viaje']);
    expect(r[0].porMoneda.ARS).toBe(300);
  });
  it('ordena por monto y usa la grafía más reciente y la última fecha', () => {
    const r = ahorrosPorNombre([ah(-100, 'viaje', { fecha: '2026-09-01' }), ah(-100, 'Viaje', { fecha: '2026-10-01' }), ah(-50, 'Emergencias')], HOY);
    expect(r.map((x) => x.nombre)).toEqual(['Viaje', 'Emergencias']);
    expect(r[0].ultimo).toBe('2026-10-01');
  });
});

describe('saldoDeAhorro y validarRetiro', () => {
  const movs = [ah(-1000, 'Viaje', { id: 'a' }), ah(300, 'Viaje', { id: 'b' }), ah(-80, 'Viaje', { moneda: 'USD' })];
  it('neto por nombre y moneda', () => {
    expect(saldoDeAhorro(movs, 'viaje', 'ARS', HOY)).toBe(700);
    expect(saldoDeAhorro(movs, 'Viaje', 'USD', HOY)).toBe(80);
    expect(saldoDeAhorro(movs, 'Otro', 'ARS', HOY)).toBe(0);
  });
  it('puede excluir el movimiento que se edita', () => {
    expect(saldoDeAhorro(movs, 'Viaje', 'ARS', HOY, 'b')).toBe(1000);
  });
  it('rechaza retiros inválidos o mayores al saldo', () => {
    expect(validarRetiro(0, 700)).not.toBeNull();
    expect(validarRetiro(-5, 700)).not.toBeNull();
    expect(validarRetiro(700.01, 700)).not.toBeNull();
    expect(validarRetiro(700, 700)).toBeNull();
    expect(validarRetiro(0.3, 0.1 + 0.2)).toBeNull();
  });
});
