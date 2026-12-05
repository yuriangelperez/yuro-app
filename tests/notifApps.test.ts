import { describe, expect, it } from 'vitest';
import { APPS_AVISOS, PALABRAS_APPS, palabrasSegun, resaltarAviso } from '../src/notifParser';

describe('apps de avisos', () => {
  it('cada palabra escuchada pertenece a una app de la lista', () => {
    const agrupadas = APPS_AVISOS.flatMap((a) => a.palabras).sort();
    expect(agrupadas).toEqual([...PALABRAS_APPS].sort());
  });
  it('sin apps apagadas se escuchan todas', () => {
    expect(palabrasSegun([])).toEqual(PALABRAS_APPS);
  });
  it('apagar una app saca todas sus formas de escribirla', () => {
    const p = palabrasSegun(['Mercado Pago', 'Ualá']);
    expect(p).not.toContain('mercadopago');
    expect(p).not.toContain('mercado pago');
    expect(p).not.toContain('uala');
    expect(p).not.toContain('ualá');
    expect(p).toContain('naranja');
  });
  it('un nombre desconocido no cambia nada', () => {
    expect(palabrasSegun(['Otra'])).toEqual(PALABRAS_APPS);
  });
});

describe('resaltarAviso', () => {
  it('marca monto, comercio y tarjeta en orden', () => {
    const p = resaltarAviso('Compraste $23.410 en COTO SUC 123 con tu tarjeta terminada en 4821.', 'COTO SUC 123');
    expect(p.filter((x) => x.tipo).map((x) => [x.tipo, x.t])).toEqual([['monto', '$23.410'], ['comercio', 'COTO SUC 123'], ['tarjeta', '4821']]);
    expect(p.map((x) => x.t).join('')).toBe('Compraste $23.410 en COTO SUC 123 con tu tarjeta terminada en 4821.');
  });
  it('sin coincidencias devuelve el texto entero', () => {
    expect(resaltarAviso('Hola', 'Otro')).toEqual([{ t: 'Hola' }]);
  });
});

describe('apps propias (agregadas con "Otro")', () => {
  it('suma el nombre de la app propia en minúsculas', () => {
    expect(palabrasSegun([], ['YoY'])).toContain('yoy');
  });
  it('si la apagás, no se escucha', () => {
    expect(palabrasSegun(['YoY'], ['YoY'])).not.toContain('yoy');
  });
  it('no repite palabras ni suma vacías', () => {
    const p = palabrasSegun([], ['Lemon', '  ']);
    expect(p.filter((x) => x === 'lemon')).toHaveLength(1);
    expect(p).not.toContain('');
  });
});
