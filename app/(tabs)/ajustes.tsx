import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { AppState, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { avisar, confirmar, mensajeError } from '../../src/alerta';
import { pedirSinAhorroBateria, puedeListarApps, sinAhorroBateria, tieneAcceso } from '../../modules/yuro-notificaciones';
import { IconoApp } from '../../src/IconoApp';
import { Icono } from '../../src/iconos';
import { APPS_AVISOS } from '../../src/notifParser';
import { borrarLog, type EntradaLog, estadoServicio, hayServicio, leerApagadas, leerElegidas, leerLog, pedirPermisoAvisos, permisoAvisos, procesarNotificaciones, servicioConectado } from '../../src/notificaciones';
import { conectarMp, desconectarMp, type EstadoMp, estadoMp, reiniciarMp, sincronizarMp } from '../../src/mp';
import { entrarConGoogle, salir, useSesion } from '../../src/auth';
import BloqueoAjustes from '../../src/BloqueoAjustes';
import { exportarExcel, exportarRespaldo } from '../../src/exportar';
import { nube } from '../../src/nube';
import { type FuenteUsd, useFinanzas } from '../../src/store';
import { c, suave } from '../../src/theme';
import { mesAnterior, rangoMes, validarRango } from '../../src/rangosMp';
import { Card, centrado, Chip, Encabezado, LogoApp, EstadoSync, MAX_FORM, MenuGrupo, MenuItem, s, SelectorFecha, SelectorMoneda, tap, Titulo, useLayout } from '../../src/ui';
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
        style={{ flex: 1, backgroundColor: c.card2, color: c.text, borderRadius: 12, padding: 10 }}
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
  const boton = { padding: 14, borderRadius: 18, alignItems: 'center', marginTop: 8 } as const;
  return (
    <Card>
      {sesion ? (
        <>
          {/* Perfil: inicial en círculo, nombre y correo */}
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: suave(c.accent, '33'), alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
              <Text style={{ color: c.accent, fontSize: 22, fontWeight: '800' }}>{(sesion.user.user_metadata?.full_name ?? sesion.user.email ?? '?').trim().charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }} numberOfLines={1}>{sesion.user.user_metadata?.full_name ?? sesion.user.email}</Text>
              <Text style={s.sub} numberOfLines={1}>{sesion.user.email}</Text>
            </View>
          </View>
          {otraCuenta ? (
            <Text style={{ color: c.aviso, marginVertical: 8 }}>Este teléfono está atado a otra cuenta. Cerrá sesión y entrá con esa para no mezclar datos.</Text>
          ) : nubeUid ? (
            <Text style={{ color: c.ingreso, marginVertical: 10 }}>✓ Tus datos se guardan en la nube</Text>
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
        <>
        <Titulo t="Cuenta" sub="Entrá con Google para guardar tus datos en la nube." />
        <Pressable onPress={() => correr(entrarConGoogle)} disabled={sesion === undefined || ocupado} style={[boton, { backgroundColor: c.accent }]}>
          <Text style={{ color: c.sobre, fontWeight: '700' }}>Continuar con Google</Text>
        </Pressable>
        </>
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
  const boton = { padding: 14, borderRadius: 18, alignItems: 'center', marginTop: 8 } as const;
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
            <View style={{ backgroundColor: c.card2, borderRadius: 14, padding: 12, marginTop: 6 }}>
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
  const [ignorados, setIgnorados] = useState<number[]>([]); // "Ignorar" en un aviso que no se entendió: se oculta de la lista
  const [msg, setMsg] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [apagadas, setApagadas] = useState<string[]>([]);
  const [puedeAvisar, setPuedeAvisar] = useState(permisoAvisos()); // notificaciones propias de Yuro ("¿de qué cuenta vino?")
  const [segundoPlano, setSegundoPlano] = useState(sinAhorroBateria());
  const [elegidas, setElegidas] = useState<string[] | null>(null); // apps instaladas que elegiste (null = nunca elegiste)
  const refrescar = async () => { setAcceso(tieneAcceso()); setPuedeAvisar(permisoAvisos()); setSegundoPlano(sinAhorroBateria()); setLog(await leerLog()); setApagadas(await leerApagadas()); setElegidas(await leerElegidas()); };
  const permitirAvisos = async () => {
    tap(true);
    if (await pedirPermisoAvisos()) return setPuedeAvisar(true);
    Linking.openSettings().catch(() => avisar('Abrí los ajustes de Android › Apps › Yuro › Notificaciones.')); // ya lo rechazaste antes: Android no vuelve a preguntar
  };
  const delMes = useFinanzas((st) => (st.porAnio[mesActual().slice(0, 4)] ?? []).filter((m) => m.origen === 'notificacion' && m.fecha.startsWith(mesActual())).length);
  const propias = useFinanzas((st) => st.proveedoresPropios).filter((p) => p.leerAvisos); // se filtra afuera del selector: adentro crearía un arreglo nuevo en cada render (bucle)
  const apps = [...APPS_AVISOS, ...propias].filter((a) => !apagadas.includes(a.nombre)); // las de siempre y las que sumaste vos
  const ultimo = log[0]?.t;
  const hace = (t: number) => {
    const min = Math.max(0, Math.round((Date.now() - t) / 60000));
    return min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.round(min / 60)} h` : `hace ${Math.round(min / 1440)} días`;
  };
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
      const antes = estadoServicio(); // se mira antes de leer: procesar puede pedir reconectar
      const r = await procesarNotificaciones();
      // Sin nada nuevo, el diagnóstico dice dónde se cortó: servicio sin conectar, sin avisos, o avisos de apps fuera de la lista
      const sinNada = !antes
        ? 'El teléfono no le pasó ninguna notificación nueva a Yuro. Si ya te llegó una de Naranja X, Mercado Pago, etc., Android puede haber frenado el servicio: desactivá y volvé a activar el acceso a notificaciones de Yuro, y en Batería poné Yuro sin restricciones.'
        : antes.vivo === false
          ? `Android cortó la lectura de avisos (${antes.vista ? `la última notificación que vio fue ${hace(antes.vista)}` : 'todavía no vio ninguna'}). Ya le pedí que se vuelva a conectar; si en un minuto sigue igual, apagá y prendé Yuro en Acceso a notificaciones.`
          : !servicioConectado(antes)
          ? 'Android tenía el servicio de Yuro desconectado: ya le pedí que lo vuelva a conectar. Los avisos que lleguen desde ahora se van a leer. Si sigue igual, sacá a Yuro de la hibernación de apps y ponela sin restricciones en Batería.'
          : !antes.vistas
            ? `El servicio está conectado (${hace(antes.conectado)}) pero Android no le pasó ninguna notificación todavía. Si ya te llegó una, sacá a Yuro de la hibernación de apps y ponela sin restricciones en Batería.`
            : `El servicio está conectado (desde ${hace(antes.conectado)}) y vio ${antes.vistas} notificaciones (la última de ${antes.vistaPaquete}, ${hace(antes.vista)}), pero ninguna de las apps de la lista.`;
      setMsg(!tieneAcceso()
        ? 'Android no le dio acceso a las notificaciones a Yuro: activalo de nuevo.'
        : !r.leidas
          ? sinNada
          : `Se leyeron ${r.leidas}: ${r.guardados} movimientos nuevos${r.yaCargadas ? ` · ${r.yaCargadas} ya estaban cargados` : ''}${r.sinReconocer ? ` · ${r.sinReconocer} que no se entendieron` : ''}.`);
    } catch (e) { setMsg(mensajeError(e)); }
    await refrescar();
    setTrabajando(false);
  };
  return (
    <Card>
      <Titulo t="Lectura automática de avisos" sub="Yuro lee los avisos de tu banco y billeteras y anota el gasto o ingreso con su hora. Todo se procesa en este teléfono." />
      {/* Estado: activa o no, último aviso leído y cuántos se anotaron este mes */}
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 18, borderWidth: 1, borderColor: acceso ? suave(c.ingreso, '66') : c.border, backgroundColor: acceso ? suave(c.ingreso, '14') : c.card2 }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: acceso ? c.ingreso : c.muted, marginRight: 12 }} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontWeight: '700', fontSize: 16 }}>{acceso ? 'Activa' : 'Desactivada'}</Text>
          <Text style={s.sub}>{acceso ? [ultimo ? `Último aviso leído ${hace(ultimo)}` : 'Todavía no leyó ningún aviso', `${delMes} este mes`].join(' · ') : 'Tus gastos no se anotan solos'}</Text>
        </View>
        {!acceso && (
          <Pressable onPress={() => { tap(true); router.push('/avisos'); }} accessibilityRole="button" style={{ backgroundColor: c.accent, paddingHorizontal: 14, minHeight: 40, borderRadius: 14, justifyContent: 'center' }}>
            <Text style={{ color: c.sobre, fontWeight: '700' }}>Activar</Text>
          </Pressable>
        )}
      </View>
      {acceso && (
        <>
          {/* Algunas marcas frenan las apps en segundo plano para ahorrar batería y el servicio deja de recibir avisos (se oculta cuando ya está permitido) */}
          {!segundoPlano && <View style={{ flexDirection: 'row', padding: 14, borderRadius: 18, borderWidth: 1, borderColor: suave(c.aviso, '66'), marginTop: 10 }}>
            <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: suave(c.aviso, '26'), alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
              <Icono nombre="bateria" color={c.aviso} size={20} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: '700' }}>Que no se pierdan avisos</Text>
              <Text style={[s.sub, { marginTop: 2 }]}>Tu teléfono puede frenar a Yuro para ahorrar batería. Permitile funcionar en segundo plano.</Text>
              <Pressable onPress={() => { tap(); if (!pedirSinAhorroBateria()) Linking.openSettings().catch(() => avisar('Abrí los ajustes de Android › Apps › Yuro › Batería.')); }} hitSlop={8} accessibilityRole="button" style={{ marginTop: 8 }}>
                <Text style={{ color: c.accent, fontWeight: '700' }}>Quitar del ahorro de batería ›</Text>
              </Pressable>
            </View>
          </View>}
          {/* Sin este permiso, Yuro no puede preguntarte al toque de qué cuenta vino la plata que te pasaste */}
          {!puedeAvisar && (
            <Pressable onPress={permitirAvisos} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: c.border, marginTop: 10 }}>
              <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: suave(c.accent, '1f'), alignItems: 'center', justifyContent: 'center' }}>
                <Icono nombre="campana" color={c.accent} size={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: '700' }}>Que Yuro te avise al toque</Text>
                <Text style={[s.sub, { marginTop: 2 }]}>Te avisa cada gasto o ingreso que detecta y, si te pasás plata entre cuentas, te pregunta de cuál vino.</Text>
                <Text style={{ color: c.accent, fontWeight: '700', marginTop: 8 }}>Permitir notificaciones ›</Text>
              </View>
            </Pressable>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14 }}>
            <Text style={[s.h, { flex: 1, marginBottom: 0 }]}>Apps que se leen</Text>
            <Pressable onPress={() => { tap(); router.push(puedeListarApps ? '/apps-avisos' : { pathname: '/avisos', params: { paso: '3' } }); }} hitSlop={8} accessibilityRole="button"><Text style={{ color: c.accent, fontWeight: '600' }}>Editar</Text></Pressable>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
            {puedeListarApps && elegidas ? (
              <>
                {elegidas.slice(0, 5).map((p) => <IconoApp key={p} paquete={p} nombre={p.split('.').pop() ?? p} size={30} />)}
                <Text style={[s.sub, { marginLeft: 4 }]}>{elegidas.length} {elegidas.length === 1 ? 'app' : 'apps'}</Text>
              </>
            ) : (
              <>
                {apps.slice(0, 5).map((a) => <LogoApp key={a.nombre} nombre={a.nombre} size={30} />)}
                <Text style={[s.sub, { marginLeft: 4 }]}>{apps.length} {apps.length === 1 ? 'app' : 'apps'}</Text>
              </>
            )}
          </View>
          <Pressable onPress={leerAhora} disabled={trabajando} style={{ backgroundColor: c.accent, padding: 14, borderRadius: 18, alignItems: 'center', marginTop: 14, opacity: trabajando ? 0.6 : 1 }}>
            <Text style={{ color: c.sobre, fontWeight: '700' }}>{trabajando ? 'Leyendo…' : '↻ Leer ahora'}</Text>
          </Pressable>
        </>
      )}
      {!!msg && <Text style={{ color: c.text, marginTop: 10 }}>{msg}</Text>}
      {/* Como el mockup 10: los avisos que no se entendieron, con acciones; y las últimas anotadas */}
      {log.some((x) => !x.ok && !ignorados.includes(x.t)) && (
        <View style={{ marginTop: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
            <Text style={[s.h, { flex: 1, marginBottom: 0 }]}>Avisos que no entendimos</Text>
            <View style={{ minWidth: 24, height: 24, borderRadius: 12, backgroundColor: suave(c.aviso, '26'), alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
              <Text style={{ color: c.aviso, fontWeight: '700', fontSize: 12 }}>{log.filter((x) => !x.ok && !ignorados.includes(x.t)).length}</Text>
            </View>
          </View>
          <View style={{ backgroundColor: c.card2, borderRadius: 18, borderWidth: 1, borderColor: c.border }}>
            {log.filter((x) => !x.ok && !ignorados.includes(x.t)).slice(0, 5).map((x, i) => (
              <View key={x.t} style={{ padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <LogoApp nombre={x.app} size={18} />
                  <Text style={[s.sub, { marginTop: 0 }]}>{x.app} · {hace(x.t)}</Text>
                </View>
                <Text style={{ color: c.text, fontSize: 14, lineHeight: 20, marginTop: 6 }} numberOfLines={3}>“{x.texto}”</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  {(['Egreso', 'Ingreso'] as const).map((t) => (
                    <Pressable key={t} onPress={() => { tap(); router.push({ pathname: '/nuevo', params: { tipo: t } }); }} accessibilityRole="button"
                      style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: suave(c.accent, '22'), justifyContent: 'center' }}>
                      <Text style={{ color: c.accent, fontWeight: '600', fontSize: 13 }}>{t === 'Egreso' ? 'Cargar gasto' : 'Cargar ingreso'}</Text>
                    </Pressable>
                  ))}
                  <Pressable onPress={() => { tap(); setIgnorados((a) => [...a, x.t]); }} accessibilityRole="button" style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: c.card, justifyContent: 'center' }}>
                    <Text style={{ color: c.text, fontWeight: '600', fontSize: 13 }}>Ignorar</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
          <Text style={[s.sub, { marginTop: 8 }]}>Suelen ser promociones o avisos sin compra. Si alguno es un pago real, cargalo a mano.</Text>
        </View>
      )}
      {log.some((x) => x.ok) && (
        <View style={{ marginTop: 16 }}>
          <Text style={s.h}>Últimas anotadas</Text>
          {log.filter((x) => x.ok).slice(0, 6).map((x) => (
            <View key={x.t} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
              <LogoApp nombre={x.app} size={22} />
              <Text style={{ color: c.text, flex: 1, fontSize: 14 }} numberOfLines={1}>{x.concepto}</Text>
              <Text style={{ color: c.muted, fontSize: 12 }}>{hace(x.t)}</Text>
              <Text style={{ color: c.text, fontWeight: '700', fontSize: 14 }}>{money(x.valor ?? 0)}</Text>
            </View>
          ))}
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
        <Icono nombre="candado" color={c.muted} size={14} />
        <Text style={[s.sub, { marginTop: 0, flex: 1 }]}>El texto de los avisos se procesa en tu teléfono y no se sube.</Text>
      </View>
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
        : `Listo: se borró todo (${r.movimientos} movimientos). Empezá creando tus cuentas y cargando lo que tenés hoy en “Cuentas”. Para volver a traer Mercado Pago, usá “Este mes” o “Elegir rango”.`);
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
  const { escritorio } = useLayout();
  const [u, setU] = useState(url);
  const [t, setT] = useState(token);
  const input = { backgroundColor: c.card2, color: c.text, borderRadius: 14, padding: 14, marginBottom: 12 } as const;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <Encabezado titulo="Ajustes" sub="Tu cuenta, conexiones y preferencias" atras={escritorio ? undefined : '/mas'} ancho={MAX_FORM} />
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 120, ...centrado(MAX_FORM) }} keyboardShouldPersistTaps="handled">
      <Cuenta />
      {hayServicio && <Notificaciones />}
      {!!sesion && <MercadoPago />}
      {!nubeUid && (
      <Card>
        <Titulo t="Google Sheets (opcional)" sub='Sin conectar, la app funciona igual y guarda todo en este teléfono. Para sincronizar con tu hoja, pegá la URL del Web App de Apps Script y el token (ver README). Lo que cargaste antes se sube al conectar.' />
        <TextInput style={input} placeholder="https://script.google.com/macros/s/…/exec" placeholderTextColor={c.muted} autoCapitalize="none" value={u} onChangeText={setU} />
        <TextInput style={input} placeholder="Token" placeholderTextColor={c.muted} autoCapitalize="none" secureTextEntry value={t} onChangeText={setT} />
        <Pressable onPress={async () => { tap(true); setConfig(u, t); await sincronizar(); }} style={{ backgroundColor: c.accent, padding: 14, borderRadius: 18, alignItems: 'center' }}>
          <Text style={{ color: c.sobre, fontWeight: '700' }}>{sincronizando ? 'Sincronizando…' : 'Guardar y sincronizar'}</Text>
        </Pressable>
        <View style={{ marginTop: 12 }}><EstadoSync /></View>
        {versionScript !== null && <Text style={s.sub}>Versión del Apps Script: {versionScript || 'vieja (sin monedas)'}{versionScript >= 4 ? ' ✓' : ' (actualizala)'}</Text>}
        {ultimaSync && <Text style={[s.sub, { marginTop: 10 }]}>Última sincronización: {new Date(ultimaSync).toLocaleString()}</Text>}
      </Card>
      )}

      <Card>
        <Titulo t="Monedas" sub="Los totales se convierten a la moneda que elijas." />
        <Text style={[s.h, { marginTop: 4 }]}>Ver totales en</Text>
        <View style={{ alignSelf: 'flex-start', marginBottom: 14 }}><SelectorMoneda valor={monedaVista} onChange={setMonedaVista} /></View>
        <Text style={s.h}>Dólar de referencia para USD</Text>
        <View style={{ flexDirection: 'row' }}>
          {FUENTES.map((x) => <Chip key={x.f} label={x.label} on={fuenteUsd === x.f} onPress={() => setFuenteUsd(x.f)} />)}
        </View>
        <Text style={s.sub}>USDT usa el dólar cripto. Podés escribir tu propia cotización.</Text>
        <Cotizacion m="USD" />
        <Cotizacion m="USDT" />
        <Pressable onPress={() => { tap(); actualizarCotizaciones(); }} style={{ marginTop: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: c.border, alignItems: 'center' }}>
          <Text style={{ color: c.accent, fontWeight: '700' }}>↻ Actualizar desde dolarapi.com</Text>
        </Pressable>
        {cotizaciones.fecha && <Text style={[s.sub, { marginTop: 8 }]}>Actualizada: {new Date(cotizaciones.fecha).toLocaleString()}</Text>}
      </Card>

      <BloqueoAjustes />

      <MenuGrupo titulo="Personalizar">
        <MenuItem emoji="tag" color={c.ia} titulo="Categorías y métodos de pago" sub="Íconos, colores y nuevas" ruta="/categorias" />
        <MenuItem emoji="chispa" color={c.ia} titulo="Inteligencia artificial" sub="Activarla y elegir con qué clasifica" ruta="/ia" ultimo />
      </MenuGrupo>

      <MenuGrupo titulo="Tus datos">
        <MenuItem emoji="📊" color={c.ingreso} titulo="Exportar a Excel" sub="Movimientos, cuentas, deudas…" onPress={async () => { try { avisar(`Listo: ${await exportarExcel()}.`); } catch (e) { avisar(e instanceof Error ? e.message : 'No se pudo exportar'); } }} />
        <MenuItem emoji="nube" color={c.transferencia} titulo="Copia de seguridad" sub="Un archivo JSON con todo" onPress={async () => { try { avisar(`Respaldo listo: ${await exportarRespaldo()}.`); } catch (e) { avisar(e instanceof Error ? e.message : 'No se pudo exportar'); } }} ultimo />
      </MenuGrupo>

      <BorrarTodo />

      <MenuGrupo titulo="Ayuda">
        <MenuItem emoji="💡" color={c.ahorro} titulo="Volver a mostrar los consejos" onPress={mostrarTips} ultimo />
      </MenuGrupo>
    </ScrollView>
    </View>
  );
}
