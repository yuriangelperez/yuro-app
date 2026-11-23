import { describe, expect, it } from 'vitest';
import { calcularAgenda, recurrenteOmitido } from '../src/agenda';
import { cuotasPlanificadas } from '../src/cuotas';
import type { Planificado } from '../src/planificados';
import type { Recurrente } from '../src/store';

const rec = (o: Partial<Recurrente>) => ({ id: 'r', concepto: 'Gimnasio', valor: -10000, moneda: 'ARS', tipo: 'Egreso', metodo: '', categoria: '', categoria2: '', dia: 16, desde: '2026-10', activo: true, ultimoYm: null, ...o }) as Recurrente;
const plan = (o: Partial<Planificado>) => ({ id: 'p', fecha: '2026-11-20', concepto: 'Heladera', valor: -50000, moneda: 'ARS', tipo: 'Egreso', metodo: '', cuentaId: null, categoria: '', categoria2: '', estado: 'pendiente', movimientoId: null, ...o }) as Planificado;

describe('cuotasPlanificadas', () => {
  it('lista solo los pendientes con cuotas del mes', () => {
    const ps = [plan({ id: 'a', cuotasCumplidas: 3, cuotasTotales: 12 }), plan({ id: 'b' }), plan({ id: 'c', cuotasTotales: 6, estado: 'cumplido' }), plan({ id: 'd', cuotasTotales: 6, fecha: '2026-12-01' })];
    expect(cuotasPlanificadas(ps, '2026-11').map((p) => p.id)).toEqual(['a']);
  });
});

describe('recurrente "no se cumplió"', () => {
  it('un mensual omitido ese mes no figura en la agenda', () => {
    const omitido = plan({ concepto: 'gimnasio', fecha: '2026-11-16', estado: 'cancelado' });
    expect(recurrenteOmitido(rec({}), '2026-11-01', [omitido])).toBe(true);
    expect(calcularAgenda({ mes: '2026-11', hoy: '2026-11-10', planificados: [omitido], recurrentes: [rec({})], delAnio: [] })).toHaveLength(0);
    expect(calcularAgenda({ mes: '2026-12', hoy: '2026-11-10', planificados: [omitido], recurrentes: [rec({})], delAnio: [] })).toHaveLength(1);
  });
  it('un semanal se omite solo en esa fecha', () => {
    const r = rec({ frecuencia: 'semanal', diaSemana: 1 });
    expect(recurrenteOmitido(r, '2026-11-16', [plan({ concepto: 'Gimnasio', fecha: '2026-11-16', estado: 'cancelado' })])).toBe(true);
    expect(recurrenteOmitido(r, '2026-11-23', [plan({ concepto: 'Gimnasio', fecha: '2026-11-16', estado: 'cancelado' })])).toBe(false);
  });
});
