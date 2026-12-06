import { describe, expect, it } from 'vitest';
import { resumenSimple } from '../src/resumenSimple';
import type { Moneda } from '../src/types';

const cero = { total: 0, ahorrado: 0 };
const mon = (o: Partial<Record<Moneda, { total: number; ahorrado: number }>>) => ({ ARS: cero, USD: cero, USDT: cero, ...o });
const res = (o: Partial<Record<Moneda, number>> = {}) => ({ ARS: 0, USD: 0, USDT: 0, ...o });
const conCot = (cot: Partial<Record<Moneda, number>>) => (v: number, m: Moneda) => (m === 'ARS' ? v : cot[m] ? Math.round(v * cot[m]! * 100) / 100 : null);

describe('resumenSimple', () => {
  it('solo pesos', () => {
    const r = resumenSimple(mon({ ARS: { total: 1000, ahorrado: 200 } }), res(), conCot({}));
    expect(r).toEqual({ disponible: 800, total: 1000, apartado: 200, monedas: [{ moneda: 'ARS', disponible: 800 }], sinCotizacion: [] });
  });
  it('pesos y dólares con cotización', () => {
    const r = resumenSimple(mon({ ARS: { total: 1000, ahorrado: 0 }, USD: { total: 10, ahorrado: 2 } }), res(), conCot({ USD: 1000 }));
    expect(r.total).toBe(11000);
    expect(r.apartado).toBe(2000);
    expect(r.disponible).toBe(9000);
    expect(r.monedas).toEqual([{ moneda: 'ARS', disponible: 1000 }, { moneda: 'USD', disponible: 8 }]);
  });
  it('sin cotización se excluye y se lista', () => {
    const r = resumenSimple(mon({ ARS: { total: 500, ahorrado: 0 }, USDT: { total: 100, ahorrado: 0 } }), res(), conCot({}));
    expect(r.total).toBe(500);
    expect(r.disponible).toBe(500);
    expect(r.sinCotizacion).toEqual(['USDT']);
    expect(r.monedas).toContainEqual({ moneda: 'USDT', disponible: 100 });
  });
  it('las reservas restan de lo disponible y suman a lo apartado', () => {
    const r = resumenSimple(mon({ ARS: { total: 1000, ahorrado: 100 } }), res({ ARS: 300 }), conCot({}));
    expect(r.apartado).toBe(400);
    expect(r.disponible).toBe(600);
    expect(r.total).toBe(1000);
  });
  it('redondea a centavos', () => {
    const r = resumenSimple(mon({ ARS: { total: 0.3, ahorrado: 0.1 + 0.2 } }), res(), conCot({}));
    expect(r.apartado).toBe(0.3);
    expect(r.disponible).toBe(0);
    const q = resumenSimple(mon({ ARS: { total: 0.1 + 0.2, ahorrado: 0 } }), res(), conCot({}));
    expect(q.total).toBe(0.3);
  });
  it('lo disponible negativo se lleva a 0', () => {
    const r = resumenSimple(mon({ ARS: { total: 100, ahorrado: 500 } }), res(), conCot({}));
    expect(r.disponible).toBe(0);
    expect(r.apartado).toBe(500);
  });
});
