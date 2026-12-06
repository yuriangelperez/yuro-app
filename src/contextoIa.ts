import { buscarRegla, claveComercio, type Regla } from './reglas';
import type { Movimiento } from './types';

// Lo que la IA necesita saber de tus hábitos: por comercio, la categoría que más usaste, cuántas veces, monto y hora típicos.
// Solo viajan resúmenes (nunca todo el historial) y nada de cuentas ni saldos.
export type ContextoComercio = { comercio: string; categoria: string; veces: number; monto: number; hora?: string };

const VENTANA_DIAS = 180;

// Fecha YYYY-MM-DD de hace `dias` días respecto de `hoy` (hora local, sin toISOString)
const restarDias = (hoy: string, dias: number) => {
  const d = new Date(+hoy.slice(0, 4), +hoy.slice(5, 7) - 1, +hoy.slice(8) - dias);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};

const masFrecuente = (xs: string[]) => {
  const n = new Map<string, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
};

const mediana = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(o.length / 2);
  return o.length % 2 ? o[mid] : (o[mid - 1] + o[mid]) / 2;
};

export const contextoUsuario = (movs: Movimiento[], hoy: string, max = 60): ContextoComercio[] => {
  const desde = restarDias(hoy, VENTANA_DIAS);
  const grupos = new Map<string, Movimiento[]>();
  for (const m of movs) {
    if ((m.tipo !== 'Ingreso' && m.tipo !== 'Egreso') || !m.categoria || m.fecha < desde || m.fecha > hoy) continue;
    const clave = claveComercio(m.concepto);
    if (!clave) continue;
    grupos.set(clave, [...(grupos.get(clave) ?? []), m]);
  }
  return [...grupos.values()].map((g) => {
    const reciente = g.reduce((a, b) => (`${b.fecha} ${b.hora ?? ''}` > `${a.fecha} ${a.hora ?? ''}` ? b : a));
    const horas = g.flatMap((m) => (m.hora && /^\d{2}:/.test(m.hora) ? [m.hora.slice(0, 2)] : []));
    const h = masFrecuente(horas);
    return {
      comercio: reciente.concepto.slice(0, 40), categoria: masFrecuente(g.map((m) => m.categoria))!, veces: g.length,
      monto: Math.round(mediana(g.map((m) => Math.abs(m.valor))) * 100) / 100, ...(h ? { hora: `${h}:00` } : {}),
    };
  }).sort((a, b) => b.veces - a.veces).slice(0, max);
};

// Separa lo que ya se sabe clasificar con TUS datos (regla o historial propio; no el diccionario de comercios) de lo que hay que preguntarle a la IA
export const separarConocidos = (movs: Movimiento[], reglas: Regla[], historial: Movimiento[], _categorias: string[] = []) => {
  const conocidos: { id: string; categoria: string; porRegla: boolean }[] = [];
  const resto: Movimiento[] = [];
  const conCat = historial.filter((x) => x.categoria);
  for (const m of movs) {
    const regla = buscarRegla(reglas, m.concepto);
    if (regla?.categoria) { conocidos.push({ id: m.id, categoria: regla.categoria, porRegla: true }); continue; }
    const clave = claveComercio(m.concepto);
    const n = new Map<string, number>();
    if (clave) for (const x of conCat) if (x.id !== m.id && x.tipo === m.tipo && claveComercio(x.concepto) === clave) n.set(x.categoria, (n.get(x.categoria) ?? 0) + 1);
    const hist = [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (hist) conocidos.push({ id: m.id, categoria: hist, porRegla: false });
    else resto.push(m);
  }
  return { conocidos, resto };
};
