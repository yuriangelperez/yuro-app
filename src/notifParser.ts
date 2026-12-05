import type { Moneda } from './types';
import { parseMonto } from './util';

// Traduce el texto de una notificación bancaria a un movimiento. Los textos reales de cada app cambian con el tiempo:
// por eso las reglas son genéricas (verbos + importe) y lo que no se entiende queda a la vista en Ajustes.

export type Interpretada = { valor: number; moneda: Moneda; concepto: string; propia?: true }; // propia: plata que entró desde otra cuenta tuya

const EGRESO = /(?<![a-záéíóúñ])(hiciste un pago|realizaste un pago|pagaste|enviaste|transferiste|compraste|retiraste|extrajiste|pagamos|debitamos|se debit[oó]|d[eé]bito|consumo|compra|pago realizado|pago enviado|transferencia enviada|transferencia realizada|extracci[oó]n)(?![a-záéíóúñ])/i;
const INGRESO = /(?<![a-záéíóúñ])(recibiste|te pagaron|te enviaron|te envi[oó]|te transfirieron|te transfiri[oó]|te depositaron|te mandaron|te mand[oó]|te pag[oó]|te transferiste|ingresaste|cobraste|acreditamos|se acredit[oó]|acreditaci[oó]n|dep[oó]sito recibido|ingres[oó]|transferencia recibida|pago recibido|cobro)(?![a-záéíóúñ])/i; // \b no sirve con acentos ("acreditó")
const IMPORTE = /(US\$|U\$S|USD|u\$s|ARS|\$)\s*([\d]+(?:[.,]\d+)*)/i;

const limpiar = (t: string) => t.replace(/\s+/g, ' ').replace(/[.:,;\s]+$/, '').trim();

export function interpretar(app: string, titulo: string, texto: string): Interpretada | null {
  const completo = `${titulo}. ${texto}`.replace(/\s+/g, ' ');
  const imp = completo.match(IMPORTE);
  if (!imp) return null;
  const monto = parseMonto(imp[2]);
  if (!monto || monto <= 0) return null;

  // Si aparecen verbos de los dos tipos, manda el que aparece primero ("Pagaste $100 … te devolvimos" no es ingreso)
  const e = completo.search(EGRESO);
  const i = completo.search(INGRESO);
  if (e < 0 && i < 0) return null; // promociones, avisos de seguridad, etc.
  const esIngreso = i >= 0 && (e < 0 || i < e);

  const moneda: Moneda = /US\$|U\$S|USD/i.test(imp[1]) ? 'USD' : 'ARS';
  const despuesDelImporte = completo.slice((imp.index ?? 0) + imp[0].length);
  let otro: string | undefined;
  if (esIngreso) {
    otro = despuesDelImporte.match(/^\s*(?:de|por parte de)\s+(.+?)(?:\.|,| en | por | desde |$)/i)?.[1]
      ?? completo.match(/^(?:[^.]*\.\s*)?([A-ZÁÉÍÓÚÑ][^.$]{2,40}?)\s+te\s+(?:envi[oó]|transfiri[oó]|pag[oó]|mand[oó])/)?.[1];
  } else {
    otro = despuesDelImporte.match(/^\s*(?:a|en|para)\s+(.+?)(?:\.|,| con | desde | por | usando |$)/i)?.[1]
      ?? completo.match(/(?<![a-záéíóúñ])(?:a|en)\s+([^$.]{2,40}?)\s+(?:de|por)\s+(?:US\$|U\$S|USD|ARS|\$)/i)?.[1]; // "Hiciste un pago a McDonald's de $17.000"
  }
  const nombre = limpiar(otro ?? '');
  // "Te transferiste $X" / "Ingresaste $X": plata que entró a esta app desde otra cuenta tuya (no es un cobro)
  const propia = esIngreso && /(?<![a-záéíóúñ])(te transferiste|ingresaste)(?![a-záéíóúñ])/i.test(completo);
  const concepto = propia ? `Ingreso de dinero · ${app}` : nombre ? (esIngreso ? `Cobro de ${nombre}` : nombre) : `${esIngreso ? 'Cobro' : 'Pago'} · ${app}`;
  return { valor: esIngreso ? monto : -monto, moneda, concepto, ...(propia ? { propia: true as const } : {}) };
}

// Apps que se escuchan (por nombre o paquete). Todo lo demás se ignora y ni siquiera se guarda.
export const PALABRAS_APPS = [
  'mercadopago', 'mercado pago', 'uala', 'ualá', 'brubank', 'naranja', 'galicia', 'santander', 'bbva', 'macro', 'bna+', 'icbc', 'hsbc',
  'supervielle', 'lemon', 'belo', 'personal pay', 'personalpay', 'cuenta dni', 'cuentadni', 'astropay', 'binance', 'paypal', 'revolut', 'prex',
];

// Las mismas apps agrupadas para mostrarlas al usuario (una app puede aparecer escrita de varias formas).
export const APPS_AVISOS: { nombre: string; detalle: string; palabras: string[] }[] = [
  { nombre: 'Mercado Pago', detalle: 'Si ya la conectaste, no se duplica', palabras: ['mercadopago', 'mercado pago'] },
  { nombre: 'Ualá', detalle: 'Tarjeta y cuenta', palabras: ['uala', 'ualá'] },
  { nombre: 'Brubank', detalle: 'Tarjeta y cuenta', palabras: ['brubank'] },
  { nombre: 'Naranja X', detalle: 'Tarjeta y cuenta', palabras: ['naranja'] },
  { nombre: 'Galicia', detalle: 'Débito y crédito', palabras: ['galicia'] },
  { nombre: 'Santander', detalle: 'Débito y crédito', palabras: ['santander'] },
  { nombre: 'BBVA', detalle: 'Débito y crédito', palabras: ['bbva'] },
  { nombre: 'Macro', detalle: 'Débito y crédito', palabras: ['macro'] },
  { nombre: 'BNA+', detalle: 'Banco Nación', palabras: ['bna+'] },
  { nombre: 'ICBC', detalle: 'Débito y crédito', palabras: ['icbc'] },
  { nombre: 'HSBC', detalle: 'Débito y crédito', palabras: ['hsbc'] },
  { nombre: 'Supervielle', detalle: 'Débito y crédito', palabras: ['supervielle'] },
  { nombre: 'Lemon', detalle: 'Tarjeta y cripto', palabras: ['lemon'] },
  { nombre: 'Belo', detalle: 'Tarjeta y cripto', palabras: ['belo'] },
  { nombre: 'Personal Pay', detalle: 'Billetera', palabras: ['personal pay', 'personalpay'] },
  { nombre: 'Cuenta DNI', detalle: 'Banco Provincia', palabras: ['cuenta dni', 'cuentadni'] },
  { nombre: 'AstroPay', detalle: 'Billetera', palabras: ['astropay'] },
  { nombre: 'Binance', detalle: 'Cripto', palabras: ['binance'] },
  { nombre: 'PayPal', detalle: 'Billetera', palabras: ['paypal'] },
  { nombre: 'Revolut', detalle: 'Billetera', palabras: ['revolut'] },
  { nombre: 'Prex', detalle: 'Tarjeta y cuenta', palabras: ['prex'] },
];

// Palabras que escucha el servicio según las apps que el usuario apagó (por nombre). Sin ninguna apagada, todas.
// propias: apps que sumaste vos (ej. "YoY"); se escuchan por su nombre, salvo que también estén apagadas.
export const palabrasSegun = (apagadas: string[], propias: string[] = []) => {
  const fuera = new Set(APPS_AVISOS.filter((a) => apagadas.includes(a.nombre)).flatMap((a) => a.palabras));
  const extra = propias.filter((n) => n.trim() && !apagadas.includes(n)).map((n) => n.trim().toLowerCase());
  return [...new Set([...PALABRAS_APPS.filter((p) => !fuera.has(p)), ...extra])];
};

// Partes del texto de un aviso para mostrarlo con el monto, el comercio y la tarjeta resaltados (detalle del movimiento).
export type Parte = { t: string; tipo?: 'monto' | 'comercio' | 'tarjeta' };
export function resaltarAviso(texto: string, comercio: string): Parte[] {
  const marcas: { i: number; f: number; tipo: NonNullable<Parte['tipo']> }[] = [];
  const imp = texto.match(IMPORTE);
  if (imp?.index !== undefined) marcas.push({ i: imp.index, f: imp.index + imp[0].length, tipo: 'monto' });
  const tarj = texto.match(/(?:terminada en|finalizada en|\*{2,})\s?(\d{4})/i);
  if (tarj?.index !== undefined) { const i = tarj.index + tarj[0].length - 4; marcas.push({ i, f: i + 4, tipo: 'tarjeta' }); }
  const nombre = comercio.replace(/^Cobro de /, '').trim();
  const pos = nombre.length >= 3 ? texto.toLowerCase().indexOf(nombre.toLowerCase()) : -1;
  if (pos >= 0) marcas.push({ i: pos, f: pos + nombre.length, tipo: 'comercio' });
  marcas.sort((a, b) => a.i - b.i);
  const out: Parte[] = [];
  let k = 0;
  for (const m of marcas) {
    if (m.i < k) continue; // se pisa con una anterior
    if (m.i > k) out.push({ t: texto.slice(k, m.i) });
    out.push({ t: texto.slice(m.i, m.f), tipo: m.tipo });
    k = m.f;
  }
  if (k < texto.length) out.push({ t: texto.slice(k) });
  return out;
}
