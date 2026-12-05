import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { disponible, estado, type EstadoServicio, leer, pedirPermisoAvisos, permisoAvisos, quitar, reconectar, setPalabras, tieneAcceso } from '../modules/yuro-notificaciones';
import { buscarDuplicados } from './dedupe';
import { comparablesConAviso, transferenciaQueCubre } from './transferencias';
import { norm } from './util';
import { interpretar, palabrasSegun } from './notifParser';
import type { Entrante } from './entrantes';
import { nuevoId } from './nube';
import { convertir, useFinanzas } from './store';
import type { Movimiento } from './types';

// Lee las notificaciones de bancos y billeteras que el servicio de Android fue guardando y las convierte en movimientos.
// Corre al abrir la app (y al volver a ella). Todo ocurre en el teléfono: el texto de las notificaciones no se sube a ningún lado.

const LOG = 'notificaciones-log';
const APAGADAS = 'notificaciones-apps-apagadas'; // apps que elegiste no leer (por nombre, ver APPS_AVISOS)
export type EntradaLog = { t: number; app: string; texto: string; ok: boolean; concepto?: string; valor?: number };

export const hayServicio = Platform.OS === 'android' && disponible;

// "Empezar de cero": se borra también el historial de notificaciones leídas
export const borrarLog = () => AsyncStorage.removeItem(LOG).catch(() => {});

export const leerLog = async (): Promise<EntradaLog[]> => {
  try {
    return JSON.parse((await AsyncStorage.getItem(LOG)) ?? '[]');
  } catch {
    return [];
  }
};

// Bancos y billeteras agregados con "Otro" que marcaste para leer sus avisos
export const appsPropias = () => useFinanzas.getState().proveedoresPropios.filter((p) => p.leerAvisos).map((p) => p.nombre);

// Vuelve a pasarle al servicio la lista de apps a escuchar (al agregar, editar o quitar una propia)
export const actualizarPalabras = async () => { if (hayServicio) setPalabras(palabrasSegun(await leerApagadas(), appsPropias())); };

// Apps que no se leen. Se guardan las apagadas (y no las elegidas) para que una app nueva de la lista quede activa sola.
export const leerApagadas = async (): Promise<string[]> => {
  try {
    return JSON.parse((await AsyncStorage.getItem(APAGADAS)) ?? '[]');
  } catch {
    return [];
  }
};
export const guardarApagadas = async (apagadas: string[]) => {
  await AsyncStorage.setItem(APAGADAS, JSON.stringify(apagadas));
  if (hayServicio) setPalabras(palabrasSegun(apagadas, appsPropias())); // el servicio deja de guardar esas apps desde ya
};

// ¿Android conectó de verdad el servicio? (el permiso puede estar dado y el servicio sin enlazar)
export const servicioConectado = (e: EstadoServicio | null) => !e || (e.conectado > 0 && e.conectado >= e.desconectado); // APK viejo sin datos: se asume que sí
export const estadoServicio = estado;

// Las notificaciones propias de Yuro ("¿de qué cuenta vino?") necesitan permiso en Android 13+: se pide una sola vez sola;
// si lo rechazás, queda el botón en Ajustes.
const PERMISO_PEDIDO = 'notificaciones-permiso-avisos-pedido';
export { permisoAvisos, pedirPermisoAvisos };
const pedirPermisoUnaVez = async () => {
  if (permisoAvisos() || (await AsyncStorage.getItem(PERMISO_PEDIDO))) return;
  await AsyncStorage.setItem(PERMISO_PEDIDO, '1');
  await pedirPermisoAvisos();
};

const p2 = (n: number) => String(n).padStart(2, '0');

// Qué movimiento salió de cada aviso (por la hora exacta del aviso): al tocar la notificación de Yuro se abre ese movimiento
const AVISO_MOV = 'notificaciones-aviso-mov';
const guardarAvisoMov = async (nuevos: Record<string, string>) => {
  if (!Object.keys(nuevos).length) return;
  let viejos: Record<string, string> = {};
  try { viejos = JSON.parse((await AsyncStorage.getItem(AVISO_MOV)) ?? '{}'); } catch { /* se empieza de cero */ }
  const todos = Object.entries({ ...viejos, ...nuevos }).sort((a, b) => +b[0] - +a[0]).slice(0, 100); // los últimos 100 alcanzan
  await AsyncStorage.setItem(AVISO_MOV, JSON.stringify(Object.fromEntries(todos)));
};
export const movDeAviso = async (t: number): Promise<string | null> => {
  try { return (JSON.parse((await AsyncStorage.getItem(AVISO_MOV)) ?? '{}') as Record<string, string>)[String(t)] ?? null; } catch { return null; }
};

type Resultado = { guardados: number; sinReconocer: number; leidas: number; yaCargadas: number };
// Si ya está corriendo (ej. el ciclo al abrir la app y la notificación tocada a la vez), se espera esa misma pasada en vez de saltearla
let enCurso: Promise<Resultado> | null = null;
export function procesarNotificaciones(): Promise<Resultado> {
  if (!enCurso) enCurso = procesar().finally(() => { enCurso = null; });
  return enCurso;
}

async function procesar(): Promise<Resultado> {
  const nada = { guardados: 0, sinReconocer: 0, leidas: 0, yaCargadas: 0 };
  if (!hayServicio) return nada;
  {
    setPalabras(palabrasSegun(await leerApagadas(), appsPropias())); // el servicio solo guarda las apps de la lista que elegiste
    if (!tieneAcceso()) return nada;
    if (!servicioConectado(estado())) reconectar(); // permiso dado pero Android no enlazó el servicio: se lo pide de nuevo
    await pedirPermisoUnaVez().catch(() => {});
    const crudas = leer();
    if (!crudas.length) return nada;

    const { porAnio, cotizaciones, guardar, cuentas } = useFinanzas.getState();
    // Una notificación puede llegar dos veces (el banco la actualiza) o ser algo que ya cargaste a mano / bajó Mercado Pago:
    // se compara contra lo ya cargado (dedupe.ts). Dentro del mismo lote, misma hora e importe = la misma notificación repetida.
    const existentes = Object.values(porAnio).flat();
    const comparables = comparablesConAviso(existentes);
    const avisoMov: Record<string, string> = {};
    const vistos = new Set<string>();
    const reclamados = new Set<string>(); // cada movimiento ya cargado cubre una sola notificación
    const nuevos: (Omit<Movimiento, 'id'> & { id?: string })[] = [];
    const entrantes: Entrante[] = []; // plata que entró desde otra cuenta tuya: Yuro pregunta de cuál
    const log: EntradaLog[] = [];
    let yaCargadas = 0;

    for (const n of crudas) {
      const r = interpretar(n.app, n.titulo, n.texto);
      const texto = [n.titulo, n.texto].filter(Boolean).join(' · ').slice(0, 200);
      if (!r) {
        log.push({ t: n.hora, app: n.app, texto, ok: false });
        continue;
      }
      const d = new Date(n.hora);
      const fecha = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      const hora = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
      const clave = `${fecha}|${hora}|${r.valor}|${r.moneda}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      const metodo = /mercado/i.test(n.app) ? 'Mercado pago' : n.app;
      // "Ingreso de dinero · X" se parece al de cualquier otra app: para esos solo cuenta que sea la misma cuenta
      const [dup] = buscarDuplicados([{ fecha, hora, valor: r.valor, moneda: r.moneda, concepto: r.propia ? '' : r.concepto, metodo }], comparables.filter((e) => !reclamados.has(e.id)));
      // Se descarta si es la misma operación (id, o importe+día con concepto/cuenta parecidos). Un "probable" de otra cuenta se carga.
      if (dup && (dup.exacto || dup.nivel === 'external_id')) {
        reclamados.add(dup.existente.id);
        avisoMov[n.hora] = dup.existente.id;
        yaCargadas++;
        log.push({ t: n.hora, app: n.app, texto, ok: true, concepto: `${r.concepto} (ya estaba cargado)`, valor: r.valor });
        continue;
      }
      // ¿Es la otra punta de una transferencia entre tus cuentas ya cargada? (con dirección: ver transferenciaQueCubre)
      const delBanco = cuentas.filter((x) => norm(x.nombre).includes(norm(n.app)) || norm(n.app).includes(norm(x.nombre))).map((x) => x.id);
      const transf = transferenciaQueCubre({ fecha, valor: r.valor, moneda: r.moneda }, delBanco, existentes, reclamados);
      if (transf) {
        reclamados.add(transf.id);
        avisoMov[n.hora] = transf.id;
        yaCargadas++;
        log.push({ t: n.hora, app: n.app, texto, ok: true, concepto: `${r.concepto} (ya estaba cargado como transferencia)`, valor: r.valor });
        continue;
      }
      const ars = convertir(r.valor, r.moneda, 'ARS', cotizaciones);
      // Con id propio para abrirlo al tocar la notificación y para responder "¿de qué cuenta vino?" (mismo formato que usa guardar)
      const id = useFinanzas.getState().nubeUid ? nuevoId() : `n-${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
      avisoMov[n.hora] = id;
      if (r.propia) entrantes.push({ movId: id, app: n.app, valor: r.valor, moneda: r.moneda, fecha });
      nuevos.push({
        id, fecha, hora, concepto: r.concepto, valor: r.valor, moneda: r.moneda, valorArs: ars === null ? null : Math.round(ars * 100) / 100,
        tipo: r.valor > 0 ? 'Ingreso' : 'Egreso', metodo, categoria: '', categoria2: '', origen: 'notificacion',
        cuotasCumplidas: null, cuotasTotales: null,
      });
      log.push({ t: n.hora, app: n.app, texto, ok: true, concepto: r.concepto, valor: r.valor });
    }

    if (nuevos.length) await guardar(...nuevos);
    if (entrantes.length) useFinanzas.setState((s) => ({ entrantes: [...s.entrantes, ...entrantes] }));
    await guardarAvisoMov(avisoMov);
    quitar(crudas.length); // recién ahora: si guardar fallara antes, las notificaciones siguen en la cola
    await AsyncStorage.setItem(LOG, JSON.stringify([...log.reverse(), ...(await leerLog())].slice(0, 30)));
    return { guardados: nuevos.length, sinReconocer: log.filter((x) => !x.ok).length, leidas: crudas.length, yaCargadas };
  }
}
