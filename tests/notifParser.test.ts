import { describe, expect, it } from 'vitest';
import { interpretar } from '../src/notifParser';

describe('interpretar', () => {
  it('"Te transferiste" de Naranja X es plata que entró (no un pago)', () => {
    expect(interpretar('Naranja X', 'Te transferiste $ 10.000 🤑', 'Ya tenés el dinero disponible en tu cuenta.'))
      .toEqual({ valor: 10000, moneda: 'ARS', concepto: 'Ingreso de dinero · Naranja X', propia: true });
  });

  it('"Ingresaste" de Mercado Pago es un ingreso', () => {
    expect(interpretar('Mercado Pago', 'Tu dinero ya está disponible', 'Ingresaste $ 20.000 y ya están generando rendimientos en tu cuenta'))
      .toEqual({ valor: 20000, moneda: 'ARS', concepto: 'Ingreso de dinero · Mercado Pago', propia: true });
  });

  it('"Transferiste" sin "te" sigue siendo un egreso', () => {
    expect(interpretar('Mercado Pago', 'Transferencia', 'Transferiste $ 1.500,50 a Juan Pérez')).toEqual({ valor: -1500.5, moneda: 'ARS', concepto: 'Juan Pérez' });
  });

  it('"Le transferiste" a una persona es un egreso con su nombre', () => {
    expect(interpretar('Mercado Pago', 'Transferencia enviada', 'Le transferiste $ 100 a Patricia')).toEqual({ valor: -100, moneda: 'ARS', concepto: 'Patricia' });
  });

  it('"Hiciste un pago a X de $Y" toma el comercio aunque el importe vaya al final', () => {
    expect(interpretar('Naranja X', 'Pago realizado', "Hiciste un pago a McDonald's de $ 17.000")).toEqual({ valor: -17000, moneda: 'ARS', concepto: "McDonald's" });
  });

  it('un cobro de otra persona', () => {
    expect(interpretar('Ualá', 'Recibiste dinero', 'Recibiste $ 2.000 de Ana Gómez')).toEqual({ valor: 2000, moneda: 'ARS', concepto: 'Cobro de Ana Gómez' });
  });

  it('promociones sin verbo de pago se ignoran', () => {
    expect(interpretar('Naranja X', 'Aprovechá', 'Hasta $ 5.000 de reintegro este finde')).toBeNull();
  });
});
