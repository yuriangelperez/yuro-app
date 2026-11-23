// Edge Function "mp-api": conectar, sincronizar y desconectar Mercado Pago (solo lectura de movimientos).
// Desplegar con "Verify JWT" ACTIVADO: la llama la app con la sesión del usuario.
// Secretos necesarios: MP_CLIENT_ID, MP_CLIENT_SECRET, STATE_SECRET, CRON_SECRET (SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya vienen).
//
// Sincronización diaria (acción "sincronizar-todos", sin la app abierta): la dispara pg_cron desde la base (migración
// 20261124000000_mp_diario.sql) con el header "x-cron-secret". Sin ese secreto exacto la acción no hace nada. Pasos:
//  1. Generá un texto largo al azar y guardalo como secreto de la función: supabase secrets set CRON_SECRET=<el texto>
//  2. Guardá el mismo texto en Vault (SQL Editor): select vault.create_secret('<el texto>', 'yuro_cron_secret');
//     y también la URL de la función y la anon key (la clave JWT "anon", no la publishable):
//     select vault.create_secret('https://<proyecto>.supabase.co/functions/v1/mp-api', 'yuro_mp_url');
//     select vault.create_secret('<anon key>', 'yuro_anon_key');
//  3. En Database > Extensions habilitá pg_cron y pg_net, y pegá la migración en el SQL Editor.
import { createClient } from 'npm:@supabase/supabase-js@2';

const MP = 'https://api.mercadopago.com';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (o: unknown) => new Response(JSON.stringify(o), { headers: { ...CORS, 'Content-Type': 'application/json' } });

const enc = new TextEncoder();
const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(clave: string, texto: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(texto)));
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { db: { schema: 'yuro' } });

type Conexion = { user_id: string; mp_user_id: number; access_token: string; refresh_token: string | null; expira_en: string | null; ultima_sync: string | null; created_at: string; reportes_procesados: string[]; ultimo_reporte_pedido: string | null };

const mp = (path: string, token: string, init?: RequestInit) =>
  fetch(`${MP}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init?.headers } });
const fallo = async (r: Response, que: string) => new Error(`${que}: Mercado Pago respondió ${r.status} ${(await r.text()).slice(0, 300)}`);

// El token dura ~6 meses: se renueva solo cuando falta poco.
async function tokenVigente(c: Conexion): Promise<string> {
  if (!c.expira_en || Date.parse(c.expira_en) - Date.now() > 24 * 3600_000) return c.access_token;
  if (!c.refresh_token) throw new Error('La conexión con Mercado Pago venció: volvé a conectarla');
  const r = await fetch(`${MP}/oauth/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: Deno.env.get('MP_CLIENT_ID'), client_secret: Deno.env.get('MP_CLIENT_SECRET'), grant_type: 'refresh_token', refresh_token: c.refresh_token }),
  });
  if (!r.ok) throw await fallo(r, 'No se pudo renovar la conexión, volvé a conectar Mercado Pago');
  const t = await r.json();
  await admin.from('conexiones_mp').update({
    access_token: t.access_token, refresh_token: t.refresh_token ?? c.refresh_token, expira_en: new Date(Date.now() + (t.expires_in ?? 15552000) * 1000).toISOString(),
  }).eq('user_id', c.user_id);
  return t.access_token;
}

// ───────── CSV del reporte "dinero en cuenta" ─────────

function parseCsv(texto: string): string[][] {
  texto = texto.replace(/^﻿/, '');
  const lineas = texto.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  const fuera = (l: string) => l.replace(/"[^"]*"/g, '');
  const sep = [',', ';', '\t'].map((d) => ({ d, n: lineas.reduce((a, l) => a + fuera(l).split(d).length - 1, 0) })).sort((x, y) => y.n - x.n)[0].d;
  const filas: string[][] = [];
  let fila: string[] = [], celda = '', comillas = false;
  const cierraCelda = () => { fila.push(celda); celda = ''; };
  const cierraFila = () => { cierraCelda(); if (fila.some((x) => x.trim())) filas.push(fila); fila = []; };
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (comillas) { if (ch === '"') { if (texto[i + 1] === '"') { celda += '"'; i++; } else comillas = false; } else celda += ch; }
    else if (ch === '"') comillas = true;
    else if (ch === sep) cierraCelda();
    else if (ch === '\n') cierraFila();
    else if (ch !== '\r') celda += ch;
  }
  if (celda || fila.length) cierraFila();
  return filas;
}

// El reporte trae fecha y hora con zona (ej. 2026-10-05T10:00:00Z o ...-04:00): se muestra en hora argentina.
const AR = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function fechaHoraAr(texto: string): { fecha: string; hora: string | null } {
  const conHora = /T\d{2}:\d{2}/.test(texto) || /\d{2}:\d{2}/.test(texto);
  const t = Date.parse(texto);
  if (!conHora || isNaN(t)) return { fecha: texto.slice(0, 10), hora: null };
  const p = Object.fromEntries(AR.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

const TRADUCCION: Record<string, string> = {
  // payout: transferencia a un CBU/CVU de otro banco o billetera. Casi siempre a otra cuenta tuya (ej. Naranja X), pero puede ser a un tercero: nombre neutral
  payment: 'Pago', refund: 'Devolución', payout: 'Transferencia enviada a CBU/CVU', chargeback: 'Contracargo', withdrawal: 'Retiro', transfer: 'Transferencia',
  asset_management: 'Rendimientos', shipping: 'Envío', fee: 'Comisión',
};
const humanizar = (d: string) => (d ? d.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Movimiento');
const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');

// Movimientos de reserva cuyo nombre Mercado Pago no informa: la app los muestra en "Revisar mis datos" para elegir la reserva con un toque.
// Mismo texto que src/mantenimiento.ts (RESERVA_SIN_NOMBRE): si se cambia acá, cambiarlo allá.
const RESERVA_SIN_NOMBRE = { retirado: 'Dinero retirado de una reserva', reservado: 'Dinero reservado en una reserva' };

// Nombres que generaba la versión anterior y que no dicen qué fue: si el usuario no los tocó, una reimportación los corrige
const GENERICO_VIEJO = /^(mercado pago · (retiro a cuenta bancaria|rendimientos)|cobro( varios)?|pago( varios)?|transferencia enviada a tu cuenta|dinero (retirado de|reservado en) una reserva)$/i;

// Reserva de Mercado Pago ("pote"): los movimientos con reservas son pagos "partition_transfer" cuyo external_reference es
// POTS3_<uuid de la reserva>_<código>_<0 reservado | 1 retirado>_0. Mercado Pago no da el nombre, pero el uuid es fijo por reserva:
// se guarda en la cuenta (cuentas.mp_reserva_id) la primera vez que el usuario elige cuál es, y de ahí en más se reconoce sola.
const POTE = /^POTS\d*_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_/i;

// Busca en el detalle de la operación el nombre de una reserva ("Dinero reservado Gastos", "Dinero retirado NO TOCAR", "Reserva Transporte")
function nombreReserva(textos: unknown[]): string | undefined {
  for (const t of textos) {
    if (typeof t !== 'string' || !t.trim()) continue;
    const m = t.match(/dinero\s+(?:reservado|retirado)\s+(?:de\s+|en\s+)?(.+)/i) ?? t.match(/\breserva(?:s)?\b\s*(?:[:\-–]\s*)?(?:de\s+)?(.+)/i);
    if (m && m[1].trim()) return m[1].trim().slice(0, 60);
  }
  return undefined;
}

// El reporte solo dice "payment" + un número. Para saber qué fue (comercio, persona) se consulta cada pago, con un tope por sincronización.
// crudo: los campos del detalle que sirven para el diagnóstico (sin datos de pago ni tokens)
type Detalle = { titulo?: string; contraparte?: string; qr?: boolean; transferencia?: boolean; reserva?: string; pote?: string; particion?: boolean; enviadaAPersona?: boolean; crudo?: Record<string, unknown> };
async function detalles(ids: string[], token: string, miId: number): Promise<Map<string, Detalle>> {
  const out = new Map<string, Detalle>();
  const usuarios = new Map<string, string | undefined>();
  const nombreDe = async (id: string | number | undefined) => {
    if (!id || String(id) === String(miId)) return undefined;
    const k = String(id);
    if (!usuarios.has(k)) {
      const r = await mp(`/users/${k}`, token);
      const u = r.ok ? await r.json() : null;
      usuarios.set(k, u ? ([u.first_name, u.last_name].filter(Boolean).join(' ') || u.nickname) : undefined);
    }
    return usuarios.get(k);
  };
  const unicos = [...new Set(ids)].slice(0, 80);
  for (let i = 0; i < unicos.length; i += 5) {
    await Promise.all(unicos.slice(i, i + 5).map(async (id) => {
      try {
        const r = await mp(`/v1/payments/${id}`, token);
        if (!r.ok) return;
        const p = await r.json();
        const titulo = [p.description, p.additional_info?.items?.[0]?.title, p.statement_descriptor].find((x) => typeof x === 'string' && x.trim() && !/^(pago|payment)$/i.test(x.trim()));
        const yoPago = String(p.payer?.id) === String(miId);
        const otro = yoPago
          ? await nombreDe(p.collector_id ?? p.collector?.id)
          : [p.payer?.first_name, p.payer?.last_name].filter(Boolean).join(' ') || p.payer?.email?.split('@')[0] || (await nombreDe(p.payer?.id));
        const qr = /qr/i.test(String(p.point_of_interaction?.type ?? ''));
        const transferencia = p.operation_type === 'money_transfer' || p.payment_type_id === 'bank_transfer' || p.payment_method_id === 'account_money' && !titulo && !qr;
        const items = (p.additional_info?.items ?? []) as { title?: string; description?: string }[];
        const reserva = nombreReserva([p.description, p.statement_descriptor, ...items.flatMap((x) => [x.title, x.description]), p.external_reference, p.metadata ? JSON.stringify(p.metadata) : '']);
        const crudo = {
          description: p.description, operation_type: p.operation_type, payment_type_id: p.payment_type_id, payment_method_id: p.payment_method_id,
          status: p.status, status_detail: p.status_detail, external_reference: p.external_reference, statement_descriptor: p.statement_descriptor,
          metadata: p.metadata, items: items.map((x) => ({ title: x.title, description: x.description })),
          poi_type: p.point_of_interaction?.type, poi_subtype: p.point_of_interaction?.sub_type, yo_pago: yoPago, hay_contraparte: !!otro,
        };
        const pote = String(p.external_reference ?? '').match(POTE)?.[1]?.toLowerCase();
        const particion = p.operation_type === 'partition_transfer' || !!pote;
        // Transferencia a otro usuario de Mercado Pago: el detalle no trae el nombre y dice "Varios" (en el resumen es "Transferencia enviada <persona>")
        const enviadaAPersona = p.operation_type === 'money_transfer' && /PSP_TRANSFER/i.test(String(p.point_of_interaction?.type ?? ''));
        out.set(id, { titulo: titulo?.trim(), contraparte: otro || undefined, qr, transferencia, reserva, pote, particion, enviadaAPersona, crudo });
      } catch { /* sin detalle: queda el nombre genérico */ }
    }));
  }
  return out;
}

// Mismo texto que el resumen de cuenta de Mercado Pago ("Transferencia recibida Juan Perez", "Pago con QR Kiosco"…),
// para que la IA y el usuario vean lo mismo que en la app de Mercado Pago. El detalle que escribió quien pagó va al final.
function conceptoMp(desc: string, valor: number, d: Detalle | undefined, generico: string): string {
  const con = (base: string, nombre?: string) => [base, nombre].filter(Boolean).join(' ');
  let base: string;
  if (desc === 'refund') base = con('Devolución de pago', d?.contraparte ?? d?.titulo);
  else if (desc === 'chargeback') base = con('Contracargo', d?.contraparte ?? d?.titulo);
  // Plata que entra o sale de una reserva de Mercado Pago ("Dinero retirado/reservado X" en el resumen)
  else if (desc === 'payment' && d && (d.particion || (!d.contraparte && !d.titulo && !d.qr && !d.enviadaAPersona))) {
    if (d.reserva) return valor > 0 ? `Dinero retirado ${d.reserva}` : `Dinero reservado ${d.reserva}`;
    return valor > 0 ? RESERVA_SIN_NOMBRE.retirado : RESERVA_SIN_NOMBRE.reservado;
  } else if (desc === 'payment' && d) {
    if (valor > 0) base = d.contraparte ? con('Transferencia recibida', d.contraparte) : con('Cobro', d.titulo);
    else if (d.qr) base = con('Pago con QR', d.titulo ?? d.contraparte);
    else if (d.transferencia && d.contraparte) base = con('Transferencia enviada', d.contraparte);
    else if (d.enviadaAPersona) return con('Transferencia enviada', d.contraparte); // sin el "Varios" que pone Mercado Pago
    else base = con('Pago', d.contraparte ?? d.titulo);
    if (d.titulo && !base.includes(d.titulo)) base += ` · ${d.titulo}`;
    return base;
  } else if (desc === 'payout' || desc === 'asset_management') return generico; // "Transferencia enviada a CBU/CVU", "Rendimientos"
  else return `Mercado Pago · ${generico}`;
  return base;
}

// ¿El nombre quedó genérico? (no dice persona ni comercio): esas filas van al diagnóstico para ver qué trae Mercado Pago
const esGenerico = (concepto: string, desc: string) => desc === 'payout' || /^(cobro|pago)( varios)?$/i.test(concepto) || /^Mercado Pago · /.test(concepto);

// ───────── Diagnóstico ─────────
// Se guardan en yuro.mp_diagnostico (la fila completa del CSV y el detalle de la operación) para ver el formato real:
//  - las filas "reserve_for…", que no se importan (pueden ser tus reservas o retenciones de Mercado Pago, ej. una disputa);
//  - las que quedaron con nombre genérico (payout, "Cobro", "Pago", reservas sin nombre).
type FilaReserva = { sourceId: string; recordType: string; description: string; fecha: string; importe: number; fila: Record<string, string>; detalle?: Record<string, unknown> };
const MAX_DETALLES_DIAG = 5; // consultas a la API por sincronización (alcanza para ver el formato)

async function detalleOperacion(id: string, token: string): Promise<Record<string, unknown>> {
  if (!/^\d+$/.test(id)) return { consultado: false, motivo: 'id no numérico' };
  const r = await mp(`/v1/payments/${id}`, token);
  if (!r.ok) return { consultado: true, endpoint: 'payments', status: r.status };
  const p = await r.json();
  // Solo los campos que pueden decir qué fue la operación (no se guarda la respuesta entera)
  return {
    consultado: true, endpoint: 'payments', status: r.status,
    description: p.description, operation_type: p.operation_type, payment_type_id: p.payment_type_id, payment_method_id: p.payment_method_id,
    status_pago: p.status, status_detail: p.status_detail, external_reference: p.external_reference, statement_descriptor: p.statement_descriptor,
    metadata: p.metadata, items: p.additional_info?.items?.map((x: { title?: string; description?: string }) => ({ title: x.title, description: x.description })),
    poi_type: p.point_of_interaction?.type, poi_subtype: p.point_of_interaction?.sub_type,
  };
}

async function guardarDiagnostico(uid: string, filas: FilaReserva[], token: string) {
  if (!filas.length) return;
  try {
    // Las que ya traen el detalle (de la consulta de pagos) no se vuelven a pedir; al resto se le consulta a lo sumo MAX_DETALLES_DIAG
    const conDetalle = new Set(filas.filter((f) => f.sourceId && !f.detalle).slice(0, MAX_DETALLES_DIAG).map((f) => f.sourceId));
    const detalles = new Map<string, Record<string, unknown>>();
    for (const id of conDetalle) detalles.set(id, await detalleOperacion(id, token).catch((e) => ({ consultado: true, error: String(e).slice(0, 200) })));
    const { error } = await admin.from('mp_diagnostico').upsert(filas.slice(0, 200).map((f) => {
      const detalle = f.detalle ?? detalles.get(f.sourceId);
      return { user_id: uid, source_id: f.sourceId, record_type: f.recordType, description: f.description, fecha: f.fecha, importe: f.importe, fila: f.fila, ...(detalle ? { detalle } : {}) };
    }), { onConflict: 'user_id,source_id,description,importe' });
    if (error) console.error('mp_diagnostico:', error.message); // sin la migración la tabla no existe: no frena la sincronización
  } catch (e) {
    console.error('mp_diagnostico:', e instanceof Error ? e.message : e);
  }
}

async function importarCsv(uid: string, texto: string, token: string, miId: number): Promise<{ nuevos: number; actualizados: number }> {
  const filas = parseCsv(texto);
  const cab = filas[0]?.map((h) => h.trim().toUpperCase()) ?? [];
  const col = (n: string) => cab.indexOf(n);
  const [iFecha, iCred, iDeb] = [col('DATE'), col('NET_CREDIT_AMOUNT'), col('NET_DEBIT_AMOUNT')];
  if (iFecha < 0 || iCred < 0 || iDeb < 0) throw new Error(`El reporte no trae las columnas esperadas (DATE, NET_CREDIT_AMOUNT, NET_DEBIT_AMOUNT). Encabezados: ${cab.join(', ').slice(0, 200)}`);
  const [iId, iTipo, iDesc] = [col('SOURCE_ID'), col('RECORD_TYPE'), col('DESCRIPTION')];

  type Fila = { fecha: string; hora: string | null; clave: string; id: string; tipoReg: string; desc: string; valor: number };
  const candidatas: Fila[] = [];
  const diagnostico: FilaReserva[] = [];
  const filaCsv = new Map<Fila, Record<string, string>>(); // la fila completa del reporte, para el diagnóstico
  for (const f of filas.slice(1)) {
    const bruta = f[iFecha] ?? '';
    const clave = bruta.slice(0, 10); // la clave anti-duplicados sigue usando el texto del reporte
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clave)) continue;
    const tipoReg = (iTipo >= 0 ? f[iTipo] : '').toLowerCase();
    const desc = iDesc >= 0 ? (f[iDesc] ?? '').trim() : '';
    const sinId = !(iId >= 0 && (f[iId] ?? '').trim());
    // saldos y totales no son movimientos (el reporte los trae como filas de "saldo": con o sin etiqueta, pero nunca con id de operación ni descripción)
    if (/balance|total/.test(tipoReg) || /balance|total/i.test(desc) || (sinId && !desc)) continue;
    const valor = Math.round(((parseFloat(f[iCred]) || 0) - (parseFloat(f[iDeb]) || 0)) * 100) / 100;
    if (desc.toLowerCase().startsWith('reserve_for')) { // todavía no se importan: se guardan para el diagnóstico (ver arriba)
      diagnostico.push({ sourceId: iId >= 0 ? (f[iId] ?? '').trim() : '', recordType: tipoReg, description: desc, fecha: fechaHoraAr(bruta).fecha, importe: valor, fila: Object.fromEntries(cab.map((h, i) => [h, (f[i] ?? '').slice(0, 200)])) });
      continue;
    }
    if (!valor) continue;
    const { fecha, hora } = fechaHoraAr(bruta);
    const cand: Fila = { fecha, hora, clave, id: iId >= 0 ? f[iId].trim() : '', tipoReg, desc, valor };
    candidatas.push(cand);
    filaCsv.set(cand, Object.fromEntries(cab.map((h, i) => [h, (f[i] ?? '').slice(0, 200)])));
  }
  const info = await detalles(candidatas.filter((c) => /^\d+$/.test(c.id) && ['payment', 'refund', 'chargeback'].includes(c.desc.toLowerCase())).map((c) => c.id), token, miId);

  // Cuentas del usuario: la billetera de Mercado Pago y sus reservas, para pasar "Dinero reservado/retirado X" a transferencias.
  // select('*') a propósito: la columna es_reserva puede no existir todavía (migración 20261123); sin ella se decide por el nombre.
  const { data: ctas } = await admin.from('cuentas').select('*').eq('user_id', uid);
  type Cta = { id: string; nombre: string; proveedor_id: string | null; activa: boolean; es_reserva?: boolean | null; mp_reserva_id?: string | null };
  const cuentas = ((ctas ?? []) as Cta[]).filter((c) => c.activa !== false);
  const esReserva = (c: Cta) => (typeof c.es_reserva === 'boolean' ? c.es_reserva : /reserva/i.test(c.nombre));
  const billetera = cuentas.find((c) => !esReserva(c) && norm(c.nombre) === 'mercado pago') ?? cuentas.find((c) => !esReserva(c) && c.proveedor_id === 'mercadopago');
  // La reserva cuyo nombre termina en (o contiene) el de Mercado Pago, sin mayúsculas ni tildes: "Transporte" → "MP - Reserva - Transporte".
  // Si hay más de una que coincide, no se adivina.
  const reservaDe = (nombre: string): Cta | undefined => {
    const x = norm(nombre);
    if (!x) return undefined;
    const reservas = cuentas.filter(esReserva);
    const terminan = reservas.filter((c) => norm(c.nombre).endsWith(x));
    if (terminan.length === 1) return terminan[0];
    const contienen = reservas.filter((c) => norm(c.nombre).includes(x));
    return contienen.length === 1 ? contienen[0] : undefined;
  };

  // Reserva de cada "pote" de Mercado Pago: la que tiene ese uuid guardado (cuentas.mp_reserva_id) o, si la columna todavía no existe,
  // la de una transferencia anterior con ese uuid en el external_id (la que eligió el usuario en Revisar)
  const porPote = new Map<string, Cta>();
  for (const c of cuentas) if (c.mp_reserva_id && esReserva(c)) porPote.set(c.mp_reserva_id.toLowerCase(), c);
  const { data: conPote } = await admin.from('movimientos').select('external_id,cuenta_id,cuenta_destino_id').eq('user_id', uid).eq('origen', 'mercadopago').eq('tipo', 'Transferencia').like('external_id', '%|pote:%').limit(2000);
  for (const x of conPote ?? []) {
    const pote = String(x.external_id).match(/\|pote:([0-9a-f-]{36})/)?.[1];
    const reserva = cuentas.find((c) => esReserva(c) && (c.id === x.cuenta_id || c.id === x.cuenta_destino_id));
    if (pote && reserva && !porPote.has(pote)) porPote.set(pote, reserva);
  }
  // "MP - Reserva - Transporte" → "Transporte" (como lo nombra el resumen de Mercado Pago)
  const nombreCorto = (n: string) => n.replace(/^.*\breserva\s*[-–:]\s*/i, '').trim() || n;

  const veces = new Map<string, number>();
  const nuevas: Record<string, unknown>[] = [];
  const valorCsv = new Map<Record<string, unknown>, number>(); // importe con signo del reporte (una transferencia guarda el monto positivo)
  for (const c of candidatas) {
    const base = `mp|${c.id}|${c.tipoReg}|${c.desc}|${c.clave}|${c.valor}`;
    const k = veces.get(base) ?? 0;
    veces.set(base, k + 1);
    const d = info.get(c.id);
    const generico = TRADUCCION[c.desc.toLowerCase()] ?? humanizar(c.desc);
    const concepto = conceptoMp(c.desc.toLowerCase(), c.valor, d, generico);
    const fila: Record<string, unknown> = {
      user_id: uid, fecha: c.fecha, hora: c.hora, concepto, valor: c.valor, moneda: 'ARS', valor_ars: c.valor,
      tipo: c.valor > 0 ? 'Ingreso' : 'Egreso', metodo: 'Mercado pago', categoria: '', categoria2: '', origen: 'mercadopago',
      // el uuid de la reserva va al final: no cambia la clave anti-duplicados (id + tipo + importe) y la app lo usa para agrupar en Revisar
      external_id: `${base}|${k}${d?.pote ? `|pote:${d.pote}` : ''}`,
    };
    // Reserva identificada: transferencia entre la billetera y esa reserva (reservado: billetera → reserva; retirado: reserva → billetera)
    const reserva = (d?.pote ? porPote.get(d.pote) : undefined) ?? (d?.reserva ? reservaDe(d.reserva) : undefined);
    if (reserva && billetera && /^Dinero (reservado|retirado) /.test(concepto)) {
      const [origen, destino] = c.valor < 0 ? [billetera, reserva] : [reserva, billetera];
      const monto = Math.abs(c.valor);
      Object.assign(fila, {
        concepto: `Dinero ${c.valor < 0 ? 'reservado' : 'retirado'} ${d?.reserva ?? nombreCorto(reserva.nombre)}`,
        tipo: 'Transferencia', valor: monto, valor_ars: monto, metodo: origen.nombre, cuenta_id: origen.id, cuenta_destino_id: destino.id,
      });
    }
    valorCsv.set(fila, c.valor);
    nuevas.push(fila);
    if (esGenerico(concepto, c.desc.toLowerCase()) || concepto.startsWith('Dinero ')) {
      diagnostico.push({ sourceId: c.id, recordType: c.tipoReg, description: c.desc || concepto, fecha: c.fecha, importe: c.valor, fila: filaCsv.get(c) ?? {}, ...(d?.crudo ? { detalle: { ...d.crudo, concepto_importado: concepto, reserva_detectada: d.reserva ?? null } } : {}) });
    }
  }
  await guardarDiagnostico(uid, diagnostico, token);
  if (!nuevas.length) return { nuevos: 0, actualizados: 0 };

  // El id de operación manda: si esa operación ya se importó (aunque en otro reporte, con otra fecha/hora por zona horaria, o ya la hayas
  // renombrado o convertido en transferencia) no se vuelve a crear. Se compara id + tipo + importe, sin mirar fecha ni nombre.
  const claveOp = (ext: string) => { const p = ext.split('|'); return p[1] && /^\d+$/.test(p[1]) ? `${p[1]}|${p[3]}|${p[5]}` : null; };
  const { data: yaImportados } = await admin.from('movimientos').select('id,external_id,concepto,tipo,categoria').eq('user_id', uid).eq('origen', 'mercadopago').not('external_id', 'is', null).limit(50000);
  type Previo = { id: string; external_id: string; concepto: string; tipo: string; categoria: string | null };
  const existentes = new Map<string, Previo[]>();
  for (const x of (yaImportados ?? []) as Previo[]) { const k = claveOp(String(x.external_id)); if (k) existentes.set(k, [...(existentes.get(k) ?? []), x]); }
  // Si ya estaba importada con un nombre genérico de la versión anterior y no la tocaste (sin categoría, sigue siendo ingreso o gasto),
  // se corrige con el nombre nuevo (y pasa a transferencia si se identificó la reserva). Lo que editaste no se toca.
  const actualizar: { id: string; cambios: Record<string, unknown> }[] = [];
  for (let i = nuevas.length - 1; i >= 0; i--) {
    const k = claveOp(String(nuevas[i].external_id));
    const lista = k ? existentes.get(k) : undefined;
    if (!lista?.length) continue;
    const previo = lista.shift()!;
    const n = nuevas[i];
    const sinTocar = GENERICO_VIEJO.test(previo.concepto.trim()) && !previo.categoria && (previo.tipo === 'Ingreso' || previo.tipo === 'Egreso');
    if (sinTocar && (n.concepto !== previo.concepto || n.tipo !== previo.tipo || n.external_id !== previo.external_id)) {
      actualizar.push({ id: previo.id, cambios: {
        concepto: n.concepto, tipo: n.tipo, valor: n.valor, valor_ars: n.valor_ars, metodo: n.metodo, external_id: n.external_id,
        ...(n.tipo === 'Transferencia' ? { cuenta_id: n.cuenta_id, cuenta_destino_id: n.cuenta_destino_id } : {}),
      } });
    }
    nuevas.splice(i, 1);
  }
  for (const a of actualizar) {
    const { error } = await admin.from('movimientos').update(a.cambios).eq('id', a.id).eq('user_id', uid);
    if (error) throw new Error(error.message);
  }
  if (!nuevas.length) return { nuevos: 0, actualizados: actualizar.length };

  // Si ya cargaste a mano ese mismo movimiento no se duplica. Cada manual cubre un solo movimiento del reporte. Cuenta como "el mismo":
  //  1) mismo importe, método Mercado Pago (o sin método) y misma fecha o un día de diferencia (el reporte a veces acredita al día siguiente);
  //  2) mismo importe y día, y a menos de 30 minutos, aunque lo hayas cargado en otra cuenta (ej. un pago de Mercado Pago anotado como Efectivo);
  //  3) una transferencia entre tus cuentas que toca Mercado Pago por ese importe (ej. sacaste plata de una reserva): es la misma plata.
  // Los que llegaron por notificación sí pasan: el trigger yuro.mp_asociar los vincula al id de Mercado Pago en vez de crear otro.
  const dia = 86400000;
  const fechas = nuevas.map((n) => n.fecha as string).sort();
  const desde = new Date(Date.parse(fechas[0]) - dia).toISOString().slice(0, 10);
  const hasta = new Date(Date.parse(fechas[fechas.length - 1]) + dia).toISOString().slice(0, 10);
  const mpIds = new Set(cuentas.filter((c) => c.proveedor_id === 'mercadopago').map((c) => c.id));
  if (billetera) mpIds.add(billetera.id);
  const { data: previos } = await admin.from('movimientos').select('fecha,hora,valor,metodo,tipo,cuenta_id,cuenta_destino_id').eq('user_id', uid).not('origen', 'in', '(mercadopago,notificacion)').gte('fecha', desde).lte('fecha', hasta);
  const minutos = (h: unknown) => (typeof h === 'string' && /^\d{2}:\d{2}/.test(h) ? +h.slice(0, 2) * 60 + +h.slice(3, 5) : null);
  const manuales = (previos ?? []).map((p) => ({
    fecha: p.fecha as string, hora: minutos(p.hora), valor: Number(p.valor), tipo: String(p.tipo), usado: false,
    mp: !String(p.metodo ?? '').trim() || /mercado/i.test(String(p.metodo)),
    entraEnMp: mpIds.has(String(p.cuenta_destino_id)), saleDeMp: mpIds.has(String(p.cuenta_id)),
  }));
  const aInsertar = nuevas.filter((n) => {
    const t = Date.parse(n.fecha as string);
    const v = valorCsv.get(n) ?? (n.valor as number); // con signo: positivo entra a Mercado Pago, negativo sale
    const hn = minutos(n.hora);
    const esTransf = (x: (typeof manuales)[number]) => x.tipo === 'Transferencia' && x.fecha === n.fecha && Math.abs(x.valor) === Math.abs(v) && (v > 0 ? x.entraEnMp : x.saleDeMp);
    const mismoPago = (x: (typeof manuales)[number]) => x.tipo !== 'Transferencia' && x.valor === v;
    const m = manuales.find((x) => !x.usado && esTransf(x))
      ?? manuales.find((x) => !x.usado && mismoPago(x) && x.mp && x.fecha === n.fecha)
      ?? manuales.find((x) => !x.usado && mismoPago(x) && x.fecha === n.fecha && hn !== null && x.hora !== null && Math.abs(x.hora - hn) <= 30)
      ?? manuales.find((x) => !x.usado && mismoPago(x) && x.mp && Math.abs(Date.parse(x.fecha) - t) <= dia);
    if (m) { m.usado = true; return false; }
    return true;
  });

  for (let i = 0; i < aInsertar.length; i += 500) {
    const { error } = await admin.from('movimientos').upsert(aInsertar.slice(i, i + 500), { onConflict: 'user_id,origen,external_id', ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  return { nuevos: aInsertar.length, actualizados: actualizar.length };
}

// ───────── Acciones ─────────

// Con ':' o '/' para que 'http://localhost.sitio-ajeno.com' no pase la validación
const VOLVER_OK = ['yuro://', 'exp://', 'http://localhost:', 'http://localhost/'];

async function conectar(uid: string, volver: string) {
  if (!VOLVER_OK.some((p) => volver.startsWith(p))) throw new Error('Destino de regreso no permitido');
  const secreto = Deno.env.get('STATE_SECRET')!;
  const payload = b64u(enc.encode(JSON.stringify({ u: uid, v: volver, e: Date.now() + 10 * 60_000 })));
  const state = `${payload}.${await hmac(secreto, payload)}`;
  const verifier = await hmac(secreto, `pkce|${state}`);
  const challenge = b64u(await crypto.subtle.digest('SHA-256', enc.encode(verifier)));
  const q = new URLSearchParams({
    client_id: Deno.env.get('MP_CLIENT_ID')!, response_type: 'code', platform_id: 'mp', state,
    redirect_uri: `${Deno.env.get('SUPABASE_URL')}/functions/v1/mp-callback`, code_challenge: challenge, code_challenge_method: 'S256',
  });
  return { url: `https://auth.mercadopago.com/authorization?${q}` };
}

// Mercado Pago genera el reporte de forma asíncrona: una llamada lo pide y las siguientes lo descargan cuando está listo.
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
async function sincronizar(uid: string, desdeFecha?: string, hastaFecha?: string) {
  const { data } = await admin.from('conexiones_mp').select('*').eq('user_id', uid).maybeSingle();
  if (!data) throw new Error('Mercado Pago no está conectado');
  const con = data as Conexion;
  const token = await tokenVigente(con);

  const rl = await mp('/v1/account/release_report/list', token);
  if (!rl.ok) throw await fallo(rl, 'No se pudo listar los reportes');
  const lista = (await rl.json()) as { file_name?: string; date_created?: string }[];

  let nuevos = 0, actualizados = 0;
  const hechos: string[] = [];
  for (const r of Array.isArray(lista) ? lista : []) {
    const f = r.file_name;
    if (!f || con.reportes_procesados.includes(f)) continue;
    const creado = Date.parse(r.date_created ?? '');
    if (!isNaN(creado) && creado < Date.parse(con.created_at) - 60_000) continue; // reportes viejos, anteriores a conectar
    const d = await mp(`/v1/account/release_report/${encodeURIComponent(f)}`, token);
    if (!d.ok) continue; // todavía se está generando
    const imp = await importarCsv(uid, await d.text(), token, con.mp_user_id);
    nuevos += imp.nuevos;
    actualizados += imp.actualizados;
    hechos.push(f);
  }
  if (hechos.length) await admin.from('conexiones_mp').update({ reportes_procesados: [...con.reportes_procesados, ...hechos], ultima_sync: new Date().toISOString() }).eq('user_id', uid);

  // Un reporte solo cubre hasta el momento en que se pidió: siempre se pide uno nuevo para tener lo más reciente
  // (salvo que ya se haya pedido hace menos de 5 minutos y todavía se esté esperando).
  let pidio = false;
  // Con "desdeFecha" (YYYY-MM-DD, hora argentina) se pide un reporte desde ese día aunque ya hayas sincronizado: sirve para traer lo anterior (ej. todo el mes).
  // "hastaFecha" (opcional) corta el reporte al final de ese día; sin ella, hasta ahora.
  const desdeElegido = desdeFecha && FECHA.test(desdeFecha) ? Date.parse(`${desdeFecha}T00:00:00-03:00`) : NaN;
  const hastaElegido = hastaFecha && FECHA.test(hastaFecha) ? Date.parse(`${hastaFecha}T23:59:59-03:00`) : NaN;
  if (!isNaN(desdeElegido) && desdeElegido > Date.now()) throw new Error('La fecha "desde" no puede ser futura');
  if (!isNaN(desdeElegido) && !isNaN(hastaElegido) && hastaElegido < desdeElegido) throw new Error('La fecha "hasta" tiene que ser igual o posterior a "desde"');
  const hacePoco = isNaN(desdeElegido) && !!con.ultimo_reporte_pedido && Date.now() - Date.parse(con.ultimo_reporte_pedido) < 5 * 60_000;
  if (!hacePoco) {
    const desde = !isNaN(desdeElegido) ? desdeElegido : con.ultima_sync ? Date.parse(con.ultima_sync) - 2 * 86400_000 : Date.now() - 30 * 86400_000;
    const hasta = !isNaN(hastaElegido) && !isNaN(desdeElegido) ? Math.min(hastaElegido, Date.now()) : Date.now();
    const iso = (t: number) => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
    const p = await mp('/v1/account/release_report', token, { method: 'POST', body: JSON.stringify({ begin_date: iso(desde), end_date: iso(hasta) }) });
    if (!p.ok && p.status !== 202) throw await fallo(p, 'No se pudo pedir el reporte');
    await admin.from('conexiones_mp').update({ ultimo_reporte_pedido: new Date().toISOString() }).eq('user_id', uid);
    pidio = true;
  }
  return { nuevos, actualizados, estado: hechos.length ? 'ok' : pidio || hacePoco ? 'generando' : 'ok', pidioNuevo: pidio };
}

// Comparación en tiempo constante: no deja adivinar el secreto midiendo cuánto tarda la respuesta
function mismoSecreto(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  let dif = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) dif |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return dif === 0;
}

// Sincronización diaria de todas las conexiones (la llama pg_cron): para cada usuario importa los reportes listos y pide uno nuevo.
// Mercado Pago arma el reporte con demora: lo que se pide en esta pasada lo levanta la siguiente (el cron corre dos veces seguidas) o la app al abrirse.
async function sincronizarTodos() {
  const { data, error } = await admin.from('conexiones_mp').select('user_id');
  if (error) throw new Error(error.message);
  let nuevos = 0, fallidas = 0;
  for (const c of data ?? []) {
    try { nuevos += (await sincronizar(String(c.user_id))).nuevos; } catch (e) { fallidas++; console.error('sincronizar-todos:', e instanceof Error ? e.message : e); }
  }
  return { conexiones: data?.length ?? 0, nuevos, fallidas };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const body = await req.json();
    const { accion, volver, desde, hasta } = body ?? {};
    if (accion === 'sincronizar-todos') {
      const secreto = Deno.env.get('CRON_SECRET') ?? '';
      // Sin el secreto configurado (o con uno corto) la acción queda apagada
      if (secreto.length < 24 || !mismoSecreto(req.headers.get('x-cron-secret') ?? '', secreto)) return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401, headers: { ...CORS, 'Content-Type': 'application/json' } });
      return json(await sincronizarTodos());
    }
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    const { data: u } = await admin.auth.getUser(token);
    if (!u.user) return json({ error: 'Sesión inválida' });
    if (accion === 'conectar') return json(await conectar(u.user.id, String(volver ?? '')));
    if (accion === 'sincronizar') return json(await sincronizar(u.user.id, typeof desde === 'string' ? desde : undefined, typeof hasta === 'string' ? hasta : undefined));
    // "Empezar de cero" en la app: la conexión se conserva, pero se borra el diagnóstico y la sincronización automática arranca desde ahora
    // (si no, al abrir la app volverían solos los últimos días). Con "Traer este mes" o un rango se vuelve a importar lo que quieras.
    if (accion === 'reiniciar') {
      await admin.from('mp_diagnostico').delete().eq('user_id', u.user.id); // sin la migración la tabla no existe: no importa
      const { error } = await admin.from('conexiones_mp').update({ ultima_sync: new Date().toISOString(), ultimo_reporte_pedido: null }).eq('user_id', u.user.id);
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }
    if (accion === 'desconectar') {
      await admin.from('conexiones_mp').delete().eq('user_id', u.user.id);
      return json({ ok: true });
    }
    return json({ error: 'Acción desconocida' });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) });
  }
});
