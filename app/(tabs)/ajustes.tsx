import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { avisar, confirmar, mensajeError } from '../../src/alerta';
import { abrirAjustes, tieneAcceso } from '../../modules/yuro-notificaciones';
import { borrarLog, type EntradaLog, hayServicio, leerLog, procesarNotificaciones } from '../../src/notificaciones';
import { conectarMp, desconectarMp, type EstadoMp, estadoMp, reiniciarMp, sincronizarMp } from '../../src/mp';
import { entrarConGoogle, salir, useSesion } from '../../src/auth';
import BloqueoAjustes from '../../src/BloqueoAjustes';
import { exportarExcel, exportarRespaldo } from '../../src/exportar';
import { nube } from '../../src/nube';
import { type FuenteUsd, useFinanzas } from '../../src/store';
import { c } from '../../src/theme';
import { mesAnterior, rangoMes, validarRango } from '../../src/rangosMp';
import { Card, centrado, Chip, EstadoSync, MAX_FORM, MenuGrupo, MenuItem, s, SelectorFecha, SelectorMoneda, tap, Titulo } from '../../src/ui';
import { fechaCorta, hoyYmd, mesActual, money, parseMonto } from '../../src/util';

const FUENTES: { f: FuenteUsd; label: string }[] = [
  { f: 'blue', label: 'Blue' },
  { f: 'oficial', label: 'Oficial' },
  { f: 'bolsa', label: 'MEP' },
];

const Cotizacion = ({ m }: { m: 'USD' | 'USDT' }) => {
  const valor = useFinanzas((st) => st.cotizaciones[m]);
  const setCotizacion = useFinanzas((st) => st.setCotizacion);
  const [texto, setTexto] = useState('');
  const guardar = () => {
    const n = parseMonto(texto);
    if (n && n > 0) setCotizacion(m, n);
    setTexto('');
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
      <Text style={{ color: c.text, fontWeight: '700', width: 56 }}>1 {m}</Text>
      <Text style={{ color: c.muted, marginRight: 8 }}>=</Text>
      <TextInput
        style={{ flex: 1, backgroundColor: c.card2, color: c.text, borderRadius: 10, padding: 10 }}
        placeholder={valor ? money(valor) : 'Sin cotización'}
        placeholderTextColor={valor ? c.text : c.muted}
        keyboardType="decimal-pad"
        value={texto}
        onChangeText={setTexto}
        returnKeyType="done"
        onSubmitEditing={guardar}
        onBlur={guardar}
      />
    </View>
  );
};

const Cuenta = () => {
  const sesion = useSesion();
  const { nubeUid, conectarNube, desconectarNube, sincronizar, sincronizando, url, token } = useFinanzas();
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const correr = async (f: () => Promise<void>) => {
    tap(true);
    setError(null);
    setTrabajando(true);
    try { await f(); } catch (e) { setError(mensajeError(e)); }
    setTrabajando(false);
  };
  const migrar = () => correr(async () => {
    const hayNube = await nube.tieneDatos();
    if (hayNube && !(await confirmar('Tu cuenta ya tiene datos', 'Se van a bajar los de la nube y se reemplazan los de este teléfono. Lo que tengas solo acá se pierde.', 'Reemplazar'))) return;
    await conectarNube({ subirLocal: !hayNube });
    avisar(hayNube ? 'Listo: datos bajados de la nube.' : 'Listo: tus datos ya están en la nube.');
  });
  const cerrar = async () => {
    tap();
    if (!(await confirmar('¿Cerrar sesión?', nubeUid ? 'Tus datos quedan guardados en tu cuenta; este teléfono se vacía hasta que vuelvas a entrar.' : 'Vas a salir de tu cuenta.', 'Salir'))) return;
    await correr(async () => {
      if (nubeUid) {
        await sincronizar();
        if (useFinanzas.getState().pendientes.length) throw new Error('Hay cambios sin subir. Conectate a internet y reintentá para no perderlos.');
        desconectarNube();
      }
      await salir();
      useFinanzas.getState().setModoLocal(false); // al cerrar sesión se vuelve a pedir el login
    });
  };
  const ocupado = trabajando || sincronizando;
  const otraCuenta = !!sesion && !!nubeUid && sesion.user.id !== nubeUid;
  const boton = { padding: 14, borderRadius: 14, alignItems: 'center', marginTop: 8 } as const;
  return (
    <Card>
      <Titulo t="Cuenta" sub={sesion ? undefined : 'Entrá con Google para guardar tus datos en la nube y usarlos en varios dispositivos.'} />
      {sesion ? (
        <>
          <Text style={{ color: c.text, marginBottom: 4 }}>{sesion.user.user_metadata?.full_name ?? sesion.user.email}{'\n'}<Text style={{ color: c.muted }}>{sesion.user.email}</Text></Text>
          {otraCuenta ? (
            <Text style={{ color: c.aviso, marginVertical: 8 }}>Este teléfono está atado a otra cuenta. Cerrá sesión y entrá con esa para no mezclar datos.</Text>
          ) : nubeUid ? (
            <Text style={{ color: c.ingreso, marginVertical: 8 }}>Tus datos se guardan en la nube.</Text>
          ) : (
            <>
              <Text style={{ color: c.muted, marginVertical: 8, lineHeight: 19 }}>
                Migrá tus movimientos{url && token ? ' (leídos de tu hoja de Google Sheets)' : ''}, presupuestos, recurrentes y ahorros a tu cuenta. Es seguro repetirlo: no duplica.
              </Text>
              <Pressable onPress={migrar} disabled={ocupado} style={[boton, { backgroundColor: c.accent, opacity: ocupado ? 0.6 : 1 }]}>
                <Text style={{ color: c.sobre, fontWeight: '700' }}>{ocupado ? 'Migrando…' : 'Migrar mis datos a la nube'}</Text>
              </Pressable>
            </>
          )}
          <Pressable onPress={cerrar} disabled={ocupado} style={[boton, { backgroundColor: c.card2 }]}>
            <Text style={{ color: c.text, fontWeight: '700' }}>Cerrar sesión</Text>
          </Pressable>
        </>
      ) : (
        <Pressable onPress={() => correr(entrarConGoogle)} disabled={sesion === undefined || ocupado} style={[boton, { backgroundColor: c.accent }]}>
          <Text style={{ color: c.sobre, fontWeight: '700' }}>Continuar con Google</Text>
        </Pressable>
      )}
      {!!error && <Text style={{ color: c.gasto, marginTop: 10 }}>{error}</Text>}
    </Card>
  );
};

// Mercado Pago (solo lectura): trae los movimientos de tu cuenta a la app. Necesita la cuenta en la nube.
const MercadoPago = () => {
  const [estado, setEstado] = useState<EstadoMp | undefined>(undefined);
  const [trabajando, setTrabajando] = useState(false);
  const [msg, setMsg] = useState<{ texto: string; ok: boolean } | null>(null);
  const recargar = () => estadoMp().then(setEstado).catch((e) => { setEstado(null); setMsg({ texto: mensajeError(e), ok: false }); });
  useEffect(() => {
    recargar();
    // En web, Mercado Pago vuelve a esta pantalla con ?mp=ok o ?mp=error&msg=…
    const q = new URLSearchParams((globalThis as unknown as { location?: { search: string } }).location?.search ?? '');
    if (q.get('mp') === 'ok') correr(async () => `Mercado Pago conectado. ${await traer()}`);
    else if (q.get('mp') === 'error') setMsg({ texto: q.get('msg') || 'Mercado Pago no se pudo conectar', ok: false });
  }, []);
  const correr = async (f: () => Promise<string | void>) => {
    tap(true);
    setMsg(null);
    setTrabajando(true);
    try {
      const texto = await f();
      if (texto) setMsg({ texto, ok: true });
    } catch (e) { setMsg({ texto: mensajeError(e), ok: false }); }
    await recargar();
    setTrabajando(false);
  };
  // Mercado Pago arma el reporte con demora: se vuelve a preguntar solo cada 25 s (hasta ~3 min) mientras esta pantalla siga abierta.
  const viva = useRef(true);
  useEffect(() => () => { viva.current = false; }, []);
  const traer = async (desde?: string, hasta?: string): Promise<string> => {
    let total = 0, corregidos = 0;
    for (let intento = 0; ; intento++) {
      const r = await sincronizarMp(intento === 0 ? desde : undefined, intento === 0 ? hasta : undefined); // solo el primer pedido lleva las fechas: los siguientes esperan ese mismo reporte
      total += r.nuevos;
      corregidos += r.actualizados ?? 0; // importados antes con un nombre genérico, que ahora vienen con el nombre bien
      if (r.nuevos || r.actualizados) await useFinanzas.getState().sincronizar();
      if (r.estado === 'ok' || intento >= 7 || !viva.current) {
        return r.estado === 'ok'
          ? `Listo: ${total} movimientos nuevos${corregidos ? ` y ${corregidos} con el nombre corregido` : ''}.${r.pidioNuevo ? ' Se pidió un reporte más reciente: volvé a sincronizar en unos minutos para ver lo último.' : ''}`
          : `Mercado Pago sigue preparando el reporte. Volvé a tocar "Sincronizar" en unos minutos${total ? ` (ya se importaron ${total})` : ''}.`;
      }
      setMsg({ texto: `Esperando el reporte de Mercado Pago… (${intento + 1}/8)`, ok: true });
      await new Promise<void>((ok) => setTimeout(ok, 25_000));
    }
  };
  const sync = () => correr(() => traer());
  // A mano: el reporte normal solo mira desde la última sincronización (menos 2 días). Estos piden un mes o un rango entero.
  const [rango, setRango] = useState<{ desde: string; hasta: string } | null>(null); // abierto = eligiendo fechas
  const pedirRango = (r: { desde: string; hasta: string }) => {
    const error = validarRango(r.desde, r.hasta, hoyYmd());
    if (error) return setMsg({ texto: error, ok: false });
    correr(() => traer(r.desde, r.hasta));
  };
  const boton = { padding: 14, borderRadius: 14, alignItems: 'center', marginTop: 8 } as const;
  return (
    <Card>
      <Titulo t="Mercado Pago" sub="Trae los movimientos de tu cuenta de Mercado Pago (solo lectura: la app nunca mueve plata). Los que ya cargaste a mano no se duplican." />
      {estado ? (
        <>
          <Text style={{ color: c.ingreso, marginBottom: 4 }}>Conectado{estado.ultima_sync ? ` · última sincronización ${new Date(estado.ultima_sync).toLocaleString()}` : ''}</Text>
          <Pressable onPress={sync} disabled={trabajando} style={[boton, { backgroundColor: c.accent, opacity: trabajando ? 0.6 : 1 }]}>
            <Text style={{ color: c.sobre, fontWeight: '700' }}>{trabajando ? 'Trabajando…' : '↻ Sincronizar'}</Text>
          </Pressable>
          <Text style={[s.sub, { marginTop: 12 }]}>Traer un período entero</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
            <Chip label="Este mes" on={false} onPress={() => { if (!trabajando) pedirRango(rangoMes(mesActual(), hoyYmd())); }} />
            <Chip label="Mes pasado" on={false} onPress={() => { if (!trabajando) pedirRango(rangoMes(mesAnterior(mesActual()), hoyYmd())); }} />
            <Chip label="Elegir rango" on={!!rango} onPress={() => { tap(); setRango(rango ? null : { desde: `${mesActual()}-01`, hasta: hoyYmd() }); }} />
          </View>
          {!!rango && (
            <View style={{ backgroundColor: c.card2, borderRadius: 12, padding: 12, marginTop: 6 }}>
              <SelectorFecha etiqueta="Desde" valor={rango.desde} onChange={(f) => setRango({ ...rango, desde: f })} />
              <SelectorFecha etiqueta="Hasta" valor={rango.hasta} onChange={(f) => setRango({ ...rango, hasta: f })} />
              <Pressable onPress={() => pedirRango(rango)} disabled={trabajando} style={[boton, { backgroundColor: c.accent, opacity: trabajando ? 0.6 : 1 }]}>
                <Text style={{ color: c.sobre, fontWeight: '700' }}>Traer del {fechaCorta(rango.desde)} al {fechaCorta(rango.hasta)}</Text>
              </Pressable>
            </View>
          )}
          <Text style={[s.sub, { marginTop: 4 }]}>Se sincroniza solo todos los días a la madrugada y cada vez que abrís la app. Estos botones piden a Mercado Pago un período entero. Lo que ya tenés no se duplica.</Text>
          <Pressable onPress={async () => { if (await confirmar('¿Desconectar Mercado Pago?', 'Se borra la conexión. Los movimientos ya importados quedan.', 'Desconectar')) correr(async () => { await desconectarMp(); return 'Desconectado.'; }); }} disabled={trabajando} style={[boton, { backgroundColor: c.card2 }]}>
            <Text style={{ color: c.text, fontWeight: '700' }}>Desconectar</Text>
          </Pressable>
        </>
      ) : (
        <Pressable onPress={() => correr(async () => { if ((await conectarMp()) === 'ok') return `Mercado Pago conectado. ${await traer()}`; })} disabled={trabajando || estado === undefined} style={[boton, { backgroundColor: c.accent, opacity: trabajando ? 0.6 : 1 }]}>
          <Text style={{ color: c.sobre, fontWeight: '700' }}>Conectar Mercado Pago</Text>
        </Pressable>
      )}
      {!!msg && <Text style={{ color: msg.ok ? c.text : c.gasto, marginTop: 10, lineHeight: 19 }}>{msg.texto}</Text>}
    </Card>
  );
};

// Android: lee las notificaciones de bancos y billeteras y las convierte en movimientos al instante.
const Notificaciones = () => {
  const [acceso, setAcceso] = useState(tieneAcceso());
  const [log, setLog] = useState<EntradaLog[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const refrescar = async () => { setAcceso(tieneAcceso()); setLog(await leerLog()); };
  useEffect(() => {
    refrescar();
    // Al volver de la pantalla de permisos del sistema, se actualiza solo
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') refrescar(); });
    return () => sub.remove();
  }, []);
  const leerAhora = async () => {
    tap(true);
    setTrabajando(true);
    try {
      const r = await procesarNotificaciones();
      setMsg(!tieneAcceso()
        ? 'Android no le dio acceso a las notificaciones a Yuro: activalo de nuevo.'
        : !r.leidas
          ? 'El teléfono no le pasó ninguna notificación nueva a Yuro. Si ya te llegó una de Naranja X, Mercado Pago, etc., Android puede haber frenado el servicio: desactivá y volvé a activar el acceso a notificaciones de Yuro, y en Batería poné Yuro sin restricciones.'
          : `Se leyeron ${r.leidas}: ${r.guardados} movimientos nuevos${r.yaCargadas ? ` · ${r.yaCargadas} ya estaban cargados` : ''}${r.sinReconocer ? ` · ${r.sinReconocer} que no se entendieron` : ''}.`);
    } catch (e) { setMsg(mensajeError(e)); }
    await refrescar();
    setTrabajando(false);
  };
  return (
    <Card>
      <Titulo t="Notificaciones del celular" sub="La app lee las notificaciones de tu banco y billeteras (Mercado Pago, Ualá, Brubank, Naranja X, Galicia…) y carga el gasto o ingreso con su hora. Solo se miran esas apps; todo se procesa en este teléfono." />
      {acceso ? (
        <>
          <Text style={{ color: c.ingreso, marginBottom: 4 }}>✓ Acceso activado. Las notificaciones se cargan al abrir la app.</Text>
          <Pressable onPress={leerAhora} disabled={trabajando} style={{ backgroundColor: c.accent, padding: 14, borderRadius: 14, alignItems: 'center', marginTop: 8, opacity: trabajando ? 0.6 : 1 }}>
            <Text style={{ color: c.sobre, fontWeight: '700' }}>{trabajando ? 'Leyendo…' : '↻ Leer ahora'}</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={{ color: c.muted, lineHeight: 19, marginBottom: 4 }}>Android pide que lo actives vos: en la pantalla que se abre, elegí "Yuro" y activá el acceso.</Text>
          <Pressable onPress={() => { tap(true); abrirAjustes(); }} style={{ backgroundColor: c.accent, padding: 14, borderRadius: 14, alignItems: 'center', marginTop: 8 }}>
            <Text style={{ color: c.sobre, fontWeight: '700' }}>Dar acceso a las notificaciones</Text>
          </Pressable>
        </>
      )}
      {!!msg && <Text style={{ color: c.text, marginTop: 10 }}>{msg}</Text>}
      {log.length > 0 && (
        <View style={{ marginTop: 12 }}>
          <Text style={s.h}>Últimas leídas</Text>
          {log.slice(0, 8).map((x, i) => (
            <Text key={i} style={{ color: x.ok ? c.text : c.muted, fontSize: 12, marginBottom: 4 }} numberOfLines={2}>
              {x.ok ? '✓' : '?'} {new Date(x.t).toLocaleString()} · {x.app} · {x.ok ? `${x.concepto} ${money(x.valor ?? 0)}` : x.texto}
            </Text>
          ))}
          <Text style={s.sub}>Las marcadas con ? no se entendieron como un movimiento (promociones, avisos…). Si es un pago real, mandame ese texto para que aprenda el formato.</Text>
        </View>
      )}
    </Card>
  );
};

// Empezar de cero: borra TODOS tus datos, en la nube y en el teléfono. Conserva la sesión, el PIN, la conexión con Mercado Pago y tus preferencias.
function BorrarTodo() {
  const borrarTodoYEmpezar = useFinanzas((st) => st.borrarTodoYEmpezar);
  const total = useFinanzas((st) => Object.values(st.porAnio).flat().length);
  const hoja = useFinanzas((st) => !st.nubeUid && !!st.url && !!st.token);
  const [trabajando, setTrabajando] = useState(false);
  const hacer = async () => {
    if (trabajando) return;
    tap();
    const que = `Se borran tus ${total} movimientos y también planificados, deudas, cuentas, recurrentes, reservas, reglas, presupuestos, categorías propias, saldos iniciales, importaciones y el historial de notificaciones.`;
    const queda = 'Se conservan tu sesión, el PIN y la conexión con Mercado Pago (para volver a traer lo que quieras).';
    const aviso = hoja ? ' Usás una hoja de Google: la hoja NO se borra, solo se limpia el teléfono, y al sincronizar vuelve lo que tenga la hoja.' : '';
    if (!(await confirmar('¿Borrar todo y empezar de cero?', `${que} ${queda}${aviso} Antes se descarga una copia de seguridad.`, 'Seguir'))) return;
    if (!(await confirmar('Última confirmación', 'Esto no se puede deshacer, salvo volviendo a cargar la copia de seguridad a mano. ¿Borrar todo?', 'Borrar todo'))) return;
    setTrabajando(true);
    try {
      try { await exportarRespaldo(); } catch { if (!(await confirmar('No se pudo descargar la copia', '¿Borrar igual, sin copia?', 'Borrar sin copia'))) { setTrabajando(false); return; } }
      const r = await borrarTodoYEmpezar();
      await borrarLog();
      // Mercado Pago queda conectado; la sincronización automática arranca desde ahora (si no está conectado o la función es vieja, no importa)
      if (useFinanzas.getState().nubeUid) await reiniciarMp().catch(() => {});
      avisar(r.soloTelefono
        ? `Listo: se limpió el teléfono (${r.movimientos} movimientos). Tu hoja de Google sigue igual.`
        : `Listo: se borró todo (${r.movimientos} movimientos). Empezá creando tus cuentas y cargando lo que tenés hoy en “Efectivo y digital”. Para volver a traer Mercado Pago, usá “Este mes” o “Elegir rango”.`);
    } catch (e) {
      avisar(`No se pudo borrar todo: ${mensajeError(e)}. Tus datos del teléfono quedaron como estaban.`);
    }
    setTrabajando(false);
  };
  return (
    <MenuGrupo titulo="Zona de cuidado">
      <MenuItem emoji="🗑️" color={c.gasto} titulo={trabajando ? 'Borrando…' : 'Borrar todo y empezar de cero'} sub={hoja ? 'Limpia el teléfono (la hoja de Google no se toca). Descarga una copia antes' : 'Borra todos tus datos. Conserva sesión, PIN y Mercado Pago. Descarga una copia antes'} onPress={hacer} ultimo />
    </MenuGrupo>
  );
}

export default function Ajustes() {
  const sesion = useSesion();
  const { nubeUid, url, token, setConfig, sincronizar, sincronizando, versionScript, ultimaSync, monedaVista, setMonedaVista, fuenteUsd, setFuenteUsd, cotizaciones, actualizarCotizaciones, mostrarTips } = useFinanzas();
  const [u, setU] = useState(url);
  const [t, setT] = useState(token);
  const input = { backgroundColor: c.card2, color: c.text, borderRadius: 12, padding: 14, marginBottom: 12 } as const;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 40, ...centrado(MAX_FORM) }} keyboardShouldPersistTaps="handled">
      <Cuenta />
      <MenuGrupo titulo="Tu plata">
        <MenuItem emoji="💵" color={c.ingreso} titulo="Efectivo y digital" sub="Cargá cuánta plata tenés realmente en cada lugar" ruta="/efectivo" />
        <MenuItem emoji="🏦" color={c.transferencia} titulo="Mis cuentas" sub="Cuánto tenés en cada banco, billetera o efectivo" ruta="/cuentas" />
        <MenuItem emoji="👛" color={c.reserva} titulo="Saldos iniciales" sub="Con cuánto empezaste el año en cada moneda" ruta="/saldos" />
        <MenuItem emoji="🗂️" color={c.reserva} titulo="Reservas" sub="Plata apartada para un fin, como el transporte" ruta="/reservas" />
        <MenuItem emoji="🤝" color={c.deuda} titulo="Deudas" sub="Lo que debés y lo que te deben" ruta="/deudas" />
        <MenuItem emoji="📈" color={c.ingreso} titulo="Patrimonio" sub="Cómo evoluciona todo lo que tenés" ruta="/patrimonio" />
        <MenuItem emoji="🩺" color={c.aviso} titulo="Revisar mis datos" sub="Busca y corrige movimientos mal cargados" ruta="/revisar" ultimo />
      </MenuGrupo>
      <MenuGrupo titulo="Herramientas">
        <MenuItem emoji="🏷️" color="#e056fd" titulo="Categorías" sub="Elegí el ícono y el color de cada una, creá nuevas o borrá las que no usás" ruta="/categorias" />
        <MenuItem emoji="🧮" color={c.accent} titulo="Calculadora" sub="Sumá, restá, multiplicá, dividí y sacá porcentajes; llevá el resultado a un movimiento" ruta="/calculadora" ultimo />
      </MenuGrupo>
      <MenuGrupo titulo="Control del gasto">
        <MenuItem emoji="🎯" color={c.gasto} titulo="Presupuestos" sub="Un tope mensual por categoría, con aviso al acercarte" ruta="/presupuestos" />
        <MenuItem emoji="🗓️" color={c.aviso} titulo="Planificados" sub="Pagos y cobros que sabés que van a llegar" ruta="/planificados" />
        <MenuItem emoji="🔁" color={c.aviso} titulo="Recurrentes" sub="Sueldo, alquiler y suscripciones que se cargan solos" ruta="/recurrentes" ultimo />
      </MenuGrupo>
      <MenuGrupo titulo="Automatizar">
        <MenuItem emoji="📥" color={c.transferencia} titulo="Importar extracto" sub="Excel o CSV de tu banco" ruta="/importar" />
        <MenuItem emoji="🧠" color="#e056fd" titulo="Reglas automáticas" sub="Si el concepto dice “sube”, categoría Transporte" ruta="/reglas" />
        <MenuItem emoji="✨" color={c.accent} titulo="Asistente de IA" sub="Sugiere categorías para lo que no se clasificó" ruta="/ia" ultimo />
      </MenuGrupo>
      {hayServicio && <Notificaciones />}
      {!!sesion && <MercadoPago />}
      {!nubeUid && (
      <Card>
        <Titulo t="Google Sheets (opcional)" sub='Sin conectar, la app funciona igual y guarda todo en este teléfono. Para sincronizar con tu hoja, pegá la URL del Web App de Apps Script y el token (ver README). Lo que cargaste antes se sube al conectar.' />
        <TextInput style={input} placeholder="https://script.google.com/macros/s/…/exec" placeholderTextColor={c.muted} autoCapitalize="none" value={u} onChangeText={setU} />
        <TextInput style={input} placeholder="Token" placeholderTextColor={c.muted} autoCapitalize="none" secureTextEntry value={t} onChangeText={setT} />
        <Pressable onPress={async () => { tap(true); setConfig(u, t); await sincronizar(); }} style={{ backgroundColor: c.accent, padding: 14, borderRadius: 14, alignItems: 'center' }}>
          <Text style={{ color: c.sobre, fontWeight: '700' }}>{sincronizando ? 'Sincronizando…' : 'Guardar y sincronizar'}</Text>
        </Pressable>
        <View style={{ marginTop: 12 }}><EstadoSync /></View>
        {versionScript !== null && <Text style={s.sub}>Versión del Apps Script: {versionScript || 'vieja (sin monedas)'}{versionScript >= 4 ? ' ✓' : ' (actualizala)'}</Text>}
        {ultimaSync && <Text style={[s.sub, { marginTop: 10 }]}>Última sincronización: {new Date(ultimaSync).toLocaleString()}</Text>}
      </Card>
      )}

      <Card>
        <Titulo t="Monedas" sub="Cada movimiento guarda su moneda (columna J de la hoja). Los totales se convierten a la moneda que elijas." />
        <Text style={[s.h, { marginTop: 4 }]}>Ver totales en</Text>
        <View style={{ alignSelf: 'flex-start', marginBottom: 14 }}><SelectorMoneda valor={monedaVista} onChange={setMonedaVista} /></View>
        <Text style={s.h}>Dólar de referencia para USD</Text>
        <View style={{ flexDirection: 'row' }}>
          {FUENTES.map((x) => <Chip key={x.f} label={x.label} on={fuenteUsd === x.f} onPress={() => setFuenteUsd(x.f)} />)}
        </View>
        <Text style={s.sub}>USDT usa el dólar cripto. Podés escribir tu propia cotización.</Text>
        <Cotizacion m="USD" />
        <Cotizacion m="USDT" />
        <Pressable onPress={() => { tap(); actualizarCotizaciones(); }} style={{ marginTop: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: c.border, alignItems: 'center' }}>
          <Text style={{ color: c.accent, fontWeight: '700' }}>↻ Actualizar desde dolarapi.com</Text>
        </Pressable>
        {cotizaciones.fecha && <Text style={[s.sub, { marginTop: 8 }]}>Actualizada: {new Date(cotizaciones.fecha).toLocaleString()}</Text>}
      </Card>

      <BloqueoAjustes />

      <Card>
        <Titulo t="Exportar y respaldo" sub="Tus datos son tuyos: llevátelos cuando quieras." />
        <Pressable onPress={async () => { tap(); try { avisar(`Listo: ${await exportarExcel()}.`); } catch (e) { avisar(e instanceof Error ? e.message : 'No se pudo exportar'); } }} style={{ paddingVertical: 10 }}>
          <Text style={{ color: c.text }}>Exportar a Excel (movimientos, cuentas, deudas…) ›</Text>
        </Pressable>
        <Pressable onPress={async () => { tap(); try { avisar(`Respaldo listo: ${await exportarRespaldo()}.`); } catch (e) { avisar(e instanceof Error ? e.message : 'No se pudo exportar'); } }} style={{ paddingVertical: 10 }}>
          <Text style={{ color: c.text }}>Descargar copia de seguridad (JSON) ›</Text>
        </Pressable>
      </Card>

      <BorrarTodo />

      <MenuGrupo titulo="Ayuda">
        <MenuItem emoji="💡" color={c.ahorro} titulo="Volver a mostrar los consejos" sub="Los avisos con explicaciones que fuiste cerrando" onPress={mostrarTips} ultimo />
      </MenuGrupo>
    </ScrollView>
  );
}
