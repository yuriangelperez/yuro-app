import type { Movimiento } from './types';
import { norm } from './util';

// Reglas por palabra: si el concepto contiene `patron`, el movimiento va a esa categoría. Instantáneas, sin IA ni internet.
export type Regla = { id: string; patron: string; categoria: string; categoria2: string };

// Palabra del comercio con la que se arma la regla de "recordar siempre" (ej. "UBER *TRIP" → "uber trip")
export const palabraDe = (concepto: string) => norm(concepto).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !/^\d+$/.test(w)).slice(0, 2).join(' ');

// Gana la regla con la palabra más larga (la más específica: "uber eats" antes que "uber")
export const buscarRegla = (reglas: Regla[], concepto: string): Regla | null => {
  const c = norm(concepto);
  let mejor: Regla | null = null;
  for (const r of reglas) {
    const p = norm(r.patron);
    if (p && c.includes(p) && (!mejor || p.length > norm(mejor.patron).length)) mejor = r;
  }
  return mejor;
};

// Movimientos ya ocurridos, sin categoría, que alguna regla clasificaría
export const aplicables = (reglas: Regla[], movs: Movimiento[], desde: string, hoy: string) =>
  movs.flatMap((m) => {
    if ((m.tipo !== 'Ingreso' && m.tipo !== 'Egreso') || m.categoria || m.fecha < desde || m.fecha > hoy) return [];
    const regla = buscarRegla(reglas, m.concepto);
    return regla ? [{ m, regla }] : [];
  });

// Palabras de comercios conocidos → categoría por defecto (solo egresos). Con "~" al final cuenta como prefijo ("pizz~" → pizzería).
// Sin "~" la palabra tiene que estar entera: así "dia" no se confunde con "medialunas".
export const CATEGORIA_POR_PALABRA: Record<string, string[]> = {
  Comida: ['kfc', 'mcdonald~', 'burger king', 'mostaza', 'starbucks', 'havanna', 'cafe', 'pizz~', 'empanad~', 'sushi', 'helad~', 'grido', 'freddo', 'pedidosya', 'rappi', 'carrefour', 'coto', 'jumbo', 'disco', 'dia', 'changomas', 'vea', 'supermercado~', 'almacen', 'verduleria', 'panaderia', 'carniceria'],
  Transporte: ['uber', 'cabify', 'didi', 'sube', 'ypf', 'shell', 'axion', 'puma', 'peaje~', 'estacionamiento'],
  Suscripción: ['netflix', 'spotify', 'disney~', 'hbo', 'youtube', 'prime video', 'amazon prime', 'icloud', 'apple.com', 'google one', 'chatgpt', 'openai', 'steam', 'crunchyroll', 'paramount~', 'star+'],
  Servicios: ['edenor', 'edesur', 'metrogas', 'naturgy', 'aysa', 'movistar', 'claro', 'telecentro', 'fibertel', 'flow', 'abl', 'municipalidad'],
  Animales: ['veterinaria~', 'puppis', 'mascota~', 'pet shop'],
};
const escapar = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const REGEX_PALABRA = Object.entries(CATEGORIA_POR_PALABRA).flatMap(([cat, ps]) => ps.map((p) => {
  const prefijo = p.endsWith('~');
  return { cat, re: new RegExp(`(?<![a-z0-9])${escapar(prefijo ? p.slice(0, -1) : norm(p))}${prefijo ? '' : '(?![a-z0-9])'}`) };
}));

// Primera palabra del comercio (≥3 letras) para reconocer "KFC Tom" y "KFC Palermo" como el mismo lugar; las genéricas no sirven de clave
const GENERICAS = new Set(['pago', 'cobro', 'compra', 'ingreso', 'transferencia', 'consumo']);
export const claveComercio = (concepto: string): string => { const w = palabraDe(concepto).split(' ')[0] ?? ''; return GENERICAS.has(w) ? '' : w; };
const primera = claveComercio;

type Pista = { concepto: string; tipo: Movimiento['tipo']; pista?: string };

// Categoría sin IA para un movimiento sin categoría, en orden: regla tuya → lo que más usaste con el mismo comercio (mismo tipo)
// → diccionario de comercios conocidos (solo egresos y solo si tenés esa categoría). null si no hay pista.
export const categoriaAutomatica = (m: Pista, reglas: Regla[], historial: Movimiento[], categorias: string[]): string | null => {
  const regla = buscarRegla(reglas, m.concepto);
  if (regla?.categoria) return regla.categoria;
  const c = norm(m.concepto);
  const clave = palabraDe(m.concepto);
  const ini = primera(m.concepto);
  if (c) {
    const cuenta = (iguales: (x: Movimiento) => boolean) => {
      const n: Record<string, number> = {};
      for (const x of historial) if (x.tipo === m.tipo && x.categoria && iguales(x)) n[x.categoria] = (n[x.categoria] ?? 0) + 1;
      return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    };
    const hist = cuenta((x) => norm(x.concepto) === c) ?? (clave ? cuenta((x) => palabraDe(x.concepto) === clave) : null) ?? (ini ? cuenta((x) => primera(x.concepto) === ini) : null);
    if (hist) return hist;
  }
  if (m.tipo !== 'Egreso') return null;
  const texto = norm(`${m.concepto} ${m.pista ?? ''}`);
  const hallada = REGEX_PALABRA.find(({ re }) => re.test(texto))?.cat;
  return (hallada && categorias.find((x) => norm(x) === norm(hallada))) || null;
};

// Compatibilidad: sugerencia para un movimiento ya cargado (sin diccionario de categorías propias)
export const sugerirCategoria = (m: Movimiento, reglas: Regla[], historial: Movimiento[]): string | null =>
  categoriaAutomatica(m, reglas, historial.filter((x) => x.id !== m.id), []);

const AUTOMATICOS = new Set(['notificacion', 'mercadopago', 'importacion']);

// Movimientos ya ocurridos, sin categoría, que se pueden clasificar solos. Los que llegaron solos (notificación, Mercado Pago, importación)
// usan todo (reglas, historial, diccionario); los cargados a mano solo las reglas, como siempre.
export const autoCategorizables = (movs: Movimiento[], reglas: Regla[], categorias: string[], desde: string, hoy: string) => {
  const historial = movs.filter((x) => x.categoria);
  return movs.flatMap((m) => {
    if ((m.tipo !== 'Ingreso' && m.tipo !== 'Egreso') || m.categoria || m.fecha < desde || m.fecha > hoy) return [];
    const categoria = AUTOMATICOS.has(m.origen ?? '') ? categoriaAutomatica(m, reglas, historial, categorias) : buscarRegla(reglas, m.concepto)?.categoria || null;
    return categoria ? [{ m, categoria }] : [];
  });
};
