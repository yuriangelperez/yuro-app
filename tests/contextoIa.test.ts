import { describe, expect, it } from 'vitest';
import { contextoUsuario, separarConocidos } from '../src/contextoIa';
import { claveComercio, type Regla } from '../src/reglas';
import { mov } from './ayudas';

const HOY = '2026-12-05';
const h = (concepto: string, categoria: string, o = {}) => mov({ concepto, categoria, fecha: '2026-11-20', ...o });

describe('claveComercio', () => {
  it('toma la primera palabra y salta las genéricas', () => {
    expect(claveComercio('KFC Tom')).toBe('kfc');
    expect(claveComercio('Pago · Netflix')).toBe('');
    expect(claveComercio('')).toBe('');
  });
});

describe('contextoUsuario', () => {
  it('agrupa sucursales del mismo comercio y usa la categoría más usada', () => {
    const r = contextoUsuario([h('KFC Tom', 'Comida'), h('KFC Palermo', 'Comida'), h('KFC Centro', 'Salidas')], HOY);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ categoria: 'Comida', veces: 3 });
  });

  it('usa la mediana del monto con centavos y la hora más frecuente', () => {
    const r = contextoUsuario([
      h('Uber trip', 'Transporte', { valor: -1000.5, hora: '08:10' }), h('Uber trip', 'Transporte', { valor: -2000.25, hora: '08:50' }),
      h('Uber trip', 'Transporte', { valor: -9000, hora: '22:00' }), h('Uber trip', 'Transporte', { valor: -1500.33, hora: '08:05' }),
    ], HOY);
    expect(r[0].monto).toBe(1750.29); // mediana de 1000.5, 1500.33, 2000.25, 9000
    expect(r[0].hora).toBe('08:00');
  });

  it('sin hora no devuelve hora', () => {
    expect(contextoUsuario([h('Spotify', 'Suscripción')], HOY)[0].hora).toBeUndefined();
  });

  it('solo mira los últimos 180 días y ignora lo que no es ingreso/egreso o no tiene categoría', () => {
    const r = contextoUsuario([
      h('Viejo', 'Comida', { fecha: '2026-05-01' }), h('Futuro', 'Comida', { fecha: '2026-12-20' }), h('Ahorro x', 'Comida', { tipo: 'Ahorro' }),
      h('Sin cat', ''), h('Reciente', 'Comida', { fecha: '2026-06-09' }),
    ], HOY);
    expect(r.map((x) => x.comercio)).toEqual(['Reciente']);
  });

  it('salta los genéricos "Pago · X"', () => {
    expect(contextoUsuario([h('Pago · Netflix', 'Suscripción')], HOY)).toEqual([]);
  });

  it('ordena por veces, corta en max y acota el comercio a 40 caracteres', () => {
    const largo = 'Zeta ' + 'x'.repeat(60);
    const r = contextoUsuario([h('Alfa uno', 'A'), h('Beta uno', 'B'), h('Beta dos', 'B'), h(largo, 'Z')], HOY, 2);
    expect(r.map((x) => x.categoria)).toEqual(['B', 'A']);
    expect(contextoUsuario([h(largo, 'Z')], HOY)[0].comercio).toHaveLength(40);
  });

  it('el comercio es el concepto más reciente del grupo', () => {
    const r = contextoUsuario([h('KFC Tom', 'Comida', { fecha: '2026-11-01' }), h('KFC Palermo', 'Comida', { fecha: '2026-11-25' })], HOY);
    expect(r[0].comercio).toBe('KFC Palermo');
  });
});

describe('separarConocidos', () => {
  const reglas: Regla[] = [{ id: '1', patron: 'farmacity', categoria: 'Salud', categoria2: '' }];

  it('una regla del usuario lo vuelve conocido', () => {
    const m = mov({ concepto: 'Farmacity 123' });
    const r = separarConocidos([m], reglas, [], []);
    expect(r.conocidos).toEqual([{ id: m.id, categoria: 'Salud', porRegla: true }]);
    expect(r.resto).toEqual([]);
  });

  it('el historial propio del mismo comercio lo vuelve conocido', () => {
    const m = mov({ concepto: 'KFC Tom' });
    const r = separarConocidos([m], [], [h('KFC Palermo', 'Comida'), h('KFC Centro', 'Comida'), h('KFC X', 'Salidas')], []);
    expect(r.conocidos).toMatchObject([{ id: m.id, categoria: 'Comida', porRegla: false }]);
  });

  it('no mezcla tipos en el historial', () => {
    const m = mov({ concepto: 'KFC Tom', tipo: 'Ingreso', valor: 100 });
    expect(separarConocidos([m], [], [h('KFC Palermo', 'Comida')], []).resto).toEqual([m]);
  });

  it('el diccionario de comercios conocidos NO cuenta', () => {
    const m = mov({ concepto: 'Netflix' });
    const r = separarConocidos([m], [], [], ['Suscripción']);
    expect(r.conocidos).toEqual([]);
    expect(r.resto).toEqual([m]);
  });

  it('sin datos todo queda en resto', () => {
    const ms = [mov({ concepto: 'Algo raro' }), mov({ concepto: 'Pago · Otro' })];
    expect(separarConocidos(ms, [], [], []).resto).toEqual(ms);
  });
});
