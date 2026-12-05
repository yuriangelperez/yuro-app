import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { abrirAjustes, pedirPermisoAvisos, pedirSinAhorroBateria, permisoAvisos, sinAhorroBateria, tieneAcceso } from '../modules/yuro-notificaciones';
import { avisar } from '../src/alerta';
import { Icono, type NombreIcono } from '../src/iconos';
import { guardarApagadas, hayServicio, leerApagadas, procesarNotificaciones } from '../src/notificaciones';
import { APPS_AVISOS } from '../src/notifParser';
import HojaProveedorPropio from '../src/HojaProveedorPropio';
import { useFinanzas } from '../src/store';
import { c, suave } from '../src/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { centrado, Degradado, DegradadoLineal, LogoApp, MAX_FORM, s, tap } from '../src/ui';

// Activar la lectura de avisos en 3 pasos: qué hace, el permiso de Android y de qué apps leer.
// Se entra desde el Inicio, Más o Ajustes ("Editar" abre directo el paso 3 con ?paso=3).

const Punto = ({ icono, color, fuerte, texto }: { icono: NombreIcono; color: string; fuerte: string; texto: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 14 }}>
    <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: suave(color, '26'), alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
      <Icono nombre={icono} color={color} size={20} />
    </View>
    <Text style={{ color: c.muted, flex: 1, lineHeight: 20, fontSize: 15 }}><Text style={{ color: c.text, fontWeight: '700' }}>{fuerte}</Text> {texto}</Text>
  </View>
);

// Un paso de la lista de activación: se tilda solo cuando Android ya lo dio
const PasoPermiso = ({ n, listo, titulo, sub, boton, onPress, children }: { n: number; listo: boolean; titulo: string; sub: string; boton: string; onPress: () => void; children?: React.ReactNode }) => (
  <View style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 20, borderWidth: 1, borderColor: listo ? suave(c.ingreso, '55') : c.border, backgroundColor: listo ? suave(c.ingreso, '10') : c.card, marginTop: 10 }}>
    <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: listo ? c.ingreso : c.card2, alignItems: 'center', justifyContent: 'center' }}>
      {listo ? <Icono nombre="check" color={c.sobre} size={16} grosor={3} /> : <Text style={{ color: c.text, fontWeight: '700' }}>{n}</Text>}
    </View>
    <View style={{ flex: 1 }}>
      <Text style={{ color: c.text, fontWeight: '700', fontSize: 16 }}>{titulo}</Text>
      <Text style={[s.sub, { marginTop: 2 }]}>{listo ? 'Listo' : sub}</Text>
      {!listo && (
        <Pressable onPress={onPress} accessibilityRole="button" style={{ alignSelf: 'flex-start', backgroundColor: c.accent, paddingHorizontal: 16, minHeight: 40, borderRadius: 14, justifyContent: 'center', marginTop: 10 }}>
          <Text style={{ color: c.sobre, fontWeight: '700' }}>{boton}</Text>
        </Pressable>
      )}
      {!listo && children}
    </View>
  </View>
);

// Ilustración del paso 1 (mockup 03): un teléfono con dos avisos de banco y, encima, el movimiento que Yuro anotó solo.
const AvisoEjemplo = ({ app, texto, giro, estilo }: { app: string; texto: string; giro: string; estilo: object }) => (
  <View style={[{ position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.card2, borderRadius: 16, borderWidth: 1, borderColor: c.border, paddingVertical: 10, paddingHorizontal: 12, transform: [{ rotate: giro }] }, estilo]}>
    <LogoApp nombre={app} size={28} />
    <View><Text style={{ color: c.text, fontWeight: '700', fontSize: 13 }}>{app}</Text><Text style={{ color: c.muted, fontSize: 12 }}>{texto}</Text></View>
  </View>
);
const Ilustracion = () => (
  <View style={{ height: 270, borderRadius: 28, overflow: 'hidden', marginBottom: 20 }}>
    <Degradado />
    <View style={{ position: 'absolute', alignSelf: 'center', top: 22, width: 170, height: 290, borderRadius: 34, borderWidth: 2, borderColor: c.border, backgroundColor: suave(c.bg, 'cc') }} />
    <AvisoEjemplo app="Naranja X" texto="Compraste $23.410 en COTO" giro="-3deg" estilo={{ top: 44, left: 8 }} />
    <AvisoEjemplo app="Lemon" texto="Pagaste $4.199 a Spotify" giro="2deg" estilo={{ top: 118, right: 8 }} />
    <View style={{ position: 'absolute', top: 190, left: 24, right: 60, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, overflow: 'hidden', paddingVertical: 12, paddingHorizontal: 14, elevation: 8, shadowColor: c.accent, shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }}>
      <DegradadoLineal />
      <View style={{ zIndex: 1 }}><Icono nombre="rayo" color={c.sobre} size={20} /></View>
      <View style={{ flex: 1, zIndex: 1 }}><Text style={{ color: c.sobre, fontWeight: '800', fontSize: 13 }}>Yuro lo anotó solo</Text><Text style={{ color: c.sobre, fontSize: 12, opacity: 0.85 }} numberOfLines={1}>Coto · Supermercado · −$23.410</Text></View>
    </View>
  </View>
);

export default function Avisos() {
  const arriba = useSafeAreaInsets().top;
  const { paso: pasoParam } = useLocalSearchParams<{ paso?: string }>();
  const [paso, setPaso] = useState(pasoParam === '3' && tieneAcceso() ? 3 : 1);
  const [acceso, setAcceso] = useState(tieneAcceso());
  const [segundoPlano, setSegundoPlano] = useState(sinAhorroBateria());
  const [avisarme, setAvisarme] = useState(permisoAvisos());
  const [intentoAcceso, setIntentoAcceso] = useState(false); // ya fue a activarlo una vez: si sigue sin estar, se explica el bloqueo de Android
  const [apagadas, setApagadas] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const propios = useFinanzas((st) => st.proveedoresPropios).filter((p) => p.leerAvisos); // se filtra afuera del selector: adentro crearía un arreglo nuevo en cada render (bucle)
  const [hojaOtra, setHojaOtra] = useState(false); // sumar una app que no está en la lista (ej. YoY)
  // La lista: las de siempre y las que sumaste vos
  const lista = [...APPS_AVISOS.map((a) => ({ nombre: a.nombre, detalle: a.detalle })), ...propios.map((p) => ({ nombre: p.nombre, detalle: 'Agregada por vos' }))];

  useEffect(() => { leerApagadas().then(setApagadas); }, []);
  // Al volver de la pantalla de permisos de Android: si ya lo diste, se pasa solo a elegir las apps
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e !== 'active') return;
      setAcceso(tieneAcceso());
      setSegundoPlano(sinAhorroBateria());
      setAvisarme(permisoAvisos());
    });
    return () => sub.remove();
  }, []);

  const empezar = () => { tap(true); setPaso(acceso && segundoPlano && avisarme ? 3 : 2); };
  const irAcceso = () => { tap(true); setIntentoAcceso(true); abrirAjustes(); };
  const irSegundoPlano = () => { tap(true); if (!pedirSinAhorroBateria()) Linking.openSettings().catch(() => {}); };
  const irAvisarme = async () => {
    tap(true);
    if (await pedirPermisoAvisos()) return setAvisarme(true);
    Linking.openSettings().catch(() => avisar('Abrí los ajustes de Android › Apps › Yuro › Notificaciones.')); // ya lo rechazaste: Android no vuelve a preguntar
  };
  const alternar = (nombre: string) => { tap(); setApagadas((a) => (a.includes(nombre) ? a.filter((x) => x !== nombre) : [...a, nombre])); };
  const continuar = async () => {
    tap(true);
    setGuardando(true);
    try {
      await guardarApagadas(apagadas);
      const r = await procesarNotificaciones(); // lo que ya estaba en la cola se anota ahora
      router.back();
      if (r.guardados) avisar(`Listo: se ${r.guardados === 1 ? 'anotó 1 movimiento' : `anotaron ${r.guardados} movimientos`} desde tus avisos.`);
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo guardar. Probá de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const botonPrincipal = (texto: string, onPress: () => void, deshabilitado = false) => (
    <Pressable onPress={onPress} disabled={deshabilitado} accessibilityRole="button" accessibilityState={{ disabled: deshabilitado }}
      style={({ pressed }) => ({ backgroundColor: deshabilitado ? c.card2 : c.accent, minHeight: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginTop: 24, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <Text style={{ color: deshabilitado ? c.muted : c.sobre, fontWeight: '700', fontSize: 16 }}>{texto}</Text>
    </Pressable>
  );
  const activas = lista.length - apagadas.filter((n) => lista.some((a) => a.nombre === n)).length;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: arriba + 16, paddingBottom: 40, ...centrado(MAX_FORM) }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20 }}>
        <View style={{ flexDirection: 'row', gap: 6, flex: 1 }}>
          {[1, 2, 3].map((n) => <View key={n} style={{ width: n === paso ? 34 : 22, height: 4, borderRadius: 2, backgroundColor: n === paso ? c.accent : c.border }} />)}
        </View>
        {paso === 3 ? (
          <Text style={{ color: c.ingreso, fontWeight: '600' }}>✓ Permiso activo</Text>
        ) : (
          <Pressable onPress={() => { tap(); router.back(); }} hitSlop={10} accessibilityRole="button"><Text style={{ color: c.muted, fontWeight: '600' }}>Ahora no</Text></Pressable>
        )}
      </View>

      {paso === 1 && (
        <>
          {/* Ejemplo de lo que pasa: avisos del banco y el movimiento que Yuro anota solo */}
          <Ilustracion />
          <Text style={{ color: c.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 }}>Tus gastos se anotan solos</Text>
          <Text style={{ color: c.muted, fontSize: 16, lineHeight: 23, marginTop: 8 }}>Yuro lee los avisos de tu banco o billetera y registra cada compra, aunque no tengas la cuenta conectada y la app esté cerrada.</Text>
          <Punto icono="candado" color={c.ingreso} fuerte="Todo queda en tu teléfono." texto="El texto de los avisos no se sube a ningún lado." />
          <Punto icono="escudo" color={c.accent} fuerte="Solo bancos y billeteras." texto="Vos elegís cuáles; WhatsApp y el resto se ignoran." />
          {!hayServicio && <Text style={{ color: c.aviso, marginTop: 16, lineHeight: 20 }}>Esto funciona solo en la app de Android instalada (no en la web, iPhone ni Expo Go).</Text>}
          {botonPrincipal('Activar lectura de avisos', empezar, !hayServicio)}
        </>
      )}

      {paso === 2 && (
        <>
          <Text style={{ color: c.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 }}>3 permisos y listo</Text>
          <Text style={{ color: c.muted, fontSize: 16, lineHeight: 23, marginTop: 8 }}>Se hace una sola vez. Cada paso se tilda solo cuando volvés a Yuro.</Text>
          <PasoPermiso n={1} listo={acceso} titulo="Leer los avisos de tus bancos" boton="Activar" onPress={irAcceso}
            sub="En la pantalla que se abre, tocá Yuro y activá el acceso a notificaciones.">
            {/* Apps instaladas desde un APK (no desde Play Store): Android bloquea este permiso hasta que lo permitís a mano */}
            {intentoAcceso && (
              <View style={{ marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: suave(c.aviso, '14') }}>
                <Text style={{ color: c.text, fontWeight: '700' }}>¿Android dice “se le negó el acceso” o se desactiva solo?</Text>
                <Text style={[s.sub, { marginTop: 4, lineHeight: 19 }]}>Es una protección para apps instaladas desde un APK. Abrí la info de Yuro, tocá los tres puntitos ⋮ arriba a la derecha y elegí “Permitir ajustes restringidos”. Después tocá Activar de nuevo.</Text>
                <Pressable onPress={() => { tap(); Linking.openSettings().catch(() => {}); }} hitSlop={8} accessibilityRole="button" style={{ marginTop: 8 }}>
                  <Text style={{ color: c.accent, fontWeight: '700' }}>Abrir la info de Yuro ›</Text>
                </Pressable>
              </View>
            )}
          </PasoPermiso>
          <PasoPermiso n={2} listo={segundoPlano} titulo="Funcionar en segundo plano" boton="Permitir" onPress={irSegundoPlano}
            sub="Así el teléfono no frena a Yuro para ahorrar batería y no se pierde ningún aviso." />
          <PasoPermiso n={3} listo={avisarme} titulo="Avisarte lo que detecta" boton="Permitir" onPress={irAvisarme}
            sub="Yuro te avisa cada gasto que anota y te pregunta de qué cuenta vino la plata que te pasás." />
          <Punto icono="candado" color={c.ingreso} fuerte="Podés sacarlos cuando quieras" texto="desde los ajustes de Android o desde Ajustes en Yuro." />
          {botonPrincipal(acceso ? 'Continuar' : 'Activá el paso 1 para seguir', () => { tap(true); setPaso(3); }, !acceso)}
          {acceso && (!segundoPlano || !avisarme) && <Text style={[s.sub, { textAlign: 'center', marginTop: 10 }]}>Los pasos 2 y 3 son opcionales, pero sin ellos se pueden perder avisos.</Text>}
        </>
      )}

      {paso === 3 && (
        <>
          <Text style={{ color: c.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 }}>¿De qué apps querés leer los avisos?</Text>
          <Text style={{ color: c.muted, fontSize: 15, marginTop: 6, marginBottom: 14 }}>Las demás apps se ignoran. Leyendo {activas} de {lista.length}.</Text>
          <View style={{ backgroundColor: c.card, borderRadius: 22, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>
            {lista.map((a, i) => {
              const on = !apagadas.includes(a.nombre);
              return (
                <Pressable key={a.nombre} onPress={() => alternar(a.nombre)} accessibilityRole="switch" accessibilityState={{ checked: on }}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                  <LogoApp nombre={a.nombre} size={38} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={s.titulo}>{a.nombre}</Text>
                    <Text style={[s.sub, a.nombre === 'Mercado Pago' && { color: c.ia }]}>{a.detalle}</Text>
                  </View>
                  <Switch value={on} onValueChange={() => alternar(a.nombre)} trackColor={{ true: c.accent, false: c.border }} thumbColor={c.text} />
                </Pressable>
              );
            })}
          </View>
          {/* ¿Tu billetera no está? Se suma por su nombre y desde ahí se leen sus avisos */}
          <Pressable onPress={() => { tap(); setHojaOtra(true); }} accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, marginTop: 10, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: suave(c.accent, '88') }}>
            <Icono nombre="mas" color={c.accent} size={20} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: '600' }}>Sumar otra app</Text>
              <Text style={[s.sub, { marginTop: 0 }]}>¿Tu banco o billetera no está? Agregala por su nombre</Text>
            </View>
          </Pressable>
          <HojaProveedorPropio visible={hojaOtra} onCerrar={() => setHojaOtra(false)} />
          {botonPrincipal(guardando ? 'Guardando…' : 'Continuar', continuar, guardando || activas === 0)}
        </>
      )}
    </ScrollView>
  );
}
