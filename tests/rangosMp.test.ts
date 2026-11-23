import { describe, expect, it } from 'vitest';
import { mesAnterior, rangoMes, validarRango } from '../src/rangosMp';

describe('rangos de Mercado Pago', () => {
  it('el mes actual llega hasta hoy', () => {
    expect(rangoMes('2026-11', '2026-11-22')).toEqual({ desde: '2026-11-01', hasta: '2026-11-22' });
  });

  it('un mes pasado va completo', () => {
    expect(rangoMes('2026-10', '2026-11-22')).toEqual({ desde: '2026-10-01', hasta: '2026-10-31' });
    expect(rangoMes('2024-02', '2026-11-22')).toEqual({ desde: '2024-02-01', hasta: '2024-02-29' });
  });

  it('mes anterior cruza el año', () => {
    expect(mesAnterior('2026-11')).toBe('2026-10');
    expect(mesAnterior('2026-01')).toBe('2025-12');
  });

  it('valida el rango elegido', () => {
    expect(validarRango('2026-11-01', '2026-11-10', '2026-11-22')).toBeNull();
    expect(validarRango('2026-11-10', '2026-11-10', '2026-11-22')).toBeNull();
    expect(validarRango('2026-11-10', '2026-11-01', '2026-11-22')).toMatch(/posterior/);
    expect(validarRango('2026-12-01', '2026-12-05', '2026-11-22')).toMatch(/futura/);
    expect(validarRango('', '2026-11-05', '2026-11-22')).toMatch(/dos fechas/);
  });
});
