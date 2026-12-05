import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { mensajeError } from '../src/alerta';
import { entrarConGoogle, urlDeRegreso } from '../src/auth';
import { useFinanzas } from '../src/store';
import { c, suave } from '../src/theme';
import { centrado, Degradado, tap } from '../src/ui';
import { Icono } from '../src/iconos';

// Pantalla de entrada: sin sesión no se ve nada más (ver el guard en _layout.tsx).
export default function Login() {
  const [trabajando, setTrabajando] = useState(false);
  const setModoLocal = useFinanzas((s) => s.setModoLocal);
  const { error: errorDeRuta } = useLocalSearchParams<{ error?: string }>(); // lo manda la ruta /auth si el canje falló
  const [error, setError] = useState<string | null>(null);

  const entrar = async () => {
    tap(true);
    setError(null);
    setTrabajando(true);
    try {
      await entrarConGoogle(); // en web redirige a Google; en el celular abre el navegador y vuelve sola
    } catch (e) {
      setError(mensajeError(e));
    }
    setTrabajando(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: 24 }}>
      <Degradado />
      <View style={centrado(420)}>
        {/* Ícono de la app en un cuadrado con el degradado rosa/violeta */}
        <View style={{ alignItems: 'center' }}>
          <View style={{ width: 88, height: 88, borderRadius: 28, overflow: 'hidden', backgroundColor: c.card, borderWidth: 1, borderColor: suave(c.accent, '55'), alignItems: 'center', justifyContent: 'center' }}>
            <Degradado />
            <Icono nombre="billetera" color={c.accent} size={44} grosor={1.8} />
          </View>
        </View>
        <Text style={{ color: c.text, fontSize: 38, fontWeight: '800', textAlign: 'center', marginTop: 16, letterSpacing: -1 }}>Yuro</Text>
        <Text style={{ color: c.muted, fontSize: 16, textAlign: 'center', marginTop: 8, marginBottom: 36, lineHeight: 23 }}>
          Tus gastos, ingresos y ahorros en un solo lugar.
        </Text>

        <Pressable
          onPress={entrar}
          disabled={trabajando}
          style={{ backgroundColor: c.accent, minHeight: 56, borderRadius: 18, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', opacity: trabajando ? 0.7 : 1 }}
        >
          {trabajando && <ActivityIndicator color={c.sobre} style={{ marginRight: 10 }} />}
          <Text style={{ color: c.sobre, fontWeight: '700', fontSize: 16 }}>{trabajando ? 'Abriendo Google…' : 'Continuar con Google'}</Text>
        </Pressable>

        <Pressable onPress={() => { tap(); setModoLocal(true); }} disabled={trabajando} style={{ minHeight: 54, justifyContent: 'center', borderRadius: 18, alignItems: 'center', marginTop: 10, borderWidth: 1, borderColor: c.border, backgroundColor: c.card }}>
          <Text style={{ color: c.text, fontWeight: '600', fontSize: 15 }}>Continuar sin cuenta</Text>
        </Pressable>
        <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 8, lineHeight: 17 }}>
          Sin cuenta, todo queda en este teléfono. Podés pasarlo a la nube después, desde Ajustes.
        </Text>

        {!!(error || errorDeRuta) && <Text style={{ color: c.gasto, marginTop: 14, textAlign: 'center', lineHeight: 19 }}>{error || errorDeRuta}</Text>}
        {__DEV__ && <Text selectable style={{ color: c.muted, fontSize: 11, textAlign: 'center', marginTop: 14 }}>Dirección de regreso (debe estar en Supabase → Redirect URLs):{'\n'}{urlDeRegreso()}</Text>}

        <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 28, lineHeight: 18 }}>
          Google solo sirve para identificarte. Tus datos son privados.
        </Text>
      </View>
    </View>
  );
}
