import { router, Tabs } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Icono, type NombreIcono } from '../../src/iconos';
import { c, suave } from '../../src/theme';
import { tap, useLayout } from '../../src/ui';

const icono = (nombre: NombreIcono) => ({ focused }: { focused: boolean }) => <Icono nombre={nombre} color={focused ? c.accent : c.muted} size={23} grosor={focused ? 2.3 : 1.9} />;

// Botón "+" central de la barra (solo celu): rosa a violeta, sobresale un poco y abre el alta de movimiento.
const BotonNuevo = () => (
  <View style={{ flex: 1, alignItems: 'center' }}>
    <Pressable
      onPress={() => { tap(true); router.push('/nuevo'); }}
      accessibilityRole="button"
      accessibilityLabel="Nuevo movimiento"
      style={{ width: 56, height: 56, borderRadius: 20, marginTop: -22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', elevation: 8, shadowColor: c.accent, shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }}
    >
      <Svg width={56} height={56} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c.accent} />
            <Stop offset="1" stopColor={c.ia} />
          </LinearGradient>
        </Defs>
        <Rect width={56} height={56} fill="url(#g)" />
      </Svg>
      <View style={{ zIndex: 1 }}><Icono nombre="mas" color={c.sobre} size={28} grosor={2.6} /></View>
    </Pressable>
  </View>
);

export default function TabsLayout() {
  const { escritorio, ancho } = useLayout();
  // En el celu la barra se apoya sobre los botones/gesto del sistema: se suma ese espacio abajo.
  const abajo = useSafeAreaInsets().bottom;
  // Celu: Inicio, Movimientos, +, Análisis, Más. Compu: barra lateral con todo a la vista (el "+" es el botón flotante).
  // Las que salen de la barra en el celu se abren desde "Más": llevan una flecha para volver ahí.
  const soloCompu = escritorio ? {} : {
    href: null,
    headerLeft: () => (
      <Pressable onPress={() => { tap(); router.navigate('/mas'); }} hitSlop={12} accessibilityRole="button" accessibilityLabel="Volver a Más" style={{ paddingHorizontal: 12 }}>
        <Icono nombre="atras" color={c.text} size={24} />
      </Pressable>
    ),
  };
  return (
    <Tabs
      screenListeners={{ tabPress: () => tap() }}
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.text,
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '700', fontSize: 18 },
        // En compu/tablet ancha: menú lateral con el texto al lado del ícono
        tabBarPosition: escritorio ? 'left' : 'bottom',
        tabBarLabelPosition: escritorio ? 'beside-icon' : 'below-icon',
        tabBarStyle: escritorio
          ? { backgroundColor: c.bg, borderRightColor: c.border, width: 230, paddingTop: 20, paddingHorizontal: 10 }
          : { backgroundColor: c.bg, borderTopColor: c.card, borderTopWidth: 1, height: 68 + abajo, paddingTop: 6, paddingBottom: abajo + 8, elevation: 0 },
        tabBarVariant: escritorio ? 'material' : 'uikit',
        tabBarActiveBackgroundColor: escritorio ? suave(c.accent, '1f') : undefined,
        tabBarItemStyle: escritorio ? { borderRadius: 18, marginBottom: 4, minHeight: 48 } : undefined,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarLabelStyle: escritorio ? { fontSize: 15, fontWeight: '600' } : { fontSize: ancho < 350 ? 9 : ancho < 380 ? 10 : 11, fontWeight: '600', letterSpacing: -0.2 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Inicio', headerShown: false, tabBarIcon: icono('casa') }} />
      <Tabs.Screen name="movimientos" options={{ title: 'Movimientos', headerShown: false, tabBarIcon: icono('lista') }} />
      <Tabs.Screen name="agregar" options={escritorio ? { href: null } : { title: 'Nuevo', tabBarButton: () => <BotonNuevo /> }} />
      <Tabs.Screen name="estadisticas" options={{ title: 'Análisis', headerShown: false, tabBarIcon: icono('grafico') }} />
      <Tabs.Screen name="cuotas" options={{ title: 'Cuotas', headerShown: false, tabBarIcon: icono('cuota'), ...soloCompu }} />
      <Tabs.Screen name="ahorros" options={{ title: 'Ahorros', headerShown: false, tabBarIcon: icono('ahorro'), ...soloCompu }} />
      <Tabs.Screen name="ajustes" options={{ title: 'Ajustes', headerShown: false, tabBarIcon: icono('ajustes'), ...soloCompu }} />
      <Tabs.Screen name="mas" options={{ title: 'Más', headerShown: false, tabBarIcon: icono('grilla') }} />
    </Tabs>
  );
}
