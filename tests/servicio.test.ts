import { describe, expect, it } from 'vitest';
import { servicioConectado } from '../src/servicio';

const e = (o: Partial<{ conectado: number; desconectado: number; vivo: boolean }>) => ({ conectado: 0, desconectado: 0, vista: 0, vistaPaquete: '', vistas: 0, ...o });

describe('servicioConectado', () => {
  it('sin datos (APK viejo) se asume conectado', () => expect(servicioConectado(null)).toBe(true));
  it('vivo false: Android lo mató aunque las marcas digan conectado', () => expect(servicioConectado(e({ conectado: 10, vivo: false }))).toBe(false));
  it('vivo true y conectado después de desconectado', () => expect(servicioConectado(e({ conectado: 10, desconectado: 5, vivo: true }))).toBe(true));
  it('sin campo vivo se usan las marcas', () => expect(servicioConectado(e({ conectado: 10, desconectado: 5 }))).toBe(true));
  it('desconectado después de conectado', () => expect(servicioConectado(e({ conectado: 5, desconectado: 10, vivo: true }))).toBe(false));
  it('nunca conectó', () => expect(servicioConectado(e({ vivo: true }))).toBe(false));
});
