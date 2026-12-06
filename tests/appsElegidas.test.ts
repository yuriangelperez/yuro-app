import { describe, expect, it } from 'vitest';
import { palabrasDesdeElegidas, palabrasSegun, PALABRAS_APPS, preseleccionar } from '../src/notifParser';

describe('palabrasDesdeElegidas', () => {
  it('sin elección previa (null) sigue la lista de siempre', () => {
    expect(palabrasDesdeElegidas(null, [], [])).toEqual([...PALABRAS_APPS]);
    expect(palabrasDesdeElegidas(null, ['Galicia'], ['YoY'])).toEqual(palabrasSegun(['Galicia'], ['YoY']));
  });
  it('con elección usa los paquetes y suma las propias', () => {
    expect(palabrasDesdeElegidas(['com.mercadopago.wallet', 'ar.com.naranjax'], ['Galicia'], ['YoY'])).toEqual(['com.mercadopago.wallet', 'ar.com.naranjax', 'yoy']);
  });
  it('una elección vacía no escucha nada (salvo las propias) y no repite', () => {
    expect(palabrasDesdeElegidas([], [], [])).toEqual([]);
    expect(palabrasDesdeElegidas(['a.b', 'a.b'], [], ['a.b'])).toEqual(['a.b']);
  });
});

describe('preseleccionar', () => {
  const instaladas = [
    { paquete: 'com.mercadopago.wallet', nombre: 'Mercado Pago' },
    { paquete: 'com.nx.naranjax', nombre: 'Naranja X' },
    { paquete: 'com.google.android.apps.walletnfcrel', nombre: 'Billetera' },
    { paquete: 'com.whatsapp', nombre: 'WhatsApp' },
    { paquete: 'com.macrodroid.app', nombre: 'MacroDroid' },
    { paquete: 'ar.com.bancogalicia', nombre: 'Banco' },
    { paquete: 'com.instagram.android', nombre: 'Instagram' },
  ];
  const r = preseleccionar(instaladas, PALABRAS_APPS);
  it('marca por paquete, por nombre y Google Wallet', () => {
    expect(r).toContain('com.mercadopago.wallet');
    expect(r).toContain('com.nx.naranjax');
    expect(r).toContain('com.google.android.apps.walletnfcrel');
    expect(r).toContain('ar.com.bancogalicia');
  });
  it('ignora apps sin relación, también las que solo contienen una palabra corta', () => {
    expect(r).not.toContain('com.whatsapp');
    expect(r).not.toContain('com.instagram.android');
    expect(r).not.toContain('com.macrodroid.app');
  });
});
