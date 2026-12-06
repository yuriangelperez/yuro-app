import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { avisar } from './alerta';
import { useSesion } from './auth';
import { Icono, type NombreIcono } from './iconos';
import { hayServicio } from './notificaciones';
import { tieneAcceso } from '../modules/yuro-notificaciones';
import { sugerirCategoria } from './reglas';
import { useFinanzas } from './store';
import { c, catInfo, radio, suave } from './theme';
import { Avatar, centrado, CuadroIcono, Hoja, LogoApp, s, sinCategoria, tap } from './ui';
import { MESES, etiquetaMes, hoyYmd, mesActual, money, norm, sumaMes, ymdMenos } from './util';

// Piezas del Inicio del rediseño: saludo, "se anotaron solos hoy" y la primera sugerencia de la IA.

export { Degradado } from './ui';

// Botón cuadrado de 40 px del encabezado (ojo, campana); "punto" marca que hay algo nuevo.
export const BotonIcono = ({ icono, onPress, etiqueta, punto = false }: { icono: NombreIcono; onPress: () => void; etiqueta: string; punto?: boolean }) => (
  <Pressable onPress={() => { tap(); onPress(); }} hitSlop={4} accessibilityRole="button" accessibilityLabel={etiqueta}
    style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
    <Icono nombre={icono} color={c.text} size={20} />
    {punto && <View style={{ position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent, borderWidth: 1.5, borderColor: c.card }} />}
  </Pressable>
);

// Celu: el Inicio no tiene encabezado del sistema. "Hola, nombre" chico + mes grande; a la derecha, los botones (derecha).
// El cambio de mes va en una pastilla propia debajo, para que nada se pise (ni con el botón flotante de Expo Go).
export const Saludo = ({ derecha }: { derecha?: React.ReactNode }) => {
  const arriba = useSafeAreaInsets().top;
  const sesion = useSesion();
  const mes = useFinanzas((st) => st.mes);
  // Nombre de pila del perfil de Google (full_name, name o given_name, según lo que mande); sin nombre, solo "Hola"
  const meta = sesion?.user.user_metadata ?? {};
  const nombre = ((meta.given_name ?? meta.full_name ?? meta.name) as string | undefined)?.trim().split(/\s+/)[0];
  const anio = mes.slice(0, 4) !== hoyYmd().slice(0, 4) ? ` ${mes.slice(0, 4)}` : ''; // el año solo si no es el actual
  return (
    <View style={{ paddingTop: arriba + 12, paddingHorizontal: 16, paddingBottom: 6, ...centrado(760) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: c.muted, fontSize: 14 }} numberOfLines={1}>Hola{nombre ? `, ${nombre}` : ''}</Text>
          <Text style={{ color: c.text, fontSize: 26, fontWeight: '700', letterSpacing: -0.5, marginTop: 1 }} numberOfLines={1} adjustsFontSizeToFit>{MESES[+mes.slice(5) - 1]}{anio}</Text>
        </View>
        {derecha}
      </View>
      <View style={{ marginTop: 8 }}><PastillaMes /></View>
    </View>
  );
};

// Cambio de mes compacto: "‹ Este mes ›" en una pastilla de 32 px (Inicio, Movimientos).
export const PastillaMes = () => {
  const mes = useFinanzas((st) => st.mes);
  const setMes = useFinanzas((st) => st.setMes);
  const mover = (d: number) => { tap(); setMes(sumaMes(mes, d)); };
  const flecha = (d: number) => (
    <Pressable onPress={() => mover(d)} hitSlop={6} accessibilityRole="button" accessibilityLabel={d < 0 ? 'Mes anterior' : 'Mes siguiente'}
      style={({ pressed }) => ({ width: 34, height: 32, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <Icono nombre={d < 0 ? 'atras' : 'adelante'} color={c.muted} size={16} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', height: 32, borderRadius: radio.total, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }}>
      {flecha(-1)}
      <Text style={{ color: c.text, fontSize: 12, fontWeight: '600', minWidth: 74, textAlign: 'center' }}>{mes === mesActual() ? 'Este mes' : etiquetaMes(mes)}</Text>
      {flecha(1)}
    </View>
  );
};

// ---- Accesos directos del Inicio: se deslizan de costado y elegís cuáles y en qué orden (se guarda en el teléfono) ----
export type Acceso = { id: string; t: string; icono: NombreIcono; color: string; ruta: string };
export const ACCESOS: Acceso[] = [
  { id: 'planificados', t: 'Planificados', icono: 'calendario', color: c.transferencia, ruta: '/planificados' },
  { id: 'deudas', t: 'Deudas', icono: 'usuario', color: c.deuda, ruta: '/deudas' },
  { id: 'cuotas', t: 'Cuotas', icono: 'cuota', color: c.aviso, ruta: '/cuotas' },
  { id: 'ahorros', t: 'Ahorros', icono: 'ahorro', color: c.ahorro, ruta: '/ahorros' },
  { id: 'presupuestos', t: 'Presupuestos', icono: 'objetivo', color: c.accent, ruta: '/presupuestos' },
  { id: 'recurrentes', t: 'Recurrentes', icono: 'repetir', color: c.ingreso, ruta: '/recurrentes' },
  { id: 'cuentas', t: 'Cuentas', icono: 'banco', color: c.transferencia, ruta: '/cuentas' },
  { id: 'patrimonio', t: 'Patrimonio', icono: 'tendencia', color: c.ingreso, ruta: '/patrimonio' },
  { id: 'importar', t: 'Importar', icono: 'bajar', color: c.muted, ruta: '/importar' },
  { id: 'reglas', t: 'Reglas', icono: 'filtro', color: c.ia, ruta: '/reglas' },
  { id: 'calculadora', t: 'Calculadora', icono: 'calculadora', color: c.muted, ruta: '/calculadora' },
  { id: 'revisar', t: 'Revisar', icono: 'pulso', color: c.aviso, ruta: '/revisar' },
  { id: 'ia', t: 'Sugerencias IA', icono: 'chispa', color: c.ia, ruta: '/ia' },
  { id: 'plata', t: 'Tu plata', icono: 'billetera', color: c.ahorro, ruta: '/plata' },
  { id: 'avisos', t: 'Lectura de avisos', icono: 'campana', color: c.ia, ruta: '/avisos' },
];
export const ACCESOS_DEFECTO = ['planificados', 'deudas', 'cuotas', 'ahorros'];

const Atajo = ({ icono, color, t, onPress }: { icono: NombreIcono; color: string; t: string; onPress: () => void }) => (
  <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={t}
    style={({ pressed }) => ({ width: 92, minHeight: 84, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 12, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
    <CuadroIcono icono={icono} color={color} size={36} />
    <Text style={{ color: c.text, fontSize: 12, fontWeight: '600', marginTop: 8 }} numberOfLines={1}>{t}</Text>
  </Pressable>
);

export const AccesosInicio = () => {
  const guardados = useFinanzas((st) => st.accesos);
  const setAccesos = useFinanzas((st) => st.setAccesos);
  const [editando, setEditando] = useState(false);
  const elegidos = (guardados ?? ACCESOS_DEFECTO).filter((id) => ACCESOS.some((a) => a.id === id));
  const de = (id: string) => ACCESOS.find((a) => a.id === id)!;
  const lista = [...elegidos.map(de), ...ACCESOS.filter((a) => !elegidos.includes(a.id))]; // en la hoja: primero los elegidos, en su orden
  const alternar = (id: string) => { tap(); setAccesos(elegidos.includes(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id]); };
  const mover = (id: string, d: number) => {
    const i = elegidos.indexOf(id), j = i + d;
    if (i < 0 || j < 0 || j >= elegidos.length) return;
    tap();
    const n = [...elegidos];
    [n[i], n[j]] = [n[j], n[i]];
    setAccesos(n);
  };
  const flecha = (id: string, d: number, activa: boolean) => (
    <Pressable onPress={() => mover(id, d)} disabled={!activa} accessibilityRole="button" accessibilityLabel={d < 0 ? 'Subir' : 'Bajar'}
      style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: c.card2, alignItems: 'center', justifyContent: 'center', opacity: activa ? 1 : 0.3 }}>
      <Icono nombre={d < 0 ? 'sube' : 'baja'} color={c.text} size={16} />
    </Pressable>
  );
  return (
    <View style={{ marginBottom: 24 }}>
      <EncabezadoSeccion titulo="Accesos" accion="Editar" onAccion={() => setEditando(true)} />
      {/* Solo la fila se desliza: margen negativo para que el siguiente asome en el borde */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {elegidos.map((id) => { const a = de(id); return <Atajo key={id} icono={a.icono} color={a.color} t={a.t} onPress={() => router.push(a.ruta as never)} />; })}
        <Atajo icono="grilla" color={c.muted} t="Más" onPress={() => router.navigate('/mas')} />
      </ScrollView>
      <Hoja visible={editando} onCerrar={() => setEditando(false)} titulo="Tus accesos">
        <Text style={[s.sub, { marginBottom: 10, fontSize: 13 }]}>Elegí cuáles ver en el Inicio y ordenalos con las flechas. “Más” queda siempre al final.</Text>
        {lista.map((a, i) => {
          const on = elegidos.includes(a.id);
          const pos = elegidos.indexOf(a.id);
          return (
            <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
              <CuadroIcono icono={a.icono} color={a.color} size={36} />
              <Text style={{ color: c.text, fontSize: 15, fontWeight: '500', flex: 1 }} numberOfLines={1}>{a.t}</Text>
              {on && flecha(a.id, -1, pos > 0)}
              {on && flecha(a.id, 1, pos < elegidos.length - 1)}
              <Pressable onPress={() => alternar(a.id)} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={a.t} hitSlop={6}
                style={{ width: 46, height: 28, borderRadius: 14, backgroundColor: on ? c.accent : c.border, justifyContent: 'center', paddingHorizontal: 3, marginLeft: 4 }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: on ? c.sobre : c.text, alignSelf: on ? 'flex-end' : 'flex-start' }} />
              </Pressable>
            </View>
          );
        })}
        <Pressable onPress={() => { tap(); setAccesos(null); }} accessibilityRole="button" style={{ alignSelf: 'center', paddingVertical: 14 }}>
          <Text style={{ color: c.muted, fontWeight: '600' }}>Volver a los de siempre</Text>
        </Pressable>
      </Hoja>
    </View>
  );
};

// Título de sección del Inicio (20/700) con un enlace rosa a la derecha ("Ver todos", "Editar").
export const EncabezadoSeccion = ({ titulo, accion, onAccion, icono }: { titulo: string; accion?: string; onAccion?: () => void; icono?: React.ReactNode }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 }}>
    {icono}
    <Text style={{ color: c.text, fontSize: 18, fontWeight: '700', letterSpacing: -0.3, flex: 1 }} numberOfLines={1}>{titulo}</Text>
    {!!accion && (
      <Pressable onPress={() => { tap(); onAccion?.(); }} hitSlop={10} accessibilityRole="button">
        <Text style={{ color: c.accent, fontWeight: '600', fontSize: 14 }}>{accion}</Text>
      </Pressable>
    )}
  </View>
);

// "N gastos se anotaron solos hoy": movimientos de hoy que llegaron por los avisos del banco.
// Sin ninguno y sin el permiso dado, invita a activar la lectura de avisos.
export const AnotadosHoy = () => {
  const porAnio = useFinanzas((st) => st.porAnio);
  const hoy = hoyYmd();
  const autos = useMemo(() => (porAnio[hoy.slice(0, 4)] ?? []).filter((m) => m.origen === 'notificacion' && m.fecha === hoy), [porAnio, hoy]);
  const apps = [...new Set(autos.map((m) => m.metodo).filter(Boolean))].slice(0, 3);
  if (!autos.length && (!hayServicio || tieneAcceso())) return null;
  const sinPermiso = !autos.length;
  const soloGastos = autos.every((m) => m.tipo === 'Egreso');
  const que = autos.length === 1 ? (soloGastos ? 'gasto se anotó solo' : 'movimiento se anotó solo') : (soloGastos ? 'gastos se anotaron solos' : 'movimientos se anotaron solos');
  return (
    <Pressable
      onPress={() => { tap(); router.push(sinPermiso ? '/avisos' : { pathname: '/movimientos', params: { filtro: 'auto' } }); }}
      accessibilityRole="button"
      style={({ pressed }) => [s.card, { flexDirection: 'row', alignItems: 'center', padding: 14, marginBottom: 24, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={{ marginRight: 12 }}><CuadroIcono icono="rayo" color={c.ia} size={42} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: c.text, fontWeight: '600', fontSize: 15 }} numberOfLines={2}>
          {sinPermiso ? 'Que tus gastos se anoten solos' : `${autos.length} ${que} hoy`}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 }}>
          {apps.map((a) => <LogoApp key={a} nombre={a} />)}
          <Text style={[s.sub, { marginTop: 0, marginLeft: apps.length ? 2 : 0, fontSize: 13 }]} numberOfLines={1}>{sinPermiso ? 'Activá la lectura de avisos de tu banco' : 'desde tus avisos'}</Text>
        </View>
      </View>
      <Icono nombre="adelante" color={c.muted} size={18} />
    </Pressable>
  );
};

// "Yuro te sugiere": siempre visible. Arriba, una sugerencia grande para resolver de un toque (la de la IA o, si no hay,
// un movimiento sin categoría con la categoría que proponen tus reglas o tu historial). Debajo, el resto sin categoría.
// Sin nada pendiente: "Todo en orden" y un botón para pedirle sugerencias a la IA.
export const SugerenciaInicio = () => {
  const sugerencias = useFinanzas((st) => st.sugerenciasIA);
  const porAnio = useFinanzas((st) => st.porAnio);
  const reglas = useFinanzas((st) => st.reglas);
  const aplicar = useFinanzas((st) => st.aplicarSugerenciaIA);
  const descartar = useFinanzas((st) => st.descartarSugerenciaIA);
  const guardar = useFinanzas((st) => st.guardar);
  const [salteados, setSalteados] = useState<string[]>([]); // ✕ sobre una propuesta local: se oculta hasta volver a abrir la app
  const todos = useMemo(() => Object.values(porAnio).flat(), [porAnio]);
  // Solo las que siguen teniendo su movimiento y proponen algo concreto
  const validas = useMemo(() => {
    const movs = new Map(todos.map((m) => [m.id, m]));
    return sugerencias.flatMap((sug) => {
      const m = movs.get(sug.id);
      // Se descartan las que ya se cumplieron (ej. la categoría se puso sola después): no tiene sentido "pasar a Transporte" algo que ya está en Transporte
      const yaEsta = sug.tipo === 'Transferencia' ? m?.tipo === 'Transferencia' : !!m && m.tipo === sug.tipo && norm(m.categoria) === norm(sug.categoria);
      return m && !yaEsta && (sug.tipo === 'Transferencia' ? !!sug.cuentaContraria : !!sug.categoria) ? [{ sug, m }] : [];
    });
  }, [sugerencias, todos]);
  // Sin categoría de los últimos 30 días (sin repetir el que ya tiene sugerencia de la IA), con su propuesta si la hay
  const sinCat = useMemo(() => {
    const hoy = hoyYmd(), desde = ymdMenos(29), conIA = new Set(validas.map((x) => x.sug.id));
    return todos.filter((m) => sinCategoria(m) && m.fecha >= desde && m.fecha <= hoy && !conIA.has(m.id) && !salteados.includes(m.id))
      .sort((a, b) => (b.fecha + (b.hora ?? '')).localeCompare(a.fecha + (a.hora ?? '')))
      .map((m) => ({ m, propuesta: sugerirCategoria(m, reglas, todos) }));
  }, [todos, validas, reglas, salteados]);
  // La sugerencia grande: primero la de la IA; si no, el primer sin categoría que tenga propuesta
  const ia = validas[0];
  const local = !ia ? sinCat.find((x) => x.propuesta) : undefined;
  const resto = sinCat.filter((x) => x !== local);
  const ponerCategoria = async (id: string, categoria: string) => {
    const m = todos.find((x) => x.id === id);
    if (!m) return;
    tap(true);
    await guardar({ ...m, categoria });
  };
  const aceptar = async () => {
    if (ia) {
      tap(true);
      if ((await aplicar(ia.sug)) === 'sin-cuentas') avisar('No encontré las dos cuentas de esa transferencia. Revisala en Sugerencias de la IA.');
    } else if (local?.propuesta) await ponerCategoria(local.m.id, local.propuesta);
  };
  const saltear = () => { tap(); if (ia) descartar(ia.sug.id); else if (local) setSalteados((x) => [...x, local.m.id]); };
  const buscar = () => { tap(); router.push({ pathname: '/ia', params: { buscar: '1' } }); };
  const editar = (m: { id: string; fecha: string }) => { tap(); router.push({ pathname: '/nuevo', params: { id: m.id, fecha: m.fecha } }); };
  const boton = { minHeight: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 } as const;
  const total = validas.length + sinCat.length;
  const principal = ia ? { m: ia.m, esTransf: ia.sug.tipo === 'Transferencia', categoria: ia.sug.categoria ?? '', cuenta: ia.sug.cuentaContraria } : local ? { m: local.m, esTransf: false, categoria: local.propuesta ?? '', cuenta: undefined } : null;
  return (
    <View style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 }}>
        <Icono nombre="chispa" color={c.ia} size={20} />
        <Text style={{ color: c.text, fontSize: 18, fontWeight: '700', letterSpacing: -0.3, flex: 1 }}>Yuro te sugiere</Text>
        <Pressable onPress={() => { tap(); router.push('/ia'); }} hitSlop={10} accessibilityRole="button">
          <Text style={{ color: c.accent, fontWeight: '600', fontSize: 14 }}>{total > 1 ? `Ver las ${total}` : 'Ver todas'}</Text>
        </Pressable>
      </View>

      {principal && (() => {
        const { m, esTransf, categoria, cuenta } = principal;
        const fecha = m.fecha === hoyYmd() ? 'hoy' : `${+m.fecha.slice(8)}/${+m.fecha.slice(5, 7)}`;
        return (
          <View style={[s.card, { backgroundColor: suave(c.ia, '12'), borderColor: suave(c.ia, '40') }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Avatar categoria={esTransf ? m.categoria : categoria} metodo={m.metodo} tipo={m.tipo} size={44} />
              <View style={{ flex: 1, marginLeft: 12, minWidth: 0 }}>
                <Text style={[s.titulo, { fontSize: 16 }]} numberOfLines={1}>{m.concepto}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                  {!!m.metodo && <LogoApp nombre={m.metodo} size={18} />}
                  <Text style={[s.sub, { marginTop: 0, fontSize: 13 }]} numberOfLines={1}>{[m.metodo, [fecha, m.hora].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}</Text>
                </View>
              </View>
              <Text style={{ color: m.valor < 0 ? c.text : c.ingreso, fontWeight: '700', fontSize: 16, marginLeft: 8, fontVariant: ['tabular-nums'] }}>{money(m.valor, m.moneda).replace(/^-/, '−')}</Text>
            </View>
            <Text style={{ color: c.text, fontSize: 15, lineHeight: 22, marginTop: 14 }}>
              {esTransf ? (
                <>Parece una <Text style={{ fontWeight: '700' }}>transferencia {m.valor < 0 ? 'a' : 'desde'} {cuenta}</Text>, no un {m.valor < 0 ? 'gasto' : 'ingreso'}. ¿La pasamos?</>
              ) : (
                <>Está en <Text style={{ color: c.muted, textDecorationLine: m.categoria ? 'none' : 'line-through' }}>{m.categoria || 'Sin categoría'}</Text>. ¿Lo pasamos a <Text style={{ color: catInfo(categoria).color, fontWeight: '700' }}>{categoria}</Text>?</>
              )}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <Pressable onPress={aceptar} accessibilityRole="button" style={({ pressed }) => [boton, { flex: 1, backgroundColor: c.accent, flexDirection: 'row', gap: 6, opacity: pressed ? 0.85 : 1 }]}>
                <Icono nombre="check" color={c.sobre} size={18} grosor={2.6} />
                <Text style={{ color: c.sobre, fontWeight: '700', fontSize: 15, flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{esTransf ? 'Sí, transferencia' : `Sí, ${categoria}`}</Text>
              </Pressable>
              <Pressable onPress={() => editar(m)} accessibilityRole="button" style={({ pressed }) => [boton, { backgroundColor: c.card2, opacity: pressed ? 0.85 : 1 }]}>
                <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>Cambiar</Text>
              </Pressable>
              <Pressable onPress={saltear} accessibilityRole="button" accessibilityLabel="Descartar sugerencia" style={({ pressed }) => [boton, { borderWidth: 1, borderColor: c.border, paddingHorizontal: 12, opacity: pressed ? 0.85 : 1 }]}>
                <Icono nombre="cerrar" color={c.muted} size={18} />
              </Pressable>
            </View>
          </View>
        );
      })()}

      {resto.length > 0 && (
        <View style={[s.card, { padding: 0 }]}>
          {resto.slice(0, 3).map(({ m, propuesta }, i) => (
            <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
              <Avatar categoria="" metodo={m.metodo} tipo={m.tipo} size={38} />
              <View style={{ flex: 1, marginLeft: 12, minWidth: 0 }}>
                <Text style={s.titulo} numberOfLines={1}>{m.concepto}</Text>
                <Text style={[s.sub, { fontSize: 13 }]} numberOfLines={1}>Sin categoría · {money(m.valor, m.moneda).replace(/^-/, '−')}</Text>
              </View>
              {propuesta ? (
                <Pressable onPress={() => ponerCategoria(m.id, propuesta)} accessibilityRole="button" accessibilityLabel={`Poner categoría ${propuesta}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 12, borderRadius: radio.total, backgroundColor: suave(catInfo(propuesta).color, '1f'), marginLeft: 8, maxWidth: 140 }}>
                  <Icono nombre="check" color={catInfo(propuesta).color} size={14} grosor={2.6} />
                  <Text style={{ color: c.text, fontSize: 13, fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>{propuesta}</Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => editar(m)} accessibilityRole="button"
                  style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: radio.total, backgroundColor: c.card2, justifyContent: 'center', marginLeft: 8 }}>
                  <Text style={{ color: c.text, fontSize: 13, fontWeight: '600' }}>Elegir</Text>
                </Pressable>
              )}
            </View>
          ))}
          <Pressable onPress={buscar} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.border }}>
            <Icono nombre="chispa" color={c.ia} size={16} />
            <Text style={{ color: c.ia, fontWeight: '600', fontSize: 14 }}>{resto.length > 3 ? `Clasificar las ${resto.length} con IA` : 'Pedirle sugerencias a la IA'}</Text>
          </Pressable>
        </View>
      )}

      {!total && (
        <View style={[s.card, { flexDirection: 'row', alignItems: 'center', padding: 14 }]}>
          <View style={{ marginRight: 12 }}><CuadroIcono icono="check" color={c.ingreso} size={42} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontWeight: '600', fontSize: 15 }}>Todo en orden</Text>
            <Text style={[s.sub, { fontSize: 13 }]}>Tus últimos movimientos tienen categoría.</Text>
          </View>
          <Pressable onPress={buscar} accessibilityRole="button" accessibilityLabel="Buscar sugerencias" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 14, backgroundColor: suave(c.ia, '24'), marginLeft: 8 }}>
            <Icono nombre="chispa" color={c.ia} size={16} />
            <Text style={{ color: c.ia, fontWeight: '700' }}>Buscar</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
};
