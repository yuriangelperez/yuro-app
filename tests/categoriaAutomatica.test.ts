import { describe, expect, it } from 'vitest';
import { autoCategorizables, categoriaAutomatica } from '../src/reglas';
import { mov } from './ayudas';

const cats = ['Comida', 'Transporte', 'Suscripción', 'Extra'];
const egreso = (concepto: string, pista?: string) => ({ concepto, tipo: 'Egreso' as const, pista });

describe('categoriaAutomatica', () => {
  it('la regla gana al historial y al diccionario', () => {
    const reglas = [{ id: 'r', patron: 'kfc', categoria: 'Extra', categoria2: '' }];
    expect(categoriaAutomatica(egreso('KFC Tom'), reglas, [mov({ concepto: 'KFC Tom', categoria: 'Transporte' })], cats)).toBe('Extra');
  });
  it('el historial gana al diccionario y reconoce el mismo comercio en otra sucursal', () => {
    const hist = [mov({ concepto: 'KFC Tom', categoria: 'Extra' })];
    expect(categoriaAutomatica(egreso('KFC Palermo'), [], hist, cats)).toBe('Extra');
  });
  it('diccionario por concepto y por pista', () => {
    expect(categoriaAutomatica(egreso('KFC Tom'), [], [], cats)).toBe('Comida');
    expect(categoriaAutomatica(egreso('Local desconocido', 'pedidosya'), [], [], cats)).toBe('Comida');
    expect(categoriaAutomatica(egreso('Netflix.com'), [], [], cats)).toBe('Suscripción');
  });
  it('sin esa categoría no sugiere', () => {
    expect(categoriaAutomatica(egreso('KFC Tom'), [], [], ['Extra'])).toBeNull();
  });
  it('un ingreso nunca usa el diccionario', () => {
    expect(categoriaAutomatica({ concepto: 'Cobro de Uber', tipo: 'Ingreso' }, [], [], cats)).toBeNull();
  });
  it('no confunde "dia" con "Medialunas"', () => {
    expect(categoriaAutomatica(egreso('Medialunas'), [], [], cats)).toBeNull();
    expect(categoriaAutomatica(egreso('Dia Supermercado'), [], [], cats)).toBe('Comida');
  });
  it('las frases genéricas no sirven de clave del historial', () => {
    expect(categoriaAutomatica(egreso('Pago · Brubank'), [], [mov({ concepto: 'Pago · Naranja X', categoria: 'Extra' })], cats)).toBeNull();
  });
});

describe('autoCategorizables', () => {
  const reglas = [{ id: 'r', patron: 'sube', categoria: 'Transporte', categoria2: '' }];
  const base = { fecha: '2026-10-01', categoria: '' };
  it('los automáticos usan el diccionario; los manuales solo las reglas', () => {
    const lista = [
      mov({ ...base, id: 'a', concepto: 'KFC Tom', origen: 'notificacion' }),
      mov({ ...base, id: 'b', concepto: 'KFC Tom', origen: 'manual' }),
      mov({ ...base, id: 'c', concepto: 'Carga SUBE', origen: 'manual' }),
      mov({ ...base, id: 'd', concepto: 'KFC Tom', origen: 'notificacion', fecha: '2026-09-01' }), // fuera de la ventana
    ];
    const r = autoCategorizables(lista, reglas, cats, '2026-09-15', '2026-10-08');
    expect(r.map((x) => [x.m.id, x.categoria])).toEqual([['a', 'Comida'], ['c', 'Transporte']]);
  });
});
