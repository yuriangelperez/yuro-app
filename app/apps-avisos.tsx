import { useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type AppInstalada, appsInstaladas, puedeListarApps } from '../modules/yuro-notificaciones';
import { avisar, mensajeError } from '../src/alerta';
import { IconoApp } from '../src/IconoApp';
import { guardarElegidas, leerElegidas, procesarNotificaciones } from '../src/notificaciones';
import { PALABRAS_APPS, preseleccionar } from '../src/notifParser';
import { c } from '../src/theme';
import { centrado, MAX_FORM, PantallaTeclado, s, tap } from '../src/ui';
import { norm } from '../src/util';

export default function AppsAvisos() {
  const abajo = useSafeAreaInsets().bottom;
  const [apps, setApps] = useState<AppInstalada[] | null>(null);
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  const [orden, setOrden] = useState<string[]>([]); // paquetes elegidos al abrir: van arriba y no saltan al tocar
  const [busqueda, setBusqueda] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!puedeListarApps) return;
    let vivo = true;
    (async () => {
      const [instaladas, previas] = await Promise.all([appsInstaladas(), leerElegidas()]);
      if (!vivo) return;
      // Primera vez: vienen tildados los bancos y billeteras conocidos que tengas instalados
      const inicial = previas ?? preseleccionar(instaladas, PALABRAS_APPS);
      setElegidas(new Set(inicial));
      setOrden(inicial);
      setApps(instaladas);
    })();
    return () => { vivo = false; };
  }, []);

  const lista = useMemo(() => {
    if (!apps) return [];
    const arriba = new Set(orden);
    const q = norm(busqueda);
    const filtradas = q ? apps.filter((a) => norm(a.nombre).includes(q) || norm(a.paquete).includes(q)) : apps;
    return [...filtradas.filter((a) => arriba.has(a.paquete)), ...filtradas.filter((a) => !arriba.has(a.paquete))];
  }, [apps, orden, busqueda]);

  const alternar = (paquete: string) => {
    tap();
    setElegidas((e) => { const n = new Set(e); if (n.has(paquete)) n.delete(paquete); else n.add(paquete); return n; });
  };
  const guardar = async () => {
    tap(true);
    setGuardando(true);
    try {
      await guardarElegidas([...elegidas]);
      const r = await procesarNotificaciones(); // lo que ya estaba en la cola se anota ahora
      router.back();
      if (r.guardados) avisar(`Listo: se ${r.guardados === 1 ? 'anotó 1 movimiento' : `anotaron ${r.guardados} movimientos`} desde tus avisos.`);
    } catch (e) {
      avisar(mensajeError(e));
    } finally {
      setGuardando(false);
    }
  };

  // APK viejo, web o iPhone: no se pueden listar las apps; se ofrece la lista de siempre
  if (!puedeListarApps) {
    return (
      <PantallaTeclado>
        <View style={{ flex: 1, padding: 20, ...centrado(MAX_FORM) }}>
          <Text style={s.h}>Actualizá Yuro para elegir tus apps</Text>
          <Text style={[s.sub, { lineHeight: 20 }]}>Esta versión no puede ver las apps de tu teléfono. Con la última versión de Yuro (en Android) vas a poder elegir de cuáles leer los avisos. Mientras tanto podés usar la lista de siempre.</Text>
          <Pressable onPress={() => { tap(); router.replace({ pathname: '/avisos', params: { paso: '3' } }); }} accessibilityRole="button" style={{ backgroundColor: c.accent, minHeight: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginTop: 20 }}>
            <Text style={{ color: c.sobre, fontWeight: '700', fontSize: 16 }}>Usar la lista de siempre</Text>
          </Pressable>
        </View>
      </PantallaTeclado>
    );
  }

  return (
    <PantallaTeclado>
      <View style={{ flex: 1, ...centrado(MAX_FORM) }}>
        <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
          <Text style={[s.sub, { lineHeight: 19 }]}>Yuro solo ve el nombre y el ícono de tus apps. Lee únicamente los avisos de las que marques.</Text>
          <TextInput
            value={busqueda}
            onChangeText={setBusqueda}
            placeholder="Buscar app"
            placeholderTextColor={c.muted}
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="Buscar app"
            style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 16, color: c.text, paddingHorizontal: 14, height: 48, marginTop: 12, marginBottom: 8, fontSize: 16 }}
          />
        </View>
        {!apps ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.accent} /></View>
        ) : (
          <FlatList
            data={lista}
            keyExtractor={(a) => a.paquete}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={14}
            windowSize={7}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16 }}
            ListEmptyComponent={<Text style={[s.sub, { textAlign: 'center', marginTop: 24 }]}>{apps.length ? 'No hay ninguna app con ese nombre.' : 'No se encontraron apps en el teléfono.'}</Text>}
            renderItem={({ item }) => {
              const marcada = elegidas.has(item.paquete);
              return (
                <Pressable onPress={() => alternar(item.paquete)} accessibilityRole="checkbox" accessibilityState={{ checked: marcada }} accessibilityLabel={item.nombre}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                  <IconoApp paquete={item.paquete} nombre={item.nombre} size={40} />
                  <Text style={{ flex: 1, color: c.text, fontSize: 16, fontWeight: '600' }} numberOfLines={1}>{item.nombre}</Text>
                  <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: marcada ? c.accent : c.border, backgroundColor: marcada ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                    {marcada && <Text style={{ color: c.sobre, fontWeight: '800', fontSize: 15 }}>✓</Text>}
                  </View>
                </Pressable>
              );
            }}
          />
        )}
        <View style={{ padding: 20, paddingBottom: 20 + abajo, borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.bg }}>
          <Pressable onPress={guardar} disabled={guardando || !apps} accessibilityRole="button"
            style={{ backgroundColor: c.accent, minHeight: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', opacity: guardando || !apps ? 0.6 : 1 }}>
            <Text style={{ color: c.sobre, fontWeight: '700', fontSize: 16 }}>{guardando ? 'Guardando…' : `Guardar · ${elegidas.size} ${elegidas.size === 1 ? 'app' : 'apps'}`}</Text>
          </Pressable>
        </View>
      </View>
    </PantallaTeclado>
  );
}
