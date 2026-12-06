import { type CuentaIA, cuentasParaIA } from './proveedores';
import { type ContextoComercio, contextoUsuario, separarConocidos } from './contextoIa';
import type { Regla } from './reglas';
import { supabase } from './supabase';
import type { Movimiento } from './types';
import { hoyYmd } from './util';

// Asistente de IA: sugiere categoría y tipo para movimientos sin clasificar, con Gemini (Google AI Studio)
// a través de la función de Supabase "ia-clasificar", que guarda la clave como secreto.
// Solo sugiere; el usuario confirma cada cambio.

export type SugerenciaIA = {
  id: string; // id del movimiento
  categoria: string;
  tipo: 'Ingreso' | 'Egreso' | 'Transferencia';
  cuentaContraria: string; // la otra cuenta propia, si es una transferencia
  confianza: 'alta' | 'media' | 'baja';
  motivo: string;
};

export { type CuentaIA, cuentasParaIA };

// Cuántos movimientos se revisan por pedido: en la nube responde en segundos
export const LOTE_IA = 30;

const invocar = async <T>(body: object): Promise<T> => {
  const { data, error } = await supabase.functions.invoke<T & { error?: string }>('ia-clasificar', { body });
  if (error) throw new Error(`No se pudo llamar a la función de IA (${error.message}). ¿Está desplegada "ia-clasificar"?`);
  if (data?.error) throw new Error(data.error);
  return data as T;
};

// Comprueba que la clave de Gemini y la función están bien configuradas (no manda ningún movimiento)
export const probarGemini = () => invocar<{ ok: boolean; modelo: string }>({ probar: true });

// Movimientos que vale la pena revisar: ingresos/egresos recientes, sin categoría y que ya ocurrieron
export const sinClasificar = (movs: Movimiento[], vistos: ReadonlySet<string>, desde: string) =>
  movs.filter((m) => (m.tipo === 'Ingreso' || m.tipo === 'Egreso') && !m.categoria && m.fecha >= desde && !vistos.has(m.id) && m.fecha <= hoyYmd());

// Revisa los movimientos y avisa después de cada tanda (`alTerminarTanda`), para ver avance y resultados parciales.
// `datos` (todos tus movimientos y reglas) es opcional: con eso lo que ya categorizaste antes se resuelve acá sin mandarlo, y la IA recibe tus hábitos como contexto.
export async function clasificarConIA(
  movs: Movimiento[], categorias: string[], cuentas: CuentaIA[],
  alTerminarTanda: (sugerencias: SugerenciaIA[], revisados: Movimiento[], total: number) => void,
  datos?: { todos: Movimiento[]; reglas: Regla[] },
  soloLocal = false, // sin cuenta de Yuro no hay IA: se resuelve lo que ya se sabe (reglas e historial) y el resto queda sin revisar
): Promise<void> {
  const lote = movs.slice(0, LOTE_IA);
  const { conocidos, resto } = datos ? separarConocidos(lote, datos.reglas, datos.todos, categorias) : { conocidos: [], resto: lote };
  const porId = new Map(lote.map((m) => [m.id, m]));
  if (conocidos.length) {
    const locales = conocidos.map((c): SugerenciaIA => ({
      id: c.id, categoria: c.categoria, tipo: porId.get(c.id)!.tipo as SugerenciaIA['tipo'], cuentaContraria: '', confianza: 'alta',
      motivo: c.porRegla ? 'Por tu regla' : 'Ya lo categorizaste así antes',
    }));
    alTerminarTanda(locales, conocidos.map((c) => porId.get(c.id)!), lote.length);
  }
  const historial = datos ? contextoUsuario(datos.todos, hoyYmd(), 60) : [];
  if (!resto.length || soloLocal) return;
  const movimientos = resto.map((m) => ({ id: m.id, concepto: m.concepto, valor: m.valor, moneda: m.moneda, metodo: m.metodo, fecha: m.fecha, ...(m.hora ? { hora: m.hora } : {}) }));
  // Si la función no está redesplegada ignora "historial" y responde como antes
  const r = await invocar<{ sugerencias?: SugerenciaIA[] }>({ movimientos, categorias, cuentas, ...(historial.length ? { historial } : {}) });
  alTerminarTanda(r.sugerencias ?? [], resto, lote.length);
}
