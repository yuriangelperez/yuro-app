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

  it('descarta frases genéricas y toma el comercio antes del importe, sin el agregador', () => {
    expect(interpretar('Naranja X', 'Naranja X', 'Pagaste con tu tarjeta de débito. Podés ver el detalle de tu pago a PedidosYa*KFC Tom por $20.830 en los movimientos de la app'))
      .toEqual({ valor: -20830, moneda: 'ARS', concepto: 'KFC Tom', pista: 'pedidosya' });
  });

  it('agregadores con "*" y comercios simples', () => {
    expect(interpretar('Mercado Pago', 'Pago', 'Pagaste $ 5.000 en Rappi*Mostaza')?.concepto).toBe('Mostaza');
    expect(interpretar('Mercado Pago', 'Pago', 'Compraste en MERPAGO*KIOSCO por $1.200')).toMatchObject({ concepto: 'KIOSCO', pista: 'merpago' });
    expect(interpretar('Ualá', 'Consumo', 'Consumo de $ 3.500 en Starbucks con tu tarjeta')).toEqual({ valor: -3500, moneda: 'ARS', concepto: 'Starbucks' });
    expect(interpretar('Ualá', 'Pago', 'Pagaste $ 900 a PAYU*AR UBER')).toMatchObject({ concepto: 'UBER', pista: 'payu' });
  });

  it('sin comercio reconocible queda "Pago · app"', () => {
    expect(interpretar('Brubank', 'Pago', 'Hiciste un pago de $ 2.000. Mirá el detalle en tu cuenta')).toEqual({ valor: -2000, moneda: 'ARS', concepto: 'Pago · Brubank' });
  });

  it('promociones sin verbo de pago se ignoran', () => {
    expect(interpretar('Naranja X', 'Aprovechá', 'Hasta $ 5.000 de reintegro este finde')).toBeNull();
  });

  it('Google Wallet: el título es el comercio y el texto trae importe y tarjeta', () => {
    expect(interpretar('Google Wallet', 'Café Martínez', '$ 2.500,00 con Visa ••1234')).toEqual({ valor: -2500, moneda: 'ARS', concepto: 'Café Martínez' });
    expect(interpretar('Wallet', 'KFC', 'ARS 20.830,00 · Mastercard •••• 5678')).toEqual({ valor: -20830, moneda: 'ARS', concepto: 'KFC' });
  });

  it('Google Wallet: "Pagaste $X en Comercio" y avisos que no son pagos', () => {
    expect(interpretar('Google Wallet', 'Google Wallet', 'Pagaste $ 1.000 en Kiosco')).toEqual({ valor: -1000, moneda: 'ARS', concepto: 'Kiosco' });
    expect(interpretar('Google Wallet', 'Tu tarjeta está lista para usar', 'Visa ••1234')).toBeNull();
    expect(interpretar('Google Wallet', 'Agregaste una tarjeta', 'Mastercard ••5678')).toBeNull();
  });
});
