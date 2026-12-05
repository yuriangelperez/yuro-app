import { describe, expect, it } from 'vitest';
import { aTransferencia, origenesPosibles, pendientesDe } from '../src/entrantes';
import type { Cuenta } from '../src/proveedores';
import { mov } from './ayudas';

const cuenta = (o: Partial<Cuenta>): Cuenta => ({ id: 'x', nombre: 'X', proveedorId: null, tipo: 'wallet', moneda: 'ARS', saldoInicial: 0, activa: true, ...o });
const nx = cuenta({ id: 'nx', nombre: 'Naranja X' });
const mp = cuenta({ id: 'mp', nombre: 'Mercado Pago' });
const usd = cuenta({ id: 'usd', nombre: 'Dólares', moneda: 'USD' });
const vieja = cuenta({ id: 'v', nombre: 'Vieja', activa: false });

describe('entrantes', () => {
  const ingreso = mov({ id: 'm1', tipo: 'Ingreso', valor: 10000, valorArs: 10000, metodo: 'Naranja X', cuentaId: 'nx', concepto: 'Ingreso de dinero · Naranja X', origen: 'notificacion' });

  it('pasa a ser una Transferencia origen → destino, positiva y sin categoría', () => {
    const t = aTransferencia({ ...ingreso, categoria: 'Sueldo' }, mp, nx);
    expect(t).toMatchObject({ id: 'm1', tipo: 'Transferencia', valor: 10000, valorArs: 10000, cuentaId: 'mp', cuentaDestinoId: 'nx', metodo: 'Mercado Pago', categoria: '', concepto: 'Transferencia Mercado Pago → Naranja X' });
  });

  it('sin cuenta destino conocida usa el nombre de la app', () => {
    const t = aTransferencia({ ...ingreso, cuentaId: null }, mp);
    expect(t.concepto).toBe('Transferencia Mercado Pago → Naranja X');
    expect(t.cuentaDestinoId).toBeNull();
  });

  it('el origen puede ser cualquier cuenta activa de la misma moneda, menos la que recibió', () => {
    expect(origenesPosibles(ingreso, [nx, mp, usd, vieja]).map((c) => c.id)).toEqual(['mp']);
  });

  it('solo quedan pendientes los que siguen siendo un ingreso', () => {
    const e = (movId: string) => ({ movId, app: 'Naranja X', valor: 10000, moneda: 'ARS' as const, fecha: '2026-12-05' });
    const yaTransf = mov({ id: 'm2', tipo: 'Transferencia', valor: 5000 });
    expect(pendientesDe([e('m1'), e('m2'), e('borrado')], [ingreso, yaTransf]).map((x) => x.m.id)).toEqual(['m1']);
  });
});
