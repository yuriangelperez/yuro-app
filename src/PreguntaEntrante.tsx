import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { origenesPosibles, pendientesDe } from './entrantes';
import { Icono } from './iconos';
import { useFinanzas } from './store';
import { c } from './theme';
import { Boton, Hoja, LogoApp, s, tap } from './ui';
import { money } from './util';

// "Entraron $10.000 a Naranja X · ¿De qué cuenta vinieron?": aparece al abrir Yuro (o al tocar su notificación) por cada
// "Te transferiste" / "Ingresaste" que llegó. Elegís la cuenta y queda como Transferencia; "Después" la vuelve a preguntar la próxima vez.
export default function PreguntaEntrante() {
  const entrantes = useFinanzas((st) => st.entrantes);
  const porAnio = useFinanzas((st) => st.porAnio);
  const cuentas = useFinanzas((st) => st.cuentas);
  const responder = useFinanzas((st) => st.responderEntrante);
  const foco = useFinanzas((st) => st.entranteFoco); // el de la notificación que tocaste va primero
  const [despues, setDespues] = useState<string[]>([]); // solo por esta vez que abriste la app
  const lista = useMemo(() => pendientesDe(entrantes, Object.values(porAnio).flat())
    .filter((x) => x.m.id === foco || !despues.includes(x.m.id))
    .sort((a, b) => (b.m.id === foco ? 1 : 0) - (a.m.id === foco ? 1 : 0)), [entrantes, porAnio, despues, foco]);
  const actual = lista[0];
  if (!actual) return null;
  const { m } = actual;
  const destino = cuentas.find((x) => x.id === m.cuentaId)?.nombre ?? m.metodo;
  const opciones = origenesPosibles(m, cuentas);
  const luego = () => { tap(); setDespues((d) => [...d, m.id]); if (foco === m.id) useFinanzas.setState({ entranteFoco: null }); };

  return (
    <Hoja visible onCerrar={luego} titulo={`Entraron ${money(m.valor, m.moneda)} a ${destino}`}>
      <Text style={[s.sub, { marginTop: 0, marginBottom: 12 }]}>¿De qué cuenta tuya vinieron? Así queda como transferencia entre tus cuentas y no cuenta como ingreso.</Text>
      <ScrollView style={{ maxHeight: 320 }}>
        {opciones.map((x) => (
          <Pressable key={x.id} onPress={() => { tap(true); responder(m.id, x.id); }} accessibilityRole="button" accessibilityLabel={`Vino de ${x.nombre}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderBottomWidth: 1, borderBottomColor: c.border }}>
            <LogoApp nombre={x.nombre} size={32} />
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '600', flex: 1 }} numberOfLines={1}>{x.nombre}</Text>
            <Icono nombre="adelante" color={c.muted} size={18} />
          </Pressable>
        ))}
        {!opciones.length && <Text style={[s.sub, { marginBottom: 8 }]}>No tenés otra cuenta en {m.moneda}. Creala en Más › Cuentas y te lo vuelvo a preguntar.</Text>}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
        <View style={{ flex: 1 }}><Boton titulo="Después" variante="borde" onPress={luego} /></View>
        <View style={{ flex: 1 }}><Boton titulo="Es un ingreso" variante="borde" color={c.ingreso} onPress={() => { tap(); responder(m.id, null); }} /></View>
      </View>
      {lista.length > 1 && <Text style={[s.sub, { textAlign: 'center', marginTop: 10 }]}>Quedan {lista.length - 1} más para responder</Text>}
    </Hoja>
  );
}
