import { describe, expect, it } from 'vitest';
import { buscarDuplicados } from '../src/dedupe';
import { comparablesConAviso, detectarTransferencias, transferenciaQueCubre, unirPropias } from '../src/transferencias';
import { mov } from './ayudas';

const ingreso = (o = {}) => mov({ tipo: 'Ingreso', valor: 200000, cuentaId: 'B', hora: '14:00', origen: 'notificacion', ...o });
const egreso = (o = {}) => mov({ tipo: 'Egreso', valor: -200000, cuentaId: 'A', hora: '14:01', origen: 'notificacion', ...o });
const ninguna = new Set<string>();

describe('transferencias entre cuentas propias', () => {
  it('empareja gasto e ingreso iguales en cuentas distintas', () => expect(detectarTransferencias([egreso(), ingreso()], ninguna)).toHaveLength(1));
  it('la misma cuenta no es transferencia', () => expect(detectarTransferencias([egreso({ cuentaId: 'B' }), ingreso()], ninguna)).toHaveLength(0));
  it('3 horas de diferencia no', () => expect(detectarTransferencias([egreso({ hora: '17:30' }), ingreso()], ninguna)).toHaveLength(0));
  it('importes distintos más allá de la comisión no', () => expect(detectarTransferencias([egreso({ valor: -250000 }), ingreso()], ninguna)).toHaveLength(0));
  it('detecta la comisión cuando llega un poco menos', () => {
    const [p] = detectarTransferencias([egreso({ valor: -200500 }), ingreso()], ninguna);
    expect(p.comision).toBe(500);
    expect(p.segura).toBe(false);
  });
  it('si llega más de lo que salió no es la misma plata', () => expect(detectarTransferencias([egreso({ valor: -199000 }), ingreso()], ninguna)).toHaveLength(0));
  it('los pares descartados no se vuelven a proponer', () => {
    const e = egreso();
    const i = ingreso();
    expect(detectarTransferencias([e, i], new Set([`${e.id}|${i.id}`]))).toHaveLength(0);
  });
  it('de notificación el mismo día e importe idéntico es casi seguro', () => expect(detectarTransferencias([egreso(), ingreso()], ninguna)[0].segura).toBe(true));
  it('prefiere el importe idéntico al que tiene comisión', () => {
    const exacto = ingreso({ id: 'exacto' });
    const conComision = ingreso({ id: 'comision', valor: 199000 });
    const [p] = detectarTransferencias([egreso(), conComision, exacto], ninguna);
    expect(p.ingreso.id).toBe('exacto');
  });
});

describe('avisos de transferencias entre mis cuentas', () => {
  // Ya cargada: Mercado Pago → Naranja X por $10.000 (se respondió "¿de qué cuenta vino?" en el aviso de Naranja X)
  const ida = mov({ id: 'ida', tipo: 'Transferencia', valor: 10000, fecha: '2026-12-05', hora: '15:12', metodo: 'Mercado Pago', cuentaId: 'mp', cuentaDestinoId: 'nx' });

  it('el aviso de la vuelta (Naranja X → MP: "Ingresaste $10.000" en MP) no se confunde con la ida', () => {
    expect(transferenciaQueCubre({ fecha: '2026-12-05', valor: 10000, moneda: 'ARS' }, ['mp'], [ida])).toBeUndefined();
  });

  it('el aviso de la plata que entró al destino sí es la misma transferencia', () => {
    expect(transferenciaQueCubre({ fecha: '2026-12-05', valor: 10000, moneda: 'ARS' }, ['nx'], [ida])?.id).toBe('ida');
  });

  it('el aviso de la plata que salió del origen también', () => {
    expect(transferenciaQueCubre({ fecha: '2026-12-05', valor: -10000, moneda: 'ARS' }, ['mp'], [ida])?.id).toBe('ida');
  });

  it('una transferencia ya reclamada por otro aviso no se usa dos veces', () => {
    expect(transferenciaQueCubre({ fecha: '2026-12-05', valor: 10000, moneda: 'ARS' }, ['nx'], [ida], new Set(['ida']))).toBeUndefined();
  });

  it('el aviso de la vuelta tampoco se descarta como duplicado de la ida (misma cuenta e importe)', () => {
    const [dup] = buscarDuplicados([{ fecha: '2026-12-05', hora: '16:00', valor: 10000, moneda: 'ARS', concepto: '', metodo: 'Mercado pago' }], comparablesConAviso([ida]));
    expect(dup).toBeNull();
  });
});

describe('unirPropias', () => {
  const pago = (o = {}) => mov({ id: 'mp', tipo: 'Egreso', valor: -1000, concepto: 'Transferencia enviada a CBU/CVU', metodo: 'Mercado pago', cuentaId: 'MP', hora: '10:00', origen: 'mercadopago', ...o });
  const aviso = (o = {}) => mov({ id: 'nx', tipo: 'Ingreso', valor: 1000, concepto: 'Ingreso de dinero · Naranja X', metodo: 'Naranja X', cuentaId: 'NX', hora: '10:30', origen: 'notificacion', ...o });
  const entrante = (m: { id: string; valor: number; moneda: 'ARS' | 'USD' | 'USDT'; fecha: string }) => [{ movId: m.id, app: 'Naranja X', valor: m.valor, moneda: m.moneda, fecha: m.fecha }];

  it('une el egreso de Mercado Pago con el aviso del banco destino', () => {
    const e = pago(); const i = aviso();
    expect(unirPropias([e, i], entrante(i))).toEqual([{ egreso: e, ingreso: i }]);
  });
  it('no une si el importe es distinto', () => {
    const i = aviso();
    expect(unirPropias([pago({ valor: -900 }), i], entrante(i))).toEqual([]);
  });
  it('no une si la moneda es distinta', () => {
    const i = aviso();
    expect(unirPropias([pago({ moneda: 'USD' }), i], entrante(i))).toEqual([]);
  });
  it('no une si pasaron 3 días', () => {
    const i = aviso();
    expect(unirPropias([pago({ fecha: '2026-10-05' }), i], entrante(i))).toEqual([]);
  });
  it('no une un ingreso sin entrante pendiente', () => {
    expect(unirPropias([pago(), aviso()], [])).toEqual([]);
  });
  it('con dos egresos candidatos elige el más cercano en el tiempo', () => {
    const lejos = pago({ id: 'lejos', hora: '08:30' }); const cerca = pago({ id: 'cerca', hora: '10:20' }); const i = aviso();
    expect(unirPropias([lejos, cerca, i], entrante(i))[0].egreso.id).toBe('cerca');
  });
  it('no une un gasto común del mismo importe', () => {
    const i = aviso();
    expect(unirPropias([pago({ concepto: 'KFC' }), i], entrante(i))).toEqual([]);
  });
  it('no une si pasaron más de 120 minutos el mismo día', () => {
    const i = aviso({ hora: '14:00' });
    expect(unirPropias([pago(), i], entrante(i))).toEqual([]);
  });
  it('un egreso se usa una sola vez', () => {
    const i1 = aviso({ id: 'a' }); const i2 = aviso({ id: 'b' });
    expect(unirPropias([pago(), i1, i2], [...entrante(i1), ...entrante(i2)])).toHaveLength(1);
  });
});
