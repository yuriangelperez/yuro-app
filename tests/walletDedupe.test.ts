import { describe, expect, it } from 'vitest';
import { esMismoPagoWallet } from '../src/dedupe';

const w = { fecha: '2026-10-08', hora: '12:00', valor: -2500, moneda: 'ARS' as const, metodo: 'Google Wallet' };
const banco = { ...w, metodo: 'Galicia' };

describe('esMismoPagoWallet', () => {
  it('Wallet y banco con mismo importe, día y hora cercana son el mismo pago', () => {
    expect(esMismoPagoWallet(w, { ...banco, hora: '12:05' })).toBe(true);
    expect(esMismoPagoWallet(banco, w)).toBe(true);
  });
  it('distinto importe, moneda o día no coinciden', () => {
    expect(esMismoPagoWallet(w, { ...banco, valor: -2500.01 })).toBe(false);
    expect(esMismoPagoWallet(w, { ...banco, moneda: 'USD' })).toBe(false);
    expect(esMismoPagoWallet(w, { ...banco, fecha: '2026-10-09' })).toBe(false);
  });
  it('15 minutos de diferencia no coinciden', () => {
    expect(esMismoPagoWallet(w, { ...banco, hora: '12:15' })).toBe(false);
  });
  it('dos de Wallet o dos de banco no se fusionan', () => {
    expect(esMismoPagoWallet(w, { ...w })).toBe(false);
    expect(esMismoPagoWallet(banco, { ...banco })).toBe(false);
  });
  it('sin hora alcanza con el mismo día', () => {
    expect(esMismoPagoWallet(w, { ...banco, hora: null })).toBe(true);
    expect(esMismoPagoWallet({ ...w, hora: undefined }, banco)).toBe(true);
  });
});
