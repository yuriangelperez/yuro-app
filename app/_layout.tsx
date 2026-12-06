import { buscarActualizacion } from '../src/actualizar';
import { usarInter } from '../src/fuente'; // primero: tope al tamaño de letra del sistema y letra Inter
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { useSesion } from '../src/auth';
import { useBloqueo } from '../src/bloqueo';
import PantallaBloqueo from '../src/PantallaBloqueo';
import PreguntaEntrante from '../src/PreguntaEntrante';
import { nube } from '../src/nube';
import { sincronizarMpAuto } from '../src/mp';
import { supabase } from '../src/supabase';
import { procesarNotificaciones } from '../src/notificaciones';
import { useFinanzas } from '../src/store';
import { c } from '../src/theme';

// Al iniciar sesión, deja el teléfono atado a la cuenta sin que haya que ir a Ajustes:
// - la cuenta ya tiene datos en la nube (otro dispositivo / vuelve a entrar): se bajan.
// - la cuenta es nueva y este teléfono está vacío: queda lista para empezar.
// Si el teléfono tiene datos propios sin migrar, no se toca nada: eso se decide a mano en Ajustes ("Migrar").
async function conectarCuenta(uid: string) {
  const st = useFinanzas.getState();
  if (st.nubeUid === uid) return;
  if (st.nubeUid && st.pendientes.length) return; // cambios sin subir de otra cuenta: no se pisan
  if (st.nubeUid) st.desconectarNube(); // este teléfono era de otra cuenta
  const hayNube = await nube.tieneDatos();
  const hayLocal = Object.values(useFinanzas.getState().porAnio).some((l) => l.length) || useFinanzas.getState().pendientes.length > 0 || !!useFinanzas.getState().url;
  if (hayNube) await st.conectarNube({ subirLocal: false });
  else if (!hayLocal) await st.conectarNube({ subirLocal: true });
}

export default function Root() {
  // Letra Inter: se espera a que cargue; si falla, la app sigue con la del sistema
  const [fuentesOk, fuentesError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  if (fuentesOk) usarInter();
  const bloqueo = useBloqueo();
  useEffect(() => { bloqueo.iniciar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { buscarActualizacion(); }, []); // EAS Update: si hay una versión nueva publicada, se aplica al abrir
  // Si la app estuvo en segundo plano más de 30 segundos, vuelve a pedir el PIN
  useEffect(() => {
    let salida = 0;
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'background' || e === 'inactive') salida = salida || Date.now();
      else if (e === 'active') {
        if (salida && Date.now() - salida > 30_000) useBloqueo.getState().bloquear();
        salida = 0;
      }
    });
    return () => sub.remove();
  }, []);
  const sesion = useSesion();
  const uid = sesion?.user.id;
  // Se puede entrar con sesión o con "Continuar sin cuenta" (datos solo en este teléfono). La elección se guarda con el resto de los datos,
  // así que hay que esperar a que se lean antes de decidir qué pantalla mostrar.
  const modoLocal = useFinanzas((s) => s.modoLocal);
  const [hidratado, setHidratado] = useState(useFinanzas.persist.hasHydrated());
  useEffect(() => useFinanzas.persist.onFinishHydration(() => setHidratado(true)), []);
  const acceso = !!sesion || modoLocal;
  useEffect(() => {
    if (!uid) return;
    const arrancar = () => conectarCuenta(uid).catch((e) => useFinanzas.setState({ error: e instanceof Error ? e.message : 'No se pudo conectar la cuenta' }));
    if (useFinanzas.persist.hasHydrated()) { arrancar(); return; }
    return useFinanzas.persist.onFinishHydration(arrancar);
  }, [uid]);

  // Al abrir (y al volver a la app): primero se esperan los datos guardados en el teléfono, después se baja
  // la hoja y recién ahí se cargan los recurrentes vencidos (así no se duplica lo que ya está en la hoja).
  useEffect(() => {
    // Mercado Pago: al abrir, recargar o volver a la app se pide siempre un reporte nuevo (mp-api frena si ya pidió uno hace menos de 5 min);
    // con la app abierta, cada 15 min. Con la app cerrada lo trae la sincronización diaria de la base (pg_cron).
    const correr = async (forzarMp: boolean) => {
      // En modo nube sin sesión (pantalla de login) no hay nada que sincronizar
      if (useFinanzas.getState().nubeUid && !(await supabase.auth.getSession()).data.session) return;
      const { sincronizar, generarRecurrentes } = useFinanzas.getState();
      await sincronizar();
      if (useFinanzas.getState().nubeUid && (await sincronizarMpAuto(forzarMp ? 0 : 15))) await sincronizar();
      await generarRecurrentes();
      if (!useFinanzas.getState().nubeUid) await useFinanzas.getState().completarCuentas();
      await procesarNotificaciones().catch(() => {}); // en Android: notificaciones de bancos → movimientos
      await useFinanzas.getState().unirTransferenciasPropias().catch(() => {}); // Mercado Pago → otro banco propio: egreso + aviso = una transferencia
      await useFinanzas.getState().aplicarReglas().catch(() => {}); // las reglas por palabra clasifican lo que llegó sin categoría
      await useFinanzas.getState().conciliarPlanificados(); // lo esperado que ya llegó queda como cumplido
    };
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') correr(true); });
    if (useFinanzas.persist.hasHydrated()) correr(true);
    const fin = useFinanzas.persist.onFinishHydration(() => correr(true));
    const cada = setInterval(() => { if (AppState.currentState === 'active') correr(false); }, 10 * 60_000); // y cada 10 min mientras la app está abierta
    return () => { sub.remove(); fin(); clearInterval(cada); };
  }, []);
  if ((!fuentesOk && !fuentesError) || sesion === undefined || !hidratado || !bloqueo.cargado) return <View style={{ flex: 1, backgroundColor: c.bg }} />; // leyendo la sesión guardada
  if (bloqueo.bloqueado) return <PantallaBloqueo />; // los datos no se muestran hasta ingresar el PIN
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerStyle: { backgroundColor: c.bg }, headerTintColor: c.text, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Protected guard={!acceso}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={acceso}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="nuevo" options={{ presentation: 'modal', title: 'Movimiento' }} />
          <Stack.Screen name="presupuestos" options={{ title: 'Presupuestos', headerShown: false }} />
          <Stack.Screen name="saldos" options={{ title: 'Tu dinero por moneda', headerShown: false }} />
          <Stack.Screen name="plata" options={{ title: 'Resumen de tu plata', headerShown: false }} />
          <Stack.Screen name="importar" options={{ title: 'Importar extracto', headerShown: false }} />
          <Stack.Screen name="planificados" options={{ title: 'Planificados', headerShown: false }} />
          <Stack.Screen name="reglas" options={{ title: 'Reglas automáticas', headerShown: false }} />
          <Stack.Screen name="categorias" options={{ title: 'Categorías' }} />
          <Stack.Screen name="ia" options={{ title: 'Sugerencias', headerShown: false }} />
          <Stack.Screen name="patrimonio" options={{ title: 'Patrimonio', headerShown: false }} />
          <Stack.Screen name="deudas" options={{ title: 'Deudas', headerShown: false }} />
          <Stack.Screen name="cuentas" options={{ title: 'Mis cuentas', headerShown: false }} />
          <Stack.Screen name="revisar" options={{ title: 'Revisar mis datos', headerShown: false }} />
          <Stack.Screen name="calculadora" options={{ title: 'Calculadora' }} />
          <Stack.Screen name="efectivo" options={{ title: 'Efectivo y digital', headerShown: false }} />
          <Stack.Screen name="recurrentes" options={{ title: 'Recurrentes', headerShown: false }} />
          <Stack.Screen name="recurrente" options={{ presentation: 'modal', title: 'Recurrente' }} />
          <Stack.Screen name="avisos" options={{ title: 'Lectura de avisos' }} />
          <Stack.Screen name="apps-avisos" options={{ title: 'Apps que se leen' }} />
          <Stack.Screen name="aviso" options={{ headerShown: false, animation: 'none' }} />
        </Stack.Protected>
        {/* Rutas de regreso de Google y Mercado Pago (deep links): siempre disponibles, solo redirigen.
            Van al FINAL: cuando una ruta está protegida el router cae en la primera pantalla disponible, y esa tiene que ser el login o el inicio. */}
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen name="mp" options={{ headerShown: false }} />
      </Stack>
      {acceso && <PreguntaEntrante />}
    </>
  );
}
