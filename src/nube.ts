import type { Frecuencia } from './recurrentes';
import type { FuenteUsd, Presupuesto, Recurrente } from './store';
import { supabase } from './supabase';
import type { Deuda } from './deudas';
import type { Planificado } from './planificados';
import type { Regla } from './reglas';
import type { Reserva } from './reservas';
import type { Cuenta, ProveedorPropio, TipoCuenta } from './proveedores';
import { MONEDAS, type Moneda, type Movimiento, type Origen, type Tipo } from './types';

// Capa de acceso a Supabase (schema "yuro"). La seguridad la da RLS: cada usuario solo ve sus filas.

export const nuevoId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 3) | 8).toString(16);
  });
export const esUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

export async function requiereSesion(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Iniciá sesión para sincronizar con la nube');
  return data.session.user.id;
}

const fallar = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

// ───────── Movimientos ─────────

type Fila = {
  id: string; fecha: string; hora: string | null; concepto: string; valor: number | string; moneda: Moneda; valor_ars: number | string | null; tipo: Tipo;
  metodo: string; categoria: string; categoria2: string; cuotas_cumplidas: number | string | null; cuotas_totales: number | string | null;
  cuenta_id?: string | null; cuenta_destino_id?: string | null; deuda_id?: string | null; origen?: Origen; external_id?: string | null;
};

const aMov = (f: Fila): Movimiento => ({
  id: f.id, fecha: f.fecha, hora: f.hora ? f.hora.slice(0, 5) : null, concepto: f.concepto, valor: Number(f.valor), tipo: f.tipo, metodo: f.metodo, categoria: f.categoria, categoria2: f.categoria2,
  cuotasCumplidas: f.cuotas_cumplidas == null ? null : Number(f.cuotas_cumplidas), cuotasTotales: f.cuotas_totales == null ? null : Number(f.cuotas_totales), moneda: f.moneda, valorArs: f.valor_ars == null ? null : Number(f.valor_ars),
  cuentaId: f.cuenta_id ?? null, cuentaDestinoId: f.cuenta_destino_id ?? null, deudaId: f.deuda_id ?? null, origen: f.origen, externalId: f.external_id ?? null,
});

export const aFila = (m: Movimiento): Fila => ({
  id: m.id, fecha: m.fecha, hora: m.hora ?? null, concepto: m.concepto, valor: m.valor, moneda: m.moneda, valor_ars: m.valorArs ?? null, tipo: m.tipo,
  metodo: m.metodo, categoria: m.categoria, categoria2: m.categoria2, cuotas_cumplidas: m.cuotasCumplidas, cuotas_totales: m.cuotasTotales,
  cuenta_id: m.cuentaId ?? null, cuenta_destino_id: m.cuentaDestinoId ?? null, deuda_id: m.deudaId ?? null,
  // origen y external_id solo se mandan si se conocen: omitirlos en una edición conserva los que ya tiene la fila
  ...(m.origen ? { origen: m.origen } : {}), ...(m.externalId ? { external_id: m.externalId } : {}),
});

const PAGINA = 1000; // tope de filas por consulta de Supabase

// ───────── Ajustes (lo que antes vivía solo en el teléfono) ─────────

export type DatosNube = {
  monedaVista: Moneda;
  fuenteUsd: FuenteUsd;
  metaAhorro: { nombre: string; monto: number; moneda: Moneda } | null;
  presupuestos: Record<string, Presupuesto>;
  recurrentes: Recurrente[];
  saldosIniciales: Record<string, Partial<Record<Moneda, number>>>;
  ahorrosIniciales: Record<string, Partial<Record<Moneda, number>>>;
  catExtra: Record<'cat' | 'cat2', string[]>;
  catOcultas: Record<'cat' | 'cat2', string[]>;
};

type Registro = Record<string, string | number | boolean | null>;

// Deja en la tabla exactamente `filas`: inserta/actualiza las que están y borra las que sobran.
async function reemplazar(tabla: string, uid: string, filas: Registro[], onConflict: string, claves: string[]) {
  if (filas.length) fallar((await supabase.from(tabla).upsert(filas, { onConflict })).error);
  const { data, error } = await supabase.from(tabla).select(claves.join(',')).eq('user_id', uid);
  fallar(error);
  const id = (r: Record<string, unknown>) => claves.map((k) => String(r[k])).join('|');
  const quedan = new Set(filas.map(id));
  for (const vieja of (data ?? []) as unknown as Record<string, unknown>[]) {
    if (quedan.has(id(vieja))) continue;
    let q = supabase.from(tabla).delete().eq('user_id', uid);
    for (const k of claves) q = q.eq(k, vieja[k] as string | number);
    fallar((await q).error);
  }
}

type FilaCuenta = { id: string; nombre: string; proveedor_id: string | null; tipo: TipoCuenta; moneda: Moneda; saldo_inicial: number | string; activa: boolean; es_reserva?: boolean | null; mp_reserva_id?: string | null };
const aCuenta = (f: FilaCuenta): Cuenta => ({
  id: f.id, nombre: f.nombre, proveedorId: f.proveedor_id, tipo: f.tipo, moneda: f.moneda, saldoInicial: Number(f.saldo_inicial), activa: f.activa,
  // Sin la migración la columna no viene: queda sin marcar y la app decide por el nombre
  ...(typeof f.es_reserva === 'boolean' ? { esReserva: f.es_reserva } : {}),
  ...(f.mp_reserva_id ? { mpReservaId: f.mp_reserva_id } : {}),
});
// Columnas opcionales (migraciones 20261123 y 20261125): si la base todavía no las tiene, se sube sin ellas (y no se vuelve a intentar en esta sesión)
const faltan = new Set<'es_reserva' | 'mp_reserva_id'>();
const aFilaCuenta = (c: Cuenta) => ({
  id: c.id, nombre: c.nombre, proveedor_id: c.proveedorId, tipo: c.tipo, moneda: c.moneda, saldo_inicial: c.saldoInicial, activa: c.activa,
  ...(faltan.has('es_reserva') || c.esReserva === undefined ? {} : { es_reserva: c.esReserva }),
  ...(faltan.has('mp_reserva_id') || c.mpReservaId === undefined ? {} : { mp_reserva_id: c.mpReservaId }),
});
const conReintento = async (subir: () => PromiseLike<{ error: { message: string } | null }>) => {
  let { error } = await subir();
  for (const col of ['es_reserva', 'mp_reserva_id'] as const) {
    if (error && !faltan.has(col) && error.message.includes(col)) { faltan.add(col); ({ error } = await subir()); }
  }
  fallar(error);
};

type FilaPlan = { id: string; fecha: string; concepto: string; valor: number | string; moneda: Moneda; tipo: Planificado['tipo']; metodo: string; cuenta_id: string | null; categoria: string; categoria2: string; estado: Planificado['estado']; movimiento_id: string | null; cuotas_cumplidas?: number | null; cuotas_totales?: number | null };
const aPlan = (f: FilaPlan): Planificado => ({
  id: f.id, fecha: f.fecha, concepto: f.concepto, valor: Number(f.valor), moneda: f.moneda, tipo: f.tipo, metodo: f.metodo, cuentaId: f.cuenta_id, categoria: f.categoria, categoria2: f.categoria2, estado: f.estado, movimientoId: f.movimiento_id,
  // Sin la migración de cuotas las columnas no vienen: undefined (no null) para que el store conserve las que hay en el teléfono
  ...('cuotas_totales' in f ? { cuotasCumplidas: f.cuotas_cumplidas ?? null, cuotasTotales: f.cuotas_totales ?? null } : {}),
});
// Si la base todavía no tiene las columnas de cuotas, se sube sin ellas (y no se vuelve a intentar en esta sesión)
let planSinCuotas = false;
const aFilaPlan = (p: Planificado) => ({
  id: p.id, fecha: p.fecha, concepto: p.concepto, valor: p.valor, moneda: p.moneda, tipo: p.tipo, metodo: p.metodo, cuenta_id: p.cuentaId, categoria: p.categoria, categoria2: p.categoria2, estado: p.estado, movimiento_id: p.movimientoId,
  ...(planSinCuotas ? {} : { cuotas_cumplidas: p.cuotasCumplidas ?? null, cuotas_totales: p.cuotasTotales ?? null }),
});
const subirPlanes = async (filas: () => Record<string, unknown>[]) => {
  const { error } = await supabase.from('planificados').upsert(filas());
  if (error && !planSinCuotas && /cuotas_(cumplidas|totales)/.test(error.message)) {
    planSinCuotas = true;
    return fallar((await supabase.from('planificados').upsert(filas())).error);
  }
  fallar(error);
};

type FilaDeuda = { id: string; nombre: string; direccion: Deuda['direccion']; monto: number | string; moneda: Moneda; fecha: string; vencimiento: string | null; nota: string; activa: boolean };
const aDeuda = (f: FilaDeuda): Deuda => ({ id: f.id, nombre: f.nombre, direccion: f.direccion, monto: Number(f.monto), moneda: f.moneda, fecha: f.fecha, vencimiento: f.vencimiento, nota: f.nota, activa: f.activa });
const aFilaDeuda = (d: Deuda) => ({ id: d.id, nombre: d.nombre, direccion: d.direccion, monto: d.monto, moneda: d.moneda, fecha: d.fecha, vencimiento: d.vencimiento, nota: d.nota, activa: d.activa });

type FilaReserva = { id: string; nombre: string; monto: number | string; moneda: Moneda; cuenta_id: string | null; categoria: string; patron: string; mensual: boolean; desde: string; activa: boolean };
const aReserva = (f: FilaReserva): Reserva => ({ id: f.id, nombre: f.nombre, monto: Number(f.monto), moneda: f.moneda, cuentaId: f.cuenta_id, categoria: f.categoria, patron: f.patron, mensual: f.mensual, desde: f.desde, activa: f.activa });
const aFilaReserva = (r: Reserva) => ({ id: r.id, nombre: r.nombre, monto: r.monto, moneda: r.moneda, cuenta_id: r.cuentaId, categoria: r.categoria, patron: r.patron, mensual: r.mensual, desde: r.desde, activa: r.activa });

type FilaPropio = { id: string; nombre: string; tipo: TipoCuenta; color: string; leer_avisos: boolean };
const aFilaPropio = (p: ProveedorPropio) => ({ id: p.id, nombre: p.nombre, tipo: p.tipo, color: p.color, leer_avisos: p.leerAvisos });

export const nube = {
  // Bancos y billeteras agregados con "Otro" (migración 20261205; sin ella, la app los deja solo en el teléfono)
  async listarProveedoresPropios(): Promise<ProveedorPropio[]> {
    const { data, error } = await supabase.from('proveedores_propios').select('id, nombre, tipo, color, leer_avisos').order('created_at');
    fallar(error);
    return ((data ?? []) as FilaPropio[]).map((f) => ({ id: f.id, nombre: f.nombre, tipo: f.tipo, color: f.color, leerAvisos: f.leer_avisos }));
  },
  async guardarProveedoresPropios(ps: ProveedorPropio[]) {
    if (ps.length) fallar((await supabase.from('proveedores_propios').upsert(ps.map(aFilaPropio))).error);
  },
  async borrarProveedorPropio(id: string) {
    fallar((await supabase.from('proveedores_propios').delete().eq('id', id)).error);
  },

  async listarReglas(): Promise<Regla[]> {
    const { data, error } = await supabase.from('reglas_categoria').select('*').order('created_at');
    fallar(error);
    return ((data ?? []) as { id: string; patron: string; categoria: string; categoria2: string }[]).map((r) => ({ id: r.id, patron: r.patron, categoria: r.categoria, categoria2: r.categoria2 ?? '' }));
  },

  async guardarRegla(r: Regla) {
    fallar((await supabase.from('reglas_categoria').upsert({ id: r.id, patron: r.patron, categoria: r.categoria, categoria2: r.categoria2 })).error);
  },

  async guardarReglas(uid: string, rs: Regla[]) {
    if (rs.length) fallar((await supabase.from('reglas_categoria').upsert(rs.map((r) => ({ id: r.id, user_id: uid, patron: r.patron, categoria: r.categoria, categoria2: r.categoria2 })), { onConflict: 'user_id,patron' })).error);
  },

  async borrarRegla(id: string) {
    fallar((await supabase.from('reglas_categoria').delete().eq('id', id)).error);
  },

  async listarReservas(): Promise<Reserva[]> {
    const { data, error } = await supabase.from('reservas').select('*').order('created_at');
    fallar(error);
    return ((data ?? []) as FilaReserva[]).map(aReserva);
  },

  async guardarReserva(r: Reserva) {
    fallar((await supabase.from('reservas').upsert(aFilaReserva(r))).error);
  },

  async guardarReservas(uid: string, rs: Reserva[]) {
    if (rs.length) fallar((await supabase.from('reservas').upsert(rs.map((r) => ({ ...aFilaReserva(r), user_id: uid })))).error);
  },

  async borrarReserva(id: string) {
    fallar((await supabase.from('reservas').delete().eq('id', id)).error);
  },

  async listarDeudas(): Promise<Deuda[]> {
    const { data, error } = await supabase.from('deudas').select('*').order('created_at');
    fallar(error);
    return ((data ?? []) as FilaDeuda[]).map(aDeuda);
  },

  async guardarDeuda(d: Deuda) {
    fallar((await supabase.from('deudas').upsert(aFilaDeuda(d))).error);
  },

  async guardarDeudas(uid: string, ds: Deuda[]) {
    if (ds.length) fallar((await supabase.from('deudas').upsert(ds.map((d) => ({ ...aFilaDeuda(d), user_id: uid })))).error);
  },

  async borrarDeuda(id: string) {
    fallar((await supabase.from('deudas').delete().eq('id', id)).error);
  },

  async listarPlanificados(): Promise<Planificado[]> {
    const { data, error } = await supabase.from('planificados').select('*').order('fecha');
    fallar(error);
    return ((data ?? []) as FilaPlan[]).map(aPlan);
  },

  async guardarPlanificados(uid: string, ps: Planificado[]) {
    if (ps.length) await subirPlanes(() => ps.map((p) => ({ ...aFilaPlan(p), user_id: uid })));
  },

  async guardarPlanificado(p: Planificado) {
    await subirPlanes(() => [aFilaPlan(p)]);
  },

  async borrarPlanificado(id: string) {
    fallar((await supabase.from('planificados').delete().eq('id', id)).error);
  },

  // Las cuentas también las crea la base sola (a partir del "método" de un movimiento nuevo), por eso nunca se
  // sube una lista completa para "reemplazar": se guardan de a una y se bajan todas.
  async listarCuentas(): Promise<Cuenta[]> {
    const { data, error } = await supabase.from('cuentas').select('*').order('created_at');
    fallar(error);
    return ((data ?? []) as FilaCuenta[]).map(aCuenta);
  },

  async guardarCuenta(c: Cuenta) {
    await conReintento(() => supabase.from('cuentas').upsert(aFilaCuenta(c)));
  },

  // Sube las cuentas locales. Si en la nube ya hay una con el mismo nombre (sin distinguir mayúsculas) se usa esa:
  // devuelve el mapa id local → id de la nube para reenlazar los movimientos.
  async guardarCuentas(uid: string, cuentas: Cuenta[]): Promise<Map<string, string>> {
    const remap = new Map<string, string>();
    if (!cuentas.length) return remap;
    const existentes = await nube.listarCuentas();
    const porNombre = new Map(existentes.map((c) => [c.nombre.toLowerCase(), c.id]));
    const nuevas: Cuenta[] = [];
    for (const c of cuentas) {
      const id = porNombre.get(c.nombre.toLowerCase());
      if (id) remap.set(c.id, id);
      else { nuevas.push(c); porNombre.set(c.nombre.toLowerCase(), c.id); }
    }
    if (nuevas.length) await conReintento(() => supabase.from('cuentas').insert(nuevas.map((c) => ({ ...aFilaCuenta(c), user_id: uid }))));
    return remap;
  },

  async listar(desde: string, hasta: string): Promise<Movimiento[]> {
    const out: Movimiento[] = [];
    for (let i = 0; ; i += PAGINA) {
      const { data, error } = await supabase
        .from('movimientos').select('*').gte('fecha', desde).lte('fecha', hasta)
        .order('fecha', { ascending: false }).order('created_at', { ascending: false }).order('id')
        .range(i, i + PAGINA - 1);
      fallar(error);
      const filas = (data ?? []) as Fila[];
      out.push(...filas.map(aMov));
      if (filas.length < PAGINA) return out;
    }
  },

  async guardar(m: Movimiento) {
    const r = await supabase.from('movimientos').upsert(aFila(m));
    // Dos filas no pueden compartir el id de Mercado Pago/notificación. Si queda una vieja (el mismo movimiento que acabás de
    // reemplazar con otro id, ej. al convertirlo en transferencia), se borra y se reintenta una vez.
    if (r.error?.code === '23505' && r.error.message.includes('movimientos_externo_uq') && m.origen && m.externalId) {
      const { data } = await supabase.from('movimientos').select('id').eq('origen', m.origen).eq('external_id', m.externalId).neq('id', m.id);
      if (data?.length) {
        fallar((await supabase.from('movimientos').delete().in('id', data.map((x) => x.id))).error);
        fallar((await supabase.from('movimientos').upsert(aFila(m))).error);
        return;
      }
    }
    fallar(r.error);
  },

  async borrar(id: string) {
    fallar((await supabase.from('movimientos').delete().eq('id', id)).error);
  },

  // Carga masiva (migración o extracto importado). `external_id` evita duplicar si se corre dos veces.
  async importar(uid: string, movs: { m: Movimiento; externalId: string }[], importacionId?: string) {
    for (let i = 0; i < movs.length; i += 500) {
      const filas = movs.slice(i, i + 500).map(({ m, externalId }) => {
        const { id: _, ...resto } = aFila(m);
        return { ...resto, user_id: uid, origen: 'importacion', external_id: externalId, importacion_id: importacionId ?? null };
      });
      fallar((await supabase.from('movimientos').upsert(filas, { onConflict: 'user_id,origen,external_id', ignoreDuplicates: true })).error);
    }
  },

  // Registro de cada archivo importado (queda el historial en yuro.importaciones).
  async crearImportacion(d: { origen: 'excel' | 'csv' | 'pdf'; archivo: string; total: number; nuevas: number; duplicadas: number }): Promise<string> {
    const { data, error } = await supabase.from('importaciones')
      .insert({ origen: d.origen, archivo_nombre: d.archivo, filas_total: d.total, filas_nuevas: d.nuevas, filas_duplicadas: d.duplicadas, estado: 'confirmada' })
      .select('id').single();
    fallar(error);
    return data!.id as string;
  },

  // ¿La cuenta ya tiene datos en la nube? (para no pisarlos desde un teléfono vacío)
  // "Empezar de cero": borra todos tus datos en la nube. RLS ya limita cada borrado a tus filas; igual se filtra por user_id.
  // Orden: primero lo que apunta a otras tablas (movimientos → deudas/cuentas/importaciones; planificados → movimientos/cuentas).
  // Se conservan el perfil (sesión), la conexión con Mercado Pago y los proveedores (catálogo común).
  async borrarTodo() {
    const uid = await requiereSesion();
    for (const t of ['planificados', 'movimientos', 'reservas', 'deudas', 'reglas_categoria', 'presupuestos', 'recurrentes', 'categorias', 'saldos_iniciales', 'importaciones', 'cuentas']) {
      fallar((await supabase.from(t).delete().eq('user_id', uid)).error);
    }
    await supabase.from('proveedores_propios').delete().eq('user_id', uid); // tabla opcional: si no existe, se sigue
    fallar((await supabase.from('perfiles').update({ meta_ahorro_nombre: null, meta_ahorro_monto: null, meta_ahorro_moneda: null }).eq('id', uid)).error);
  },

  async tieneDatos(): Promise<boolean> {
    for (const t of ['movimientos', 'presupuestos', 'recurrentes', 'saldos_iniciales']) {
      // GET (no HEAD): una petición HEAD fallida no trae el cuerpo del error y el mensaje llega vacío.
      const { data, error } = await supabase.from(t).select('*').limit(1);
      fallar(error);
      if (data?.length) return true;
    }
    return false;
  },

  async subirAjustes(d: DatosNube) {
    const uid = await requiereSesion();
    fallar((await supabase.from('perfiles').update({
      moneda_vista: d.monedaVista, fuente_usd: d.fuenteUsd,
      meta_ahorro_nombre: d.metaAhorro?.nombre ?? null, meta_ahorro_monto: d.metaAhorro?.monto ?? null, meta_ahorro_moneda: d.metaAhorro?.moneda ?? null,
    }).eq('id', uid)).error);

    await reemplazar('presupuestos', uid, Object.entries(d.presupuestos).map(([categoria, p]) => ({ user_id: uid, categoria, monto: p.monto, moneda: p.moneda })), 'user_id,categoria', ['categoria']);

    const usaFrecuencia = d.recurrentes.some((r) => (r.frecuencia ?? 'mensual') !== 'mensual');
    await reemplazar('recurrentes', uid, d.recurrentes.map((r) => ({
      id: r.id, user_id: uid, concepto: r.concepto, valor: r.valor, moneda: r.moneda, tipo: r.tipo, metodo: r.metodo, categoria: r.categoria,
      categoria2: r.categoria2, dia: r.dia, desde: r.desde, activo: r.activo, ultimo_ym: r.ultimoYm,
      // columnas nuevas (migración 20261013): solo se mandan si algún recurrente las usa, así no se rompe quien todavía no la corrió.
      // Si se mandan, van en TODAS las filas: en un upsert por lotes, la columna que falta en una fila se escribe como null.
      ...(usaFrecuencia ? { frecuencia: r.frecuencia ?? 'mensual', dia_semana: r.diaSemana ?? null, inicio: r.inicio ?? null, ultima_fecha: r.ultimaFecha ?? null } : {}),
    })), 'id', ['id']);

    const cats = new Map<string, Registro>();
    for (const nivel of ['cat', 'cat2'] as const) {
      for (const nombre of d.catExtra[nivel]) cats.set(`${nivel}|${nombre}`, { user_id: uid, nivel, nombre, oculta: false });
      for (const nombre of d.catOcultas[nivel]) cats.set(`${nivel}|${nombre}`, { user_id: uid, nivel, nombre, oculta: true });
    }
    await reemplazar('categorias', uid, [...cats.values()], 'user_id,nivel,nombre', ['nivel', 'nombre']);

    const saldos: Registro[] = [];
    for (const anio of new Set([...Object.keys(d.saldosIniciales), ...Object.keys(d.ahorrosIniciales)])) {
      for (const moneda of MONEDAS) {
        const saldo = d.saldosIniciales[anio]?.[moneda] ?? 0;
        const ahorro = d.ahorrosIniciales[anio]?.[moneda] ?? 0;
        if (saldo || ahorro) saldos.push({ user_id: uid, anio: +anio, moneda, saldo, ahorro });
      }
    }
    await reemplazar('saldos_iniciales', uid, saldos, 'user_id,anio,moneda', ['anio', 'moneda']);
  },

  async bajarAjustes(): Promise<DatosNube> {
    const uid = await requiereSesion();
    const [perfil, pres, rec, cat, sal] = await Promise.all([
      supabase.from('perfiles').select('*').eq('id', uid).maybeSingle(),
      supabase.from('presupuestos').select('*'),
      supabase.from('recurrentes').select('*').order('created_at'),
      supabase.from('categorias').select('*'),
      supabase.from('saldos_iniciales').select('*'),
    ]);
    for (const r of [perfil, pres, rec, cat, sal]) fallar(r.error);

    const p = perfil.data;
    const catExtra: DatosNube['catExtra'] = { cat: [], cat2: [] };
    const catOcultas: DatosNube['catOcultas'] = { cat: [], cat2: [] };
    for (const f of cat.data ?? []) (f.oculta ? catOcultas : catExtra)[f.nivel as 'cat' | 'cat2'].push(f.nombre);
    const saldosIniciales: DatosNube['saldosIniciales'] = {};
    const ahorrosIniciales: DatosNube['ahorrosIniciales'] = {};
    for (const f of sal.data ?? []) {
      const m = f.moneda as Moneda;
      saldosIniciales[f.anio] = { ...saldosIniciales[f.anio], [m]: Number(f.saldo) };
      ahorrosIniciales[f.anio] = { ...ahorrosIniciales[f.anio], [m]: Number(f.ahorro) };
    }
    return {
      monedaVista: p?.moneda_vista ?? 'ARS',
      fuenteUsd: p?.fuente_usd ?? 'blue',
      metaAhorro: p?.meta_ahorro_nombre && p.meta_ahorro_monto != null ? { nombre: p.meta_ahorro_nombre, monto: Number(p.meta_ahorro_monto), moneda: p.meta_ahorro_moneda ?? 'ARS' } : null,
      presupuestos: Object.fromEntries((pres.data ?? []).map((f) => [f.categoria, { monto: Number(f.monto), moneda: f.moneda as Moneda }])),
      recurrentes: (rec.data ?? []).map((f) => ({
        id: f.id, concepto: f.concepto, valor: Number(f.valor), moneda: f.moneda, tipo: f.tipo, metodo: f.metodo, categoria: f.categoria,
        categoria2: f.categoria2, dia: f.dia, desde: f.desde, activo: f.activo, ultimoYm: f.ultimo_ym,
        frecuencia: (f.frecuencia ?? 'mensual') as Frecuencia, diaSemana: f.dia_semana ?? null, inicio: f.inicio ?? null, ultimaFecha: f.ultima_fecha ?? null,
      })),
      saldosIniciales, ahorrosIniciales, catExtra, catOcultas,
    };
  },
};
