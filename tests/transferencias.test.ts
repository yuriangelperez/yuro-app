import { describe, expect, it } from 'vitest';
import { buscarDuplicados } from '../src/dedupe';
import { comparablesConAviso, detectarTransferencias, transferenciaQueCubre } from '../src/transferencias';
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
