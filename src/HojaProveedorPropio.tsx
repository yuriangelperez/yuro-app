import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { avisar, confirmar } from './alerta';
import { Icono } from './iconos';
import { actualizarPalabras } from './notificaciones';
import { PROVEEDORES, type ProveedorPropio, proveedorDe, TIPOS_CUENTA, type TipoCuenta } from './proveedores';
import { useFinanzas } from './store';
import { c, PALETA } from './theme';
import { Boton, Chip, Hoja, Interruptor, s, tap } from './ui';

// "Otro": agregar (o editar) un banco o billetera que no está en la lista, ej. YoY. Elegís nombre, tipo y color,
// y si querés que también se lean sus avisos. Queda guardado y aparece como opción junto a los de siempre.
export default function HojaProveedorPropio({ visible, previo, nombreInicial = '', onCerrar, onListo }: {
  visible: boolean; previo?: ProveedorPropio; nombreInicial?: string; onCerrar: () => void; onListo?: (p: ProveedorPropio) => void;
}) {
  const { proveedoresPropios, guardarProveedorPropio, borrarProveedorPropio } = useFinanzas();
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<TipoCuenta>('wallet');
  const [color, setColor] = useState(PALETA[0]);
  const [leerAvisos, setLeerAvisos] = useState(true);
  useEffect(() => {
    if (!visible) return;
    setNombre(previo?.nombre ?? nombreInicial);
    setTipo(previo?.tipo ?? 'wallet');
    setColor(previo?.color ?? PALETA[proveedoresPropios.length % PALETA.length]);
    setLeerAvisos(previo?.leerAvisos ?? true);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const guardar = () => {
    const n = nombre.trim();
    if (!n) return avisar('Escribí el nombre del banco o billetera');
    const k = n.toLowerCase();
    if (PROVEEDORES.some((p) => p.nombre.toLowerCase() === k) || (proveedorDe(n) && proveedorDe(n)!.nombre.toLowerCase() === k)) return avisar(`${n} ya está en la lista: elegilo de ahí`);
    if (proveedoresPropios.some((p) => p.id !== previo?.id && p.nombre.toLowerCase() === k)) return avisar(`Ya agregaste ${n}`);
    tap(true);
    const datos = { nombre: n, tipo, color, leerAvisos };
    const id = guardarProveedorPropio({ ...datos, id: previo?.id });
    actualizarPalabras(); // el servicio de avisos empieza (o deja) de escuchar esta app
    onListo?.({ ...datos, id });
    onCerrar();
  };
  const borrar = async () => {
    if (!previo) return;
    if (!(await confirmar(`¿Quitar ${previo.nombre}?`, 'Deja de aparecer en la lista y no se leen más sus avisos. Tus cuentas y movimientos no se tocan.', 'Quitar'))) return;
    tap(true);
    borrarProveedorPropio(previo.id);
    actualizarPalabras();
    onCerrar();
  };

  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo={previo ? `Editar ${previo.nombre}` : 'Otro banco o billetera'}>
      <View style={{ alignItems: 'center', marginBottom: 14 }}>
        <View style={{ width: 64, height: 64, borderRadius: 18, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: c.sobre, fontSize: 26, fontWeight: '800' }}>{(nombre.trim()[0] ?? '?').toUpperCase()}</Text>
        </View>
      </View>
      <Text style={[s.h, { marginBottom: 6 }]}>Nombre</Text>
      <TextInput value={nombre} onChangeText={setNombre} placeholder="Ej. YoY" placeholderTextColor={c.muted} autoFocus={!previo}
        style={{ backgroundColor: c.card2, color: c.text, borderRadius: 14, borderWidth: 1, borderColor: c.border, paddingHorizontal: 14, height: 50, fontSize: 16, marginBottom: 14 }} />
      <Text style={[s.h, { marginBottom: 6 }]}>Tipo</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 }}>
        {TIPOS_CUENTA.filter((t) => t.t !== 'cash').map((t) => <Chip key={t.t} label={t.label} on={tipo === t.t} onPress={() => setTipo(t.t)} />)}
      </View>
      <Text style={[s.h, { marginBottom: 8 }]}>Color</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
        {PALETA.map((x) => (
          <Pressable key={x} onPress={() => { tap(); setColor(x); }} accessibilityRole="radio" accessibilityState={{ selected: color === x }} accessibilityLabel={`Color ${x}`}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: x, alignItems: 'center', justifyContent: 'center', borderWidth: color === x ? 3 : 0, borderColor: c.text }}>
            {color === x && <Icono nombre="check" color={c.sobre} size={16} grosor={3} />}
          </Pressable>
        ))}
      </View>
      <Interruptor on={leerAvisos} onPress={() => setLeerAvisos(!leerAvisos)} titulo="Leer sus avisos" sub="Sus notificaciones de compras se anotan solas, como las de los bancos de la lista" />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <Icono nombre="idea" color={c.muted} size={16} />
        <Text style={[s.sub, { marginTop: 0, flex: 1 }]}>Para que se reconozca, la cuenta tiene que llamarse igual que la app.</Text>
      </View>
      <Boton titulo={previo ? 'Guardar cambios' : 'Agregar'} onPress={guardar} icono="check" />
      {previo && (
        <Pressable onPress={borrar} accessibilityRole="button" style={{ flexDirection: 'row', gap: 8, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
          <Icono nombre="basura" color={c.gasto} size={18} />
          <Text style={{ color: c.gasto, fontWeight: '600' }}>Quitar de la lista</Text>
        </Pressable>
      )}
    </Hoja>
  );
}
