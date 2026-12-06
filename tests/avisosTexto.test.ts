import { describe, expect, it } from 'vitest';
import { agregarAviso, moverAvisoEn, recortarAvisos } from '../src/avisosTexto';

const av = (t: number, texto = 'Te transferiste $ 1.000') => ({ t, app: 'Naranja X', texto });

describe('avisosTexto', () => {
  it('agrega un aviso bajo el id del movimiento sin tocar el mapa original', () => {
    const base = {};
    const r = agregarAviso(base, 'a', av(1));
    expect(r.a.texto).toBe('Te transferiste $ 1.000');
    expect(base).toEqual({});
  });

  it('corta el texto en 600 caracteres', () => {
    expect(agregarAviso({}, 'a', av(1, 'x'.repeat(900))).a.texto).toHaveLength(600);
  });

  it('mover deja el aviso bajo el id nuevo y quita el viejo', () => {
    const r = moverAvisoEn({ a: av(1) }, 'a', 'b');
    expect(r).toEqual({ b: av(1) });
  });

  it('si el destino ya tiene aviso, se queda el del destino', () => {
    const r = moverAvisoEn({ a: av(1, 'viejo'), b: av(2, 'propio') }, 'a', 'b');
    expect(r).toEqual({ b: av(2, 'propio') });
  });

  it('mover algo que no existe no cambia nada', () => {
    const mapa = { a: av(1) };
    expect(moverAvisoEn(mapa, 'x', 'b')).toBe(mapa);
  });

  it('recortar conserva los más nuevos', () => {
    const mapa = { a: av(1), b: av(3), c: av(2) };
    expect(Object.keys(recortarAvisos(mapa, 2)).sort()).toEqual(['b', 'c']);
  });

  it('recortar con menos que el máximo no saca nada', () => {
    expect(Object.keys(recortarAvisos({ a: av(1) }))).toEqual(['a']);
  });
});
