import { describe, expect, it } from 'vitest';
import { sugerirCategoria } from '../src/reglas';
import { mov } from './ayudas';

describe('sugerirCategoria', () => {
  it('usa primero una regla', () => {
    const m = mov({ concepto: 'UBER *TRIP' });
    expect(sugerirCategoria(m, [{ id: 'r', patron: 'uber', categoria: 'Transporte', categoria2: '' }], [mov({ concepto: 'UBER *TRIP', categoria: 'Extra' })])).toBe('Transporte');
  });
  it('sin regla, la categoría más usada con el mismo concepto y tipo', () => {
    const m = mov({ concepto: 'Rendimientos', tipo: 'Ingreso', valor: 12 });
    const hist = [
      mov({ concepto: 'rendimientos', tipo: 'Ingreso', categoria: 'Ahorro' }),
      mov({ concepto: 'Rendimientos', tipo: 'Ingreso', categoria: 'Ahorro' }),
      mov({ concepto: 'Rendimientos', tipo: 'Ingreso', categoria: 'Extra' }),
      mov({ concepto: 'Rendimientos', tipo: 'Egreso', categoria: 'Comida' }), // otro tipo: no cuenta
    ];
    expect(sugerirCategoria(m, [], hist)).toBe('Ahorro');
  });
  it('sin pistas devuelve null', () => {
    expect(sugerirCategoria(mov({ concepto: 'Algo nuevo' }), [], [mov({ concepto: 'Otra cosa', categoria: 'Comida' })])).toBeNull();
  });
});
