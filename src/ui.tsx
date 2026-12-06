import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Link, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect as RectSvg, Stop } from 'react-native-svg';
import { Children, Fragment, type ReactElement, isValidElement, useEffect, useId, useRef, useState } from 'react';
import { type TextStyle, Animated, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { type Nivel, useFinanzas } from './store';
import { c, catInfo, metInfo, PALETA, radio, suave, TOQUE } from './theme';
import { Icono, ICONOS_CATEGORIA, iconoDe, iconoMetodo, type NombreIcono } from './iconos';
import { MONEDAS, type Moneda, type Movimiento } from './types';
import { diasDelMes, etiquetaMes, fechaCorta, hoyYmd, MESES, money, sumaMes } from './util';

// ---- Responsive (web en compu/tablet) ----
// escritorio: barra lateral y dos columnas; el contenido nunca se estira más que MAX.
export const MAX = 1560;
export const MAX_FORM = 680;
export const useLayout = () => {
  const { width } = useWindowDimensions();
  return { ancho: width, escritorio: width >= 900, tablet: width >= 600 };
};
export const centrado = (max = MAX) => ({ width: '100%', maxWidth: max, alignSelf: 'center' }) as const;

const aplanar = (n: React.ReactNode): React.ReactNode[] =>
  Children.toArray(n).flatMap((x) => (isValidElement(x) && x.type === Fragment ? aplanar((x.props as { children?: React.ReactNode }).children) : [x]));

// En pantallas anchas reparte los bloques en 2 columnas (3 si hay mucho ancho); en el celu, uno abajo del otro.
export const Columnas = ({ izq, der }: { izq: React.ReactNode; der: React.ReactNode }) => {
  const { ancho, escritorio } = useLayout();
  if (!escritorio) return <>{izq}{der}</>;
  const tres = ancho - 230 >= 1250;
  const cols: React.ReactNode[][] = tres ? [[], [], []] : [aplanar(izq), aplanar(der)];
  if (tres) {
    // reparte en 3 columnas parejas, manteniendo el orden de lectura (izquierda a derecha)
    const todos = [...aplanar(izq), ...aplanar(der)];
    const por = Math.ceil(todos.length / 3);
    todos.forEach((x, i) => cols[Math.min(2, Math.floor(i / por))].push(x));
  }
  return (
    <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
      {cols.map((col, i) => <View key={i} style={{ flex: 1, minWidth: 0 }}>{col}</View>)}
    </View>
  );
};

// ---- Piezas del rediseño: encabezado, hero, listas agrupadas, progreso, formularios ----

// Fondo del hero: brillo rosa arriba a la derecha y violeta abajo, sobre el color de tarjeta.
// En Android el SVG con width/height "100%" dentro de una capa absoluta no tomaba el tamaño de la tarjeta (quedaba un
// rectángulo cortado): se mide la capa (absoluteFill, sin tamaños propios) y el SVG se dibuja en píxeles con esa medida.
// Así cubre los 4 bordes aunque la tarjeta cambie de alto. Ids únicos por si hay más de uno en pantalla.
export const Degradado = () => {
  const [t, setT] = useState({ w: 0, h: 0 });
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { w, h } = t;
  const r = Math.max(w, h);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; if (Math.abs(width - w) > 0.5 || Math.abs(height - h) > 0.5) setT({ w: width, h: height }); }}>
      {w > 0 && h > 0 && (
        <Svg width={w} height={h}>
          <Defs>
            <RadialGradient id={`rosa${id}`} cx={w} cy={0} r={r * 0.95} fx={w} fy={0} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={c.accent} stopOpacity={0.3} />
              <Stop offset="1" stopColor={c.accent} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id={`violeta${id}`} cx={0} cy={h} r={r * 0.85} fx={0} fy={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={c.ia} stopOpacity={0.24} />
              <Stop offset="1" stopColor={c.ia} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <RectSvg x={0} y={0} width={w} height={h} fill={`url(#rosa${id})`} />
          <RectSvg x={0} y={0} width={w} height={h} fill={`url(#violeta${id})`} />
        </Svg>
      )}
    </View>
  );
};

// Relleno rosa → violeta (el del botón "+"), medido igual que Degradado para que cubra cualquier tamaño.
export const DegradadoLineal = () => {
  const [t, setT] = useState({ w: 0, h: 0 });
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; if (Math.abs(width - t.w) > 0.5 || Math.abs(height - t.h) > 0.5) setT({ w: width, h: height }); }}>
      {t.w > 0 && t.h > 0 && (
        <Svg width={t.w} height={t.h}>
          <Defs>
            <LinearGradient id={`lin${id}`} x1={0} y1={0} x2={t.w} y2={t.h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={c.accent} />
              <Stop offset="1" stopColor={c.ia} />
            </LinearGradient>
          </Defs>
          <RectSvg x={0} y={0} width={t.w} height={t.h} fill={`url(#lin${id})`} />
        </Svg>
      )}
    </View>
  );
};

// Encabezado grande de pantalla (reemplaza la barra del sistema): volver, título, una línea de ayuda y una acción a la derecha.
// atras: true = volver a la pantalla anterior; una ruta = ir ahí (ej. pestañas que en el celu se abren desde "Más").
export const Encabezado = ({ titulo, sub, atras, derecha, ancho = MAX }: { titulo: string; sub?: string; atras?: boolean | string; derecha?: React.ReactNode; ancho?: number }) => {
  const arriba = useSafeAreaInsets().top;
  const volver = () => { tap(); if (typeof atras === 'string') router.navigate(atras as never); else if (router.canGoBack()) router.back(); else router.navigate('/'); };
  return (
    <View style={{ paddingTop: arriba + 14, paddingHorizontal: 16, paddingBottom: 10, ...centrado(ancho) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {!!atras && (
          <Pressable onPress={volver} hitSlop={8} accessibilityRole="button" accessibilityLabel="Volver"
            style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
            <Icono nombre="atras" color={c.text} size={22} />
          </Pressable>
        )}
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.6, flex: 1 }} numberOfLines={1} adjustsFontSizeToFit>{titulo}</Text>
        {derecha}
      </View>
      {!!sub && <Text style={{ color: c.muted, fontSize: 14, lineHeight: 19, marginTop: 6 }} numberOfLines={2}>{sub}</Text>}
    </View>
  );
};

// Monto como en las capturas: el signo de moneda chico y gris, la parte entera grande y los centavos atenuados.
// Recibe el texto ya formateado con money(); si no es un monto (ej. "Poné tu primer tope") lo muestra tal cual.
const PARTES_MONTO = /^([-−+]?)(\$|US\$|₮)\s?([\d.]+)(,\d+)?$/;
export const Cifra = ({ texto, size = 40, color = c.text, peso = '800' }: { texto: string; size?: number; color?: string; peso?: '600' | '700' | '800' }) => {
  const p = PARTES_MONTO.exec(texto.trim());
  const base: TextStyle = { color, fontSize: size, fontWeight: peso, letterSpacing: -0.035 * size, fontVariant: ['tabular-nums'] };
  if (!p) return <Text style={base} numberOfLines={1} adjustsFontSizeToFit>{texto}</Text>;
  const [, signo, pref, ent, dec] = p;
  return (
    <Text style={base} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={texto}>
      {!!signo && <Text>{signo === '-' ? '−' : signo}</Text>}
      {/* En el número grande el signo va chico y gris; en los chicos, del mismo color y apenas menor (como en las capturas) */}
      <Text style={size >= 28 ? { color: c.muted, fontSize: Math.round(size * 0.55), fontWeight: '700', letterSpacing: 0 } : { fontSize: Math.round(size * 0.9), letterSpacing: 0 }}>{pref}{size >= 16 ? ' ' : ''}</Text>
      <Text>{ent}</Text>
      {!!dec && <Text style={{ color: suave(color === c.text ? c.muted : color, 'b3'), fontSize: Math.round(size * 0.6) }}>{dec}</Text>}
    </Text>
  );
};

// Tarjeta del número principal: fondo oscuro con brillo rosa arriba a la derecha y violeta abajo a la izquierda.
export const TarjetaHero = ({ children, style }: { children: React.ReactNode; style?: object }) => (
  <View style={[{ backgroundColor: c.heroBg, borderRadius: 26, borderWidth: 1, borderColor: c.heroBorde, padding: 20, marginBottom: 14, overflow: 'hidden' }, style]}>
    <Degradado />
    {children}
  </View>
);

// Número principal de la pantalla sobre el degradado rosa/violeta, con 1-2 datos secundarios en un recuadro oscuro (children).
export const Hero = ({ etiqueta, valor, color = c.text, nota, derecha, children }: { etiqueta: string; valor: string; color?: string; nota?: string; derecha?: React.ReactNode; children?: React.ReactNode }) => (
  <TarjetaHero>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <Text style={{ color: c.muted, fontSize: 14, fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>{etiqueta}</Text>
      {derecha}
    </View>
    <View style={{ marginTop: 6 }}><Cifra texto={valor} size={PARTES_MONTO.test(valor.trim()) ? 40 : 30} color={color} /></View>
    {!!nota && <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>{nota}</Text>}
    {children && <View style={{ backgroundColor: suave(c.bg, '99'), borderRadius: 18, padding: 14, marginTop: 16 }}>{children}</View>}
  </TarjetaHero>
);

// Dato del recuadro del Hero: etiqueta gris y valor; alinear a la derecha para el segundo dato.
export const DatoHero = ({ etiqueta, valor, color = c.text, derecha = false }: { etiqueta: string; valor: string; color?: string; derecha?: boolean }) => (
  <View style={{ flex: 1, alignItems: derecha ? 'flex-end' : 'flex-start' }}>
    <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={1}>{etiqueta}</Text>
    <Text style={{ color, fontSize: 19, fontWeight: '800', marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{valor}</Text>
  </View>
);

// Grupo de una lista: encabezado en mayúsculas chicas con un total o una acción a la derecha, y las filas en una tarjeta.
export const GrupoLista = ({ titulo, total, accion, onAccion, children, sinTarjeta = false }: { titulo: string; total?: string; accion?: string; onAccion?: () => void; children: React.ReactNode; sinTarjeta?: boolean }) => (
  <View style={{ marginBottom: 16 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8, paddingHorizontal: 4 }}>
      <Text style={[s.h, { flex: 1, marginBottom: 0 }]} numberOfLines={1}>{titulo}</Text>
      {!!total && <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>{total}</Text>}
      {!!accion && <Pressable onPress={() => { tap(); onAccion?.(); }} hitSlop={8} accessibilityRole="button"><Text style={{ color: c.accent, fontWeight: '600' }}>{accion}</Text></Pressable>}
    </View>
    {sinTarjeta ? children : <View style={{ backgroundColor: c.card, borderRadius: radio.xl, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>{children}</View>}
  </View>
);

// Fila de lista: ícono en cuadrado de color suave, título, metadato gris y monto a la derecha.
export const FilaLista = ({ icono, color, titulo, sub, valor, valorColor = c.text, subValor, onPress, ultimo = false, derecha }: { icono: NombreIcono | string; color: string; titulo: string; sub?: string; valor?: string; valorColor?: string; subValor?: string; onPress?: () => void; ultimo?: boolean; derecha?: React.ReactNode }) => (
  <Pressable onPress={onPress ? () => { tap(); onPress(); } : undefined} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}
    style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14, borderBottomWidth: ultimo ? 0 : 1, borderBottomColor: c.border }}>
    <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: suave(color, '26'), alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
      <Icono nombre={iconoDe(icono)} color={color} size={21} />
    </View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={s.titulo} numberOfLines={1}>{titulo}</Text>
      {!!sub && <Text style={s.sub} numberOfLines={1}>{sub}</Text>}
    </View>
    {(valor !== undefined || subValor) && (
      <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
        {valor !== undefined && <Text style={{ color: valorColor, fontWeight: '700', fontSize: 15 }}>{valor}</Text>}
        {!!subValor && <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>{subValor}</Text>}
      </View>
    )}
    {derecha}
    {onPress && !derecha && valor === undefined && <Icono nombre="adelante" color={c.muted} size={18} />}
  </Pressable>
);

// Ícono en cuadrado de color suave (el mismo de FilaLista), para filas armadas a mano.
export const CuadroIcono = ({ icono, color, size = 42 }: { icono: NombreIcono | string; color: string; size?: number }) => (
  <View style={{ width: size, height: size, borderRadius: Math.round(size / 3), backgroundColor: suave(color, '26'), alignItems: 'center', justifyContent: 'center' }}>
    <Icono nombre={iconoDe(icono)} color={color} size={Math.round(size / 2)} />
  </View>
);

// Acción secundaria como pastilla chica (Se cumplió, Pagar, Editar…); "fuerte" la rellena un poco más.
// No llama a tap(): lo hace cada acción (algunas con tap(true)).
export const ChipAccion = ({ t, color = c.muted, fuerte = false, icono, onPress }: { t: string; color?: string; fuerte?: boolean; icono?: NombreIcono; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button"
    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: radio.total, backgroundColor: suave(color, fuerte ? '33' : '1a'), borderWidth: 1, borderColor: suave(color, '33') }}>
    {icono && <Icono nombre={icono} color={color} size={15} />}
    <Text style={{ color: color === c.muted ? c.text : color, fontWeight: fuerte ? '700' : '600', fontSize: 13.5 }}>{t}</Text>
  </Pressable>
);

// Progreso grueso y redondeado con el porcentaje a la derecha (cuotas, presupuestos, reservas, deudas).
export const BarraProgreso = ({ valor, color, etiqueta, detalle }: { valor: number; color: string; etiqueta?: string; detalle?: string }) => {
  const v = Math.max(0, Math.round(valor));
  return (
    <View style={{ marginTop: 10 }}>
      {(etiqueta || detalle) && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
          <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={1}>{etiqueta}</Text>
          <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={1}>{detalle}</Text>
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}><Barra valor={v} color={color} alto={12} /></View>
        <Text style={{ color: v >= 100 ? color : c.text, fontWeight: '700', fontSize: 13, minWidth: 40, textAlign: 'right' }}>{v}%</Text>
      </View>
    </View>
  );
};

// Fila de formulario: etiqueta a la izquierda, valor o control a la derecha, separada por línea fina.
export const FormFila = ({ etiqueta, valor, onPress, ultimo = false, children }: { etiqueta: string; valor?: string; onPress?: () => void; ultimo?: boolean; children?: React.ReactNode }) => (
  <Pressable onPress={onPress ? () => { tap(); onPress(); } : undefined} disabled={!onPress}
    style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: ultimo ? 0 : 1, borderBottomColor: c.border, gap: 12 }}>
    <Text style={{ color: c.muted, fontSize: 15 }}>{etiqueta}</Text>
    <View style={{ flex: 1, alignItems: 'flex-end', minWidth: 0 }}>
      {children ?? <Text style={{ color: c.text, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{valor}</Text>}
    </View>
    {onPress && <Icono nombre="adelante" color={c.muted} size={16} />}
  </Pressable>
);

// Monto grande y centrado arriba de un formulario (teclado numérico del celu). Se lee con parseMonto al guardar.
// children: debajo del número (p. ej. el selector de moneda).
export const MontoGrande = ({ valor, onChange, moneda = 'ARS', color = c.text, etiqueta, autoFocus, children }: { valor: string; onChange: (t: string) => void; moneda?: Moneda; color?: string; etiqueta?: string; autoFocus?: boolean; children?: React.ReactNode }) => (
  <View style={{ alignItems: 'center', paddingTop: 6, paddingBottom: 16 }}>
    {!!etiqueta && <Text style={{ color: c.muted, fontSize: 14, fontWeight: '600', marginBottom: 2 }}>{etiqueta}</Text>}
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', maxWidth: '100%' }}>
      <Text style={{ color: valor ? color : c.muted, fontSize: 30, fontWeight: '800', marginRight: 4 }}>{moneda === 'ARS' ? '$' : moneda}</Text>
      <TextInput
        value={valor}
        onChangeText={(t) => onChange(t.replace(/[^\d.,]/g, ''))}
        autoFocus={autoFocus}
        keyboardType="decimal-pad"
        inputMode="decimal"
        placeholder="0"
        placeholderTextColor={c.muted}
        accessibilityLabel={etiqueta ?? 'Monto'}
        style={{ width: Math.max(56, (valor.length || 1) * 25 + 12), maxWidth: '85%', color, fontSize: 42, fontWeight: '800', paddingVertical: 2, textAlign: 'center', outlineStyle: 'none' } as object}
      />
    </View>
    {children && <View style={{ marginTop: 10 }}>{children}</View>}
  </View>
);

// Tarjeta de formulario: agrupa FormFila / SelectorFecha enFila en un solo bloque.
export const FormTarjeta = ({ children }: { children: React.ReactNode }) => (
  <View style={{ backgroundColor: c.card, borderRadius: radio.xl, borderWidth: 1, borderColor: c.border, overflow: 'hidden', marginBottom: 14 }}>{children}</View>
);

// Campo de texto para usar dentro de FormFila (sin fondo, alineado a la derecha).
export const CampoFila = (props: React.ComponentProps<typeof TextInput>) => (
  <TextInput placeholderTextColor={c.muted} {...props} style={[{ color: c.text, fontSize: 15, fontWeight: '600', textAlign: 'right', width: '100%', paddingVertical: 6, outlineStyle: 'none' } as object, props.style]} />
);

// Botón principal grande fijo abajo de la pantalla.
export const BotonFijo = ({ titulo, onPress, icono, deshabilitado = false, color = c.accent }: { titulo: string; onPress: () => void; icono?: NombreIcono; deshabilitado?: boolean; color?: string }) => (
  <BarraAccion><Boton titulo={titulo} onPress={onPress} icono={icono} deshabilitado={deshabilitado} color={color} /></BarraAccion>
);

// ---- Tablero: tarjetas que se pueden reordenar y ocultar (se guarda en el dispositivo) ----
type BloqueProps = { id: string; nombre: string; children?: React.ReactNode };
export const Bloque = ({ children }: BloqueProps) => <>{children}</>;

type PrefTablero = { orden: string[]; ocultos: string[]; colum: Record<string, number> };
type Rect = { x: number; y: number; w: number; h: number };
const PREF0: PrefTablero = { orden: [], ocultos: [], colum: {} };

// editarAbajo: el botón "Editar tarjetas" va al final (no como fila suelta arriba de todo).
// editando/onEditando: opcional, para abrir la edición desde afuera (ej. el botón "Personalizar" del encabezado del Inicio).
// etiquetaEditar: el texto del botón ("Editar tarjetas" por defecto).
export const Tablero = ({ id, children, ocultosPorDefecto = [], ordenPorDefecto = [], unaColumna = false, editarAbajo = false, editando: editandoFuera, onEditando, etiquetaEditar = 'Editar tarjetas' }: { id: string; children: React.ReactNode; ocultosPorDefecto?: string[]; ordenPorDefecto?: string[]; unaColumna?: boolean; editarAbajo?: boolean; editando?: boolean; onEditando?: (v: boolean) => void; etiquetaEditar?: string }) => {
  const { ancho, escritorio } = useLayout();
  const clave = `tablero:${id}`;
  const [pref, setPref] = useState<PrefTablero>({ ...PREF0, orden: ordenPorDefecto, ocultos: ocultosPorDefecto }); // sin preferencia guardada, se parte de una vista limpia
  const [editandoDentro, setEditandoDentro] = useState(false);
  const editando = editandoFuera ?? editandoDentro;
  const setEditando = (f: (x: boolean) => boolean) => { const v = f(editando); setEditandoDentro(v); onEditando?.(v); };
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  const [destino, setDestino] = useState<{ col: number; idx: number } | null>(null);
  const desp = useRef(new Animated.ValueXY()).current;
  useEffect(() => {
    AsyncStorage.getItem(clave).then((v) => {
      if (!v) return;
      const guardada: PrefTablero = { ...PREF0, ...JSON.parse(v) };
      // Tarjetas nuevas que tu orden guardado no conoce: van detrás de la que las precede en el orden por defecto (no al final)
      const orden = [...guardada.orden];
      ordenPorDefecto.forEach((bid, i) => {
        if (orden.includes(bid)) return;
        const antes = ordenPorDefecto.slice(0, i).reverse().find((x) => orden.includes(x));
        orden.splice(antes ? orden.indexOf(antes) + 1 : 0, 0, bid);
      });
      setPref({ ...guardada, orden });
    }).catch(() => {});
  }, [clave]);
  const guardar = (p: PrefTablero) => { setPref(p); AsyncStorage.setItem(clave, JSON.stringify(p)).catch(() => {}); };

  const bloques = aplanar(children).filter((x): x is ReactElement<BloqueProps> => isValidElement(x) && !!(x.props as BloqueProps).id);
  const pos = (b: ReactElement<BloqueProps>) => { const i = pref.orden.indexOf(b.props.id); return i < 0 ? 1e6 : i; };
  const ordenados = bloques.map((b, i) => ({ b, i })).sort((x, y) => pos(x.b) - pos(y.b) || x.i - y.i).map((x) => x.b);
  const visibles = editando ? ordenados : ordenados.filter((b) => !pref.ocultos.includes(b.props.id));

  const n = !escritorio || unaColumna ? 1 : ancho - 230 >= 1250 ? 3 : 2;
  const por = Math.max(1, Math.ceil(visibles.length / n));
  // cada tarjeta va en la columna que elegiste; las que no elegiste se reparten parejo
  const cols: ReactElement<BloqueProps>[][] = Array.from({ length: n }, () => []);
  visibles.forEach((b, i) => cols[Math.min(n - 1, pref.colum[b.props.id] ?? Math.floor(i / por))].push(b));

  // ---- arrastre ----
  const medidas = useRef<{ cols: Rect[]; cards: { id: string; col: number; r: Rect }[] }>({ cols: [], cards: [] });
  const refCols = useRef<(View | null)[]>([]);
  const refCards = useRef<Record<string, View | null>>({});
  const vivo = useRef({ cols, pref, ordenados, n });
  vivo.current = { cols, pref, ordenados, n };
  const pans = useRef<Record<string, ReturnType<typeof PanResponder.create>>>({});

  const medir = (v: View | null) => new Promise<Rect>((ok) => (v ? v.measureInWindow((x, y, w, h) => ok({ x, y, w, h })) : ok({ x: 0, y: 0, w: 0, h: 0 })));
  const calcular = (bid: string, mx: number, my: number) => {
    const { cols: cs, cards } = medidas.current;
    if (!cs.length) return null;
    let col = cs.findIndex((r) => mx >= r.x && mx <= r.x + r.w);
    if (col < 0) col = cs.reduce((best, r, i) => (Math.abs(mx - (r.x + r.w / 2)) < Math.abs(mx - (cs[best].x + cs[best].w / 2)) ? i : best), 0);
    const idx = cards.filter((k) => k.col === col && k.id !== bid && k.r.y + k.r.h / 2 < my).length;
    return { col, idx };
  };
  const panDe = (bid: string) => (pans.current[bid] ??= PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: async () => {
      tap(true);
      desp.setValue({ x: 0, y: 0 });
      setArrastrando(bid);
      const { cols: cs } = vivo.current;
      const rc = await Promise.all(refCols.current.slice(0, cs.length).map(medir));
      const cards: { id: string; col: number; r: Rect }[] = [];
      for (let ci = 0; ci < cs.length; ci++) for (const b of cs[ci]) cards.push({ id: b.props.id, col: ci, r: await medir(refCards.current[b.props.id] ?? null) });
      medidas.current = { cols: rc, cards };
    },
    onPanResponderMove: (_e, g) => {
      desp.setValue({ x: g.dx, y: g.dy });
      const d = calcular(bid, g.moveX, g.moveY);
      setDestino((prev) => (prev && d && prev.col === d.col && prev.idx === d.idx ? prev : d));
    },
    onPanResponderRelease: (_e, g) => {
      const d = calcular(bid, g.moveX, g.moveY);
      const { cols: cs, pref: pf, ordenados: ord } = vivo.current;
      if (d) {
        const nuevas = cs.map((col) => col.map((b) => b.props.id).filter((x) => x !== bid));
        nuevas[d.col].splice(d.idx, 0, bid);
        const colum: Record<string, number> = { ...pf.colum };
        nuevas.forEach((col, ci) => col.forEach((x) => { colum[x] = ci; }));
        const enOrden = nuevas.flat();
        const resto = ord.map((b) => b.props.id).filter((x) => !enOrden.includes(x)); // ocultas que no se ven en las columnas
        guardar({ ...pf, orden: [...enOrden, ...resto], colum });
      }
      setArrastrando(null); setDestino(null); desp.setValue({ x: 0, y: 0 });
    },
    onPanResponderTerminate: () => { setArrastrando(null); setDestino(null); desp.setValue({ x: 0, y: 0 }); },
  }));

  // Mover con flechas (más fácil que arrastrar en el celu): d = -1 sube, +1 baja, 'fin' la manda al final
  const mover = (bid: string, d: number | 'fin') => {
    const ids = ordenados.map((b) => b.props.id);
    const i = ids.indexOf(bid), j = d === 'fin' ? ids.length - 1 : i + d;
    if (i < 0 || j < 0 || j >= ids.length || i === j) return;
    tap();
    ids.splice(i, 1);
    ids.splice(j, 0, bid);
    guardar({ ...pref, orden: ids });
  };
  const alternar = (bid: string) => {
    tap();
    guardar({ ...pref, orden: ordenados.map((b) => b.props.id), ocultos: pref.ocultos.includes(bid) ? pref.ocultos.filter((x) => x !== bid) : [...pref.ocultos, bid] });
  };
  const boton = (txt: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 40, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.85 : 1 })}>
      {txt === etiquetaEditar && <Icono nombre="ajustes" color={c.muted} size={16} />}
      <Text style={{ color: c.text, fontSize: 13, fontWeight: '600' }}>{txt}</Text>
    </Pressable>
  );
  const flechaT = (bid: string, d: number | 'fin', icono: NombreIcono, etiqueta: string, activa: boolean) => (
    <Pressable onPress={() => mover(bid, d)} disabled={!activa} accessibilityRole="button" accessibilityLabel={etiqueta} hitSlop={4}
      style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', opacity: activa ? 1 : 0.3 }}>
      <Icono nombre={icono} color={c.text} size={16} />
    </Pressable>
  );
  const marca = <View style={{ height: 56, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: c.accent, backgroundColor: c.accent + '22', marginBottom: 12 }} />;

  const pintar = (b: ReactElement<BloqueProps>) => {
    if (!editando) return <View key={b.props.id}>{b}</View>;
    const bid = b.props.id;
    const oculto = pref.ocultos.includes(bid);
    const mueve = arrastrando === bid;
    return (
      <Animated.View
        key={bid}
        ref={(v) => { refCards.current[bid] = v as unknown as View | null; }}
        style={[{ borderWidth: 1, borderStyle: 'dashed', borderColor: c.accent, borderRadius: 14, padding: 6, marginBottom: 12, backgroundColor: c.bg }, mueve && { zIndex: 50, opacity: 0.9, transform: desp.getTranslateTransform(), shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 12, elevation: 12 }]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
          <View {...panDe(bid).panHandlers} style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8, backgroundColor: c.accent + '33' }, { cursor: 'grab', userSelect: 'none', touchAction: 'none' } as object]}>
            <Text style={{ color: c.text, fontSize: 18 }}>⠿</Text>
            <Text style={{ color: c.text, fontWeight: '700', flex: 1 }} numberOfLines={1}>{b.props.nombre}</Text>
          </View>
          {flechaT(bid, -1, 'sube', 'Subir', ordenados[0]?.props.id !== bid)}
          {flechaT(bid, 1, 'baja', 'Bajar', ordenados[ordenados.length - 1]?.props.id !== bid)}
          {flechaT(bid, 'fin', 'bajar', 'Mandar al final', ordenados[ordenados.length - 1]?.props.id !== bid)}
          <Pressable onPress={() => alternar(bid)} accessibilityRole="switch" accessibilityState={{ checked: !oculto }} accessibilityLabel={`Mostrar ${b.props.nombre}`} hitSlop={4}
            style={{ width: 46, height: 28, borderRadius: 14, backgroundColor: oculto ? c.border : c.accent, justifyContent: 'center', paddingHorizontal: 3, marginLeft: 2 }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: oculto ? c.text : c.sobre, alignSelf: oculto ? 'flex-start' : 'flex-end' }} />
          </Pressable>
        </View>
        <View pointerEvents="none" style={{ opacity: oculto ? 0.35 : 1, maxHeight: 110, overflow: 'hidden' }}>{b}</View>
      </Animated.View>
    );
  };

  const controles = (
    <View style={{ flexDirection: 'row', justifyContent: editarAbajo ? 'center' : 'flex-end', gap: 8, marginBottom: 10 }}>
      {editando && boton('↺ Restablecer', () => { tap(); guardar(PREF0); })}
      {boton(editando ? '✓ Listo' : etiquetaEditar, () => { tap(); setEditando((x) => !x); })}
    </View>
  );
  return (
    <>
      {(!editarAbajo || editando) && controles}
      {editando && <Text style={[s.sub, { marginBottom: 10 }]}>Con el interruptor mostrás u ocultás cada tarjeta. Con las flechas la subís, la bajás o la mandás al final (también podés arrastrarla de la barra ⠿). Se guarda en este teléfono.</Text>}
      <View style={{ flexDirection: 'row', gap: 20, alignItems: editando ? 'stretch' : 'flex-start', zIndex: 1 }}>
        {cols.map((col, k) => (
          <View key={k} ref={(v) => { refCols.current[k] = v; }} style={{ flex: 1, minWidth: 0, minHeight: editando ? 120 : undefined }}>
            {col.flatMap((b, i) => {
              const marcar = destino && arrastrando && destino.col === k && destino.idx === col.filter((x) => x.props.id !== arrastrando).findIndex((x) => x === b) ? [<View key={`m${i}`}>{marca}</View>] : [];
              return [...marcar, pintar(b)];
            })}
            {destino && arrastrando && destino.col === k && destino.idx >= col.filter((x) => x.props.id !== arrastrando).length && marca}
          </View>
        ))}
      </View>
      {editarAbajo && !editando && controles}
    </>
  );
};

// Vibración corta al tocar (no disponible en web: se ignora).
export const tap = (fuerte = false) => {
  (fuerte ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium) : Haptics.selectionAsync()).catch(() => {});
};

export const colorValor = (m: Movimiento) => (m.tipo === 'Deuda' || m.tipo === 'Pago deuda' ? c.deuda : m.tipo === 'Transferencia' ? c.transferencia : m.tipo === 'Ahorro' ? c.ahorro : m.tipo === 'Ingreso' || m.valor > 0 ? c.ingreso : c.gasto); // un retiro de ahorro (valor positivo) sigue en color ahorro: no es un ingreso

// Iniciales de una app o banco para su "logo" (Naranja X → NX, Santander → S)
const iniciales = (nombre: string) => {
  const p = nombre.trim().split(/\s+/).filter(Boolean);
  return (p.length > 1 ? p.slice(0, 2).map((x) => x[0]).join('') : (p[0] ?? '?').slice(0, 1)).toUpperCase();
};

export const LogoApp = ({ nombre, size = 22 }: { nombre: string; size?: number }) => {
  // Un banco o billetera agregado con "Otro" usa el color que le elegiste
  const propio = useFinanzas((st) => st.proveedoresPropios.find((p) => p.nombre.trim().toLowerCase() === nombre.trim().toLowerCase())?.color);
  const color = propio ?? metInfo(nombre).color;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3.5, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: c.sobre, fontSize: size * 0.42, fontWeight: '800' }}>{iniciales(nombre)}</Text>
    </View>
  );
};

export const Card = ({ children, style }: { children: React.ReactNode; style?: object }) => <View style={[s.card, style]}>{children}</View>;

export const Titulo = ({ t, sub }: { t: string; sub?: string }) => (
  <View style={{ marginBottom: 10 }}>
    <Text style={s.cardTitulo}>{t}</Text>
    {sub && <Text style={s.sub}>{sub}</Text>}
  </View>
);

// Encabezado de sección: título a la izquierda y, si hay, un enlace "Ver todo ›" a la derecha.
export const Seccion = ({ t, sub, accion, ruta }: { t: string; sub?: string; accion?: string; ruta?: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 }}>
    <View style={{ flex: 1 }}>
      <Text style={s.cardTitulo}>{t}</Text>
      {sub && <Text style={s.sub}>{sub}</Text>}
    </View>
    {accion && ruta && (
      <Link href={ruta as never} asChild>
        <Pressable onPress={() => tap()} hitSlop={10}><Text style={{ color: c.accent, fontWeight: '600', fontSize: 13 }}>{accion} ›</Text></Pressable>
      </Link>
    )}
  </View>
);

// Fila de accesos rápidos: botón redondo con ícono y nombre debajo (como la botonera de Binance).
export const Acciones = ({ items }: { items: { emoji: string; label: string; ruta: string }[] }) => {
  const { escritorio } = useLayout();
  const botones = items.map((a) => (
    <Link key={a.ruta} href={a.ruta as never} asChild>
      <Pressable onPress={() => tap()} style={{ width: escritorio ? 84 : 70, alignItems: 'center' }}>
        <View style={{ width: escritorio ? 56 : 50, height: escritorio ? 56 : 50, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
          <Icono nombre={iconoDe(a.emoji)} color={c.accent} size={escritorio ? 24 : 22} />
        </View>
        <Text style={{ color: c.muted, fontSize: escritorio ? 12 : 11, marginTop: 6, fontWeight: '500' }} numberOfLines={1}>{a.label}</Text>
      </Pressable>
    </Link>
  ));
  if (escritorio) return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>{botones}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16, marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>
      {botones}
    </ScrollView>
  );
};

// Variación en pastilla: verde si sube, roja si baja.
export const Pastilla = ({ texto, positivo }: { texto: string; positivo: boolean }) => (
  <View style={{ alignSelf: 'flex-start', backgroundColor: (positivo ? c.ingreso : c.gasto) + '22', borderRadius: radio.total, paddingHorizontal: 10, paddingVertical: 4 }}>
    <Text style={{ color: positivo ? c.ingreso : c.gasto, fontWeight: '600', fontSize: 12 }}>{texto}</Text>
  </View>
);

// Lista de accesos agrupada: ícono en baldosa de color, título, una línea que explica y flecha (estilo ajustes de una billetera).
export const MenuGrupo = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <View style={{ marginBottom: 16 }}>
    <Text style={[s.h, { marginLeft: 4, marginBottom: 8 }]}>{titulo}</Text>
    <View style={{ backgroundColor: c.card, borderRadius: radio.xl, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>{children}</View>
  </View>
);

export const MenuItem = ({ emoji, color = c.accent, titulo, sub, ruta, onPress, ultimo = false }: { emoji: string; color?: string; titulo: string; sub?: string; ruta?: string; onPress?: () => void; ultimo?: boolean }) => {
  const fila = (
    <Pressable onPress={() => { tap(); onPress?.(); }} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: ultimo ? 0 : 1, borderBottomColor: c.border }}>
      <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: color + '26', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
        <Icono nombre={iconoDe(emoji)} color={color} size={20} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.titulo}>{titulo}</Text>
        {sub && <Text style={s.sub} numberOfLines={2}>{sub}</Text>}
      </View>
      <View style={{ marginLeft: 8 }}><Icono nombre="adelante" color={c.muted} size={18} /></View>
    </Pressable>
  );
  return ruta ? <Link href={ruta as never} asChild>{fila}</Link> : fila;
};

export const Avatar = ({ categoria, size = 40, metodo, tipo }: { categoria: string; size?: number; metodo?: string; tipo?: string }) => {
  // Sin categoría: en vez de la etiqueta gris, el ícono y el color de la cuenta con que se pagó (Mercado Pago, banco, efectivo…)
  const porCuenta = !categoria.trim() && !!metodo && (tipo === 'Ingreso' || tipo === 'Egreso');
  const i = porCuenta ? { color: metInfo(metodo).color, icono: iconoMetodo(metodo) as string } : catInfo(categoria);
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: i.color + '26', alignItems: 'center', justifyContent: 'center' }}>
      <Icono nombre={i.icono ?? 'tag'} color={i.color} size={Math.round(size * 0.55)} />
    </View>
  );
};

// ---- Componentes del sistema de diseño ----

// Botón principal. Texto oscuro sobre color (contraste AA); deshabilitado queda gris.
export const Boton = ({ titulo, onPress, color = c.accent, deshabilitado = false, variante = 'lleno', icono }: { titulo: string; onPress: () => void; color?: string; deshabilitado?: boolean; variante?: 'lleno' | 'borde'; icono?: NombreIcono }) => {
  const lleno = variante === 'lleno';
  const fg = deshabilitado ? c.muted : lleno ? c.sobre : c.text;
  return (
    <Pressable
      onPress={() => { if (deshabilitado) return; tap(true); onPress(); }}
      accessibilityRole="button"
      accessibilityState={{ disabled: deshabilitado }}
      style={({ pressed }) => ({ minHeight: 54, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12,
        backgroundColor: deshabilitado ? c.card2 : lleno ? color : 'transparent', borderWidth: lleno ? 0 : 1, borderColor: lleno ? 'transparent' : deshabilitado ? c.border : color,
        transform: [{ scale: pressed && !deshabilitado ? 0.98 : 1 }] })}
    >
      {icono && <Icono nombre={icono} color={fg} size={20} grosor={2.4} />}
      <Text style={{ color: fg, fontWeight: '700', fontSize: 16, flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{titulo}</Text>
    </Pressable>
  );
};

// Barra fija abajo de la pantalla para la acción principal (Guardar), siempre a mano con el pulgar.
export const BarraAccion = ({ children }: { children: React.ReactNode }) => (
  <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 16, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}>
    <View style={centrado(MAX_FORM)}>{children}</View>
  </View>
);

// Interruptor accesible en una fila con título y explicación.
export const Interruptor = ({ on, onPress, titulo, sub, color = c.accent }: { on: boolean; onPress: () => void; titulo: string; sub?: string; color?: string }) => (
  <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={titulo} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingVertical: 8, gap: 12 }}>
    <View style={{ flex: 1 }}>
      <Text style={{ color: c.text, fontSize: 15, fontWeight: '500' }}>{titulo}</Text>
      {sub && <Text style={{ color: c.muted, fontSize: 13, lineHeight: 18 }}>{sub}</Text>}
    </View>
    <View style={{ width: 48, height: 28, borderRadius: 14, backgroundColor: on ? color : c.border, justifyContent: 'center', paddingHorizontal: 3 }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: on ? c.sobre : '#ffffff', alignSelf: on ? 'flex-end' : 'flex-start' }} />
    </View>
  </Pressable>
);

// Hoja inferior: opciones secundarias (filtros, acciones de una fila) sin salir de la pantalla.
export const Hoja = ({ visible, onCerrar, titulo, children }: { visible: boolean; onCerrar: () => void; titulo: string; children: React.ReactNode }) => (
  <Modal visible={visible} transparent animationType="slide" onRequestClose={onCerrar}>
    <Pressable onPress={onCerrar} accessibilityLabel="Cerrar" style={{ flex: 1, backgroundColor: '#000000aa' }} />
    <View style={{ backgroundColor: c.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, borderColor: c.border, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, maxHeight: '85%' }}>
      <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: 8 }} />
      <View style={[{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }, centrado(MAX_FORM)]}>
        <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', flex: 1 }}>{titulo}</Text>
        <Pressable onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar" style={{ width: TOQUE, height: TOQUE, alignItems: 'center', justifyContent: 'center' }}>
          <Icono nombre="cerrar" color={c.muted} size={20} />
        </Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={centrado(MAX_FORM)}>{children}</ScrollView>
    </View>
  </Modal>
);

// Control segmentado: opciones de un mismo grupo, una elegida. 44 px de alto.
// Elegido en blanco con texto oscuro (como los chips); colorDe solo para los tipos de movimiento (gasto, ingreso, ahorro).
export function Segmentado<T extends string>({ opciones, valor, onChange, color = c.text, colorDe }: { opciones: { valor: T; label: string }[]; valor: T; onChange: (v: T) => void; color?: string; colorDe?: (v: T) => string }) {
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', backgroundColor: c.card, borderRadius: 14, padding: 4, gap: 4, borderWidth: 1, borderColor: c.border }}>
      {opciones.map((o) => {
        const on = o.valor === valor;
        const col = colorDe ? colorDe(o.valor) : color;
        return (
          <Pressable key={o.valor} onPress={() => { tap(); onChange(o.valor); }} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: TOQUE, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: on ? col : 'transparent' }}>
            <Text style={{ color: on ? c.sobre : c.muted, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Estado vacío: ícono, qué pasa y qué hacer.
export const Vacio = ({ icono = 'tag', color = c.accent, titulo, texto, accion, onPress }: { icono?: NombreIcono; color?: string; titulo: string; texto?: string; accion?: string; onPress?: () => void }) => (
  <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20, gap: 8 }}>
    <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: suave(color), alignItems: 'center', justifyContent: 'center' }}>
      <Icono nombre={icono} color={color} size={30} />
    </View>
    <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', textAlign: 'center', marginTop: 4 }}>{titulo}</Text>
    {texto && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 20, textAlign: 'center', maxWidth: 300 }}>{texto}</Text>}
    {accion && onPress && (
      <Pressable onPress={() => { tap(); onPress(); }} style={{ marginTop: 8, minHeight: 50, paddingHorizontal: 22, borderRadius: 18, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.sobre, fontWeight: '700', fontSize: 15 }}>{accion}</Text>
      </Pressable>
    )}
  </View>
);

// Barra de progreso que se llena con animación
export const Barra = ({ valor, color, alto = 10 }: { valor: number; color: string; alto?: number }) => {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: Math.max(0, Math.min(100, valor)), duration: 700, useNativeDriver: false }).start();
  }, [valor, anim]);
  return (
    <View style={{ height: alto, backgroundColor: c.border, borderRadius: alto / 2, overflow: 'hidden' }}>
      <Animated.View style={{ height: alto, borderRadius: alto / 2, backgroundColor: color, width: anim.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
};

// Consejo que explica algo de la pantalla; se cierra y no vuelve (se reactivan desde Ajustes).
export const Tip = ({ id, emoji = '💡', children }: { id: string; emoji?: string; children: React.ReactNode }) => {
  const oculto = useFinanzas((st) => st.tipsOcultos.includes(id));
  const ocultarTip = useFinanzas((st) => st.ocultarTip);
  if (oculto) return null;
  return (
    <View style={s.tip}>
      <View style={{ marginRight: 12, width: 34, height: 34, borderRadius: 11, backgroundColor: suave(c.ia, '22'), alignItems: 'center', justifyContent: 'center' }}><Icono nombre={iconoDe(emoji)} color={c.ia} size={17} /></View>
      <Text style={{ color: c.muted, flex: 1, fontSize: 13, lineHeight: 18 }}>{children}</Text>
      <Pressable onPress={() => { tap(); ocultarTip(id); }} hitSlop={12} accessibilityRole="button" accessibilityLabel="Cerrar consejo" style={{ marginLeft: 8 }}>
        <Icono nombre="cerrar" color={c.muted} size={18} />
      </Pressable>
    </View>
  );
};

// Elegido: blanco con texto oscuro (como en las capturas); con color propio, ese color (ej. tipos de movimiento).
export const Chip = ({ label, on, onPress, onLongPress, color = c.text, icono }: { label: string; on: boolean; onPress: () => void; onLongPress?: () => void; color?: string; icono?: string }) => (
  <Pressable
    onPress={() => { tap(); onPress(); }}
    onLongPress={onLongPress}
    accessibilityRole="button"
    accessibilityState={{ selected: on }}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, paddingVertical: 7, borderRadius: radio.total, backgroundColor: on ? color : c.card, borderWidth: 1, borderColor: on ? color : c.border, marginRight: 8, marginBottom: 8 }}
  >
    {icono && <Icono nombre={icono} color={on ? c.sobre : c.muted} size={16} />}
    <Text style={{ color: on ? c.sobre : c.muted, fontWeight: on ? '700' : '500', fontSize: 13 }}>{label}</Text>
  </Pressable>
);

// Elegir el ícono y el color de una categoría (al crearla o desde Ajustes › Categorías).
export const SelectorEstilo = ({ icono, color, onIcono, onColor }: { icono: string; color: string; onIcono: (i: string) => void; onColor: (col: string) => void }) => (
  <View>
    <Text style={{ color: c.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase', marginBottom: 8 }}>Ícono</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
      {ICONOS_CATEGORIA.map((i) => (
        <Pressable key={i} onPress={() => { tap(); onIcono(i); }} accessibilityRole="radio" accessibilityState={{ selected: icono === i }} accessibilityLabel={`Ícono ${i}`}
          style={{ width: TOQUE, height: TOQUE, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: icono === i ? suave(color) : c.card2, borderWidth: 1.5, borderColor: icono === i ? color : 'transparent' }}>
          <Icono nombre={i} color={icono === i ? color : c.muted} size={22} />
        </Pressable>
      ))}
    </View>
    <Text style={{ color: c.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase', marginBottom: 8 }}>Color</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
      {PALETA.map((col) => (
        <Pressable key={col} onPress={() => { tap(); onColor(col); }} accessibilityRole="radio" accessibilityState={{ selected: color === col }} accessibilityLabel={`Color ${col}`}
          style={{ width: TOQUE, height: TOQUE, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: color === col ? c.text : 'transparent' }}>
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: col, alignItems: 'center', justifyContent: 'center' }}>
            {color === col && <Icono nombre="check" color={c.sobre} size={16} grosor={3} />}
          </View>
        </Pressable>
      ))}
    </View>
  </View>
);

// Chip "+ Nueva" que se abre en un campo para escribir una categoría; al confirmar la agrega y la elige.
export const NuevaCategoria = ({ nivel, onCreada }: { nivel: Nivel; onCreada?: (nombre: string) => void }) => {
  const agregar = useFinanzas((st) => st.agregarCategoria);
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const setEstilo = useFinanzas((st) => st.setEstiloCategoria);
  const [icono, setIcono] = useState('tag');
  const [color, setColor] = useState<string>(PALETA[0]);
  const confirmar = () => {
    const n = texto.trim();
    if (n) { tap(); agregar(nivel, n); if (nivel === 'cat') setEstilo(n, { icono, color }); onCreada?.(n); }
    setTexto('');
    setAbierto(false);
  };
  if (!abierto) return <Chip label="Nueva" icono="mas" on={false} onPress={() => setAbierto(true)} />;
  return (
    <View style={{ flexBasis: '100%', marginBottom: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 8 }}>
      <TextInput
        autoFocus
        style={{ flex: 1, backgroundColor: c.card, color: c.text, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: c.accent }}
        placeholder="Nombre de la categoría"
        placeholderTextColor={c.muted}
        value={texto}
        onChangeText={setTexto}
        returnKeyType="done"
        onSubmitEditing={confirmar}
      />
      <Pressable onPress={confirmar} accessibilityRole="button" style={{ backgroundColor: c.accent, borderRadius: 12, paddingHorizontal: 14, minHeight: TOQUE, justifyContent: 'center' }}>
        <Text style={{ color: c.sobre, fontWeight: '700' }}>Agregar</Text>
      </Pressable>
    </View>
    {nivel === 'cat' && <SelectorEstilo icono={icono} color={color} onIcono={setIcono} onColor={setColor} />}
    </View>
  );
};

export const MesSelector = () => {
  const mes = useFinanzas((st) => st.mes);
  const setMes = useFinanzas((st) => st.setMes);
  const mover = (d: number) => { tap(); setMes(sumaMes(mes, d)); };
  return (
    // Pastilla compacta "‹ Diciembre 2026 ›" como en el Inicio: ocupa una línea chica y deja lugar al contenido
    <View style={[s.mes, centrado()]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 36, borderRadius: radio.total, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }}>
        <Pressable onPress={() => mover(-1)} hitSlop={8} style={{ width: 40, height: 36, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel="Mes anterior"><Icono nombre="atras" color={c.muted} size={17} /></Pressable>
        <Text style={s.mesTxt}>{etiquetaMes(mes)}</Text>
        <Pressable onPress={() => mover(1)} hitSlop={8} style={{ width: 40, height: 36, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel="Mes siguiente"><Icono nombre="adelante" color={c.muted} size={17} /></Pressable>
      </View>
    </View>
  );
};

// Evita que el teclado tape los campos en móvil (sobre todo los del final del formulario).
export const PantallaTeclado = ({ children }: { children: React.ReactNode }) => (
  <KeyboardAvoidingView
    style={{ flex: 1, backgroundColor: c.bg }}
    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
  >
    {children}
  </KeyboardAvoidingView>
);

const p2 = (n: number) => String(n).padStart(2, '0');
const ymDe = (f: string) => `${f.slice(0, 4)}-${f.slice(5, 7)}`;
const inicioSemana = (ym: string) => new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1).getDay();

type SelectorFechaProps = {
  valor: string;
  onChange: (fecha: string) => void;
  etiqueta?: string;
  onOpen?: () => void;
  enFila?: boolean; // dentro de una tarjeta de formulario: fila "etiqueta … fecha ›" como FormFila
  ultimo?: boolean;
  vacio?: string; // texto cuando la fecha es opcional y no hay ninguna (enFila)
};

// Selector visual de fecha para evitar escribir "AAAA-MM-DD".
export const SelectorFecha = ({ valor, onChange, etiqueta = 'Fecha', onOpen, enFila = false, ultimo = false, vacio }: SelectorFechaProps) => {
  const [abierto, setAbierto] = useState(false);
  const [ym, setYm] = useState(ymDe(valor));
  useEffect(() => setYm(ymDe(valor)), [valor]);
  const dias = diasDelMes(ym);
  const offset = inicioSemana(ym);
  const celdas = [...Array(offset).fill(0), ...Array.from({ length: dias }, (_, i) => i + 1)];
  const elegir = (d: number) => {
    tap();
    onChange(`${ym}-${p2(d)}`);
    setAbierto(false);
  };
  const alternar = () => { tap(); onOpen?.(); setAbierto((x) => !x); };
  return (
    <View style={enFila ? { borderBottomWidth: ultimo ? 0 : 1, borderBottomColor: c.border } : { marginTop: 4, marginBottom: 8 }}>
      {enFila ? (
        <Pressable onPress={alternar} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 16, paddingVertical: 8, gap: 12 }}>
          <Text style={{ color: c.muted, fontSize: 15 }}>{etiqueta}</Text>
          <Text style={{ flex: 1, textAlign: 'right', color: vacio ? c.muted : c.text, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{vacio ?? fechaCorta(valor)}</Text>
          <Icono nombre="calendario" color={c.muted} size={16} />
        </Pressable>
      ) : (
        <>
          <Text style={s.sub}>{etiqueta}</Text>
          <Pressable onPress={alternar} style={{ backgroundColor: c.card2, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: c.border, marginTop: 6 }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{fechaCorta(valor)}</Text>
            <Text style={{ color: c.muted, fontSize: 12 }}>{valor} · tocar para elegir en calendario</Text>
          </Pressable>
        </>
      )}
      {abierto && (
        <View style={{ backgroundColor: c.card, borderRadius: 12, borderWidth: 1, borderColor: c.border, padding: 10, marginTop: enFila ? 0 : 8, marginHorizontal: enFila ? 10 : 0, marginBottom: enFila ? 10 : 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <Pressable onPress={() => { tap(); setYm((m) => sumaMes(m, -1)); }} style={s.flechaBtn}><Text style={s.flecha}>‹</Text></Pressable>
            <Text style={{ color: c.text, fontWeight: '700' }}>{MESES[+ym.slice(5) - 1]} {ym.slice(0, 4)}</Text>
            <Pressable onPress={() => { tap(); setYm((m) => sumaMes(m, 1)); }} style={s.flechaBtn}><Text style={s.flecha}>›</Text></Pressable>
          </View>
          <View style={{ flexDirection: 'row', marginBottom: 4 }}>
            {['D', 'L', 'M', 'M', 'J', 'V', 'S'].map((d, i) => <Text key={`${d}${i}`} style={{ flex: 1, textAlign: 'center', color: c.muted, fontSize: 12 }}>{d}</Text>)}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {celdas.map((d, i) => {
              if (!d) return <View key={`x${i}`} style={{ width: '14.2857%', padding: 2 }} />;
              const f = `${ym}-${p2(d)}`;
              const on = f === valor;
              return (
                <View key={f} style={{ width: '14.2857%', padding: 2 }}>
                  <Pressable onPress={() => elegir(d)} style={{ borderRadius: 8, paddingVertical: 9, alignItems: 'center', backgroundColor: on ? c.accent : c.card2 }}>
                    <Text style={{ color: on ? c.sobre : c.text, fontWeight: on ? '700' : '500' }}>{d}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
};

// Estado de la sincronización con la hoja: script desactualizado, error (con reintento) y cambios en cola.
export const EstadoSync = () => {
  const { url, nubeUid, versionScript, error, pendientes, sincronizando, sincronizar } = useFinanzas();
  if (!url && !nubeUid) return null;
  return (
    <>
      {!nubeUid && versionScript !== null && versionScript < 4 && (
        <View style={[s.tip, { borderColor: c.gasto, backgroundColor: '#ff5d6c1a' }]}>
          <Text style={{ color: c.text, flex: 1, lineHeight: 19 }}>
            Tu hoja usa una versión vieja del Apps Script: <Text style={{ fontWeight: '700' }}>los movimientos en USD/USDT no se guardan bien</Text>. Pegá el Code.gs nuevo y en
            Implementar → Administrar implementaciones → editar elegí "Nueva versión". No uses "Nueva implementación": cambia la URL.
          </Text>
        </View>
      )}
      {!!error && (
        <Pressable onPress={() => { tap(); sincronizar(); }} style={[s.tip, { borderColor: c.gasto, backgroundColor: '#ff5d6c1a' }]}>
          <Text style={{ color: c.text, flex: 1, lineHeight: 19 }}>{error}</Text>
          <Text style={{ color: c.accent, fontWeight: '700', marginLeft: 8 }}>{sincronizando ? '…' : 'Reintentar'}</Text>
        </Pressable>
      )}
      {pendientes.length > 0 && (
        <Text style={{ color: c.aviso, marginBottom: 8 }}>
          {pendientes.length} cambio(s) todavía no llegaron a {nubeUid ? 'la nube' : 'la hoja'}{sincronizando ? ' · subiendo…' : ''}
        </Text>
      )}
    </>
  );
};

const Pendiente = ({ id }: { id: string }) => {
  // Sin hoja conectada todo vive en el teléfono: no hay nada "sin subir"
  const enCola = useFinanzas((st) => (!!st.url || !!st.nubeUid) && st.pendientes.some((p) => p.kind === 'upsert' && p.m.id === id));
  return enCola ? <Text style={{ color: c.aviso, fontSize: 11 }}>sin subir</Text> : null;
};

// "Mercado Pago → Naranja X" para una transferencia; el método para el resto
export const useCuentasDe = (m: Movimiento) => {
  const cuentas = useFinanzas((st) => st.cuentas);
  if (m.tipo !== 'Transferencia') return m.metodo;
  const nombre = (id?: string | null) => cuentas.find((x) => x.id === id)?.nombre ?? '?';
  return `${m.cuentaId ? nombre(m.cuentaId) : m.metodo || '?'} → ${nombre(m.cuentaDestinoId)}`;
};

// Logo con iniciales de la cuenta: solo para bancos y billeteras (en efectivo o sin cuenta no aporta)
export const conLogo = (m: Movimiento) => !!m.metodo.trim() && m.tipo !== 'Transferencia' && !/efectivo/i.test(m.metodo);

// Ingreso o gasto que quedó sin categoría (típico de los que se anotan solos): se marca para revisar.
export const sinCategoria = (m: Movimiento) => (m.tipo === 'Ingreso' || m.tipo === 'Egreso') && !m.categoria.trim();

export const Fila = ({ m, conFecha = true }: { m: Movimiento; conFecha?: boolean }) => {
  const donde = useCuentasDe(m);
  const programado = m.fecha > hoyYmd() && (m.tipo === 'Ingreso' || m.tipo === 'Egreso' || m.tipo === 'Ahorro'); // fecha futura: todavía no ocurrió
  const planificado = useFinanzas((st) => st.planificados.some((p) => p.movimientoId === m.id)); // este movimiento cumplió algo que habías planificado
  return (
  <Link href={{ pathname: '/nuevo', params: { id: m.id, fecha: m.fecha } }} asChild>
    {/* Estilo fijo: con Link asChild los estilos-función se pierden en web */}
    <Pressable style={StyleSheet.flatten([s.fila, sinCategoria(m) && { marginVertical: 3, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: suave(c.aviso, '66'), backgroundColor: suave(c.aviso, '0f') }])} android_ripple={{ color: c.card2 }}>
      <Avatar metodo={m.metodo} tipo={m.tipo} categoria={m.tipo === 'Ahorro' ? 'Ahorro' : m.categoria || (m.tipo === 'Cambio' ? m.tipo : m.tipo === 'Transferencia' ? 'Transferencia' : m.tipo === 'Deuda' || m.tipo === 'Pago deuda' ? 'Deuda' : '')} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={s.titulo} numberOfLines={1}>{m.concepto}{planificado ? ' · planificado' : ''}{programado ? ' · programado' : ''}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
        {conLogo(m) && <LogoApp nombre={m.metodo} size={16} />}
        <Text style={[s.sub, { flex: 1, marginTop: 0 }]} numberOfLines={1}>
          {programado ? `Programado para el ${fechaCorta(m.fecha)} · ` : planificado ? 'Planificado · ' : ''}
          {sinCategoria(m) && <Text style={{ color: c.aviso }}>¿Qué categoría es? · </Text>}
          {[m.tipo === 'Ahorro' ? `${m.valor > 0 ? 'Retiro de ahorro' : 'Ahorro'}${m.categoria && m.categoria !== 'Ahorro' ? ` · ${m.categoria}` : ''}` : sinCategoria(m) ? '' : m.categoria || m.tipo, donde].filter(Boolean).join(' · ')}
          {m.origen === 'notificacion' && <Text style={{ color: c.ia, fontWeight: '600' }}> · ϟ Auto</Text>}
          {conFecha ? ` · ${fechaCorta(m.fecha)}` : ''}
          {m.cuotasTotales ? ` · cuota ${m.cuotasCumplidas ?? 0}/${m.cuotasTotales}` : ''}
        </Text>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {/* Como en las capturas: los gastos en blanco (el rojo queda para alertas); ingresos verdes, ahorro y transferencias con su color */}
        <Cifra texto={((m.tipo === 'Ingreso' || m.tipo === 'Ahorro') && m.valor > 0 ? '+' : '') + money(m.valor, m.moneda)} size={15} peso="700" color={m.tipo === 'Egreso' && m.valor < 0 ? c.text : colorValor(m)} />
        {!!m.hora && <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>{m.hora}</Text>}
        {m.moneda !== 'ARS' && m.valorArs != null && <Text style={{ color: c.muted, fontSize: 11 }}>≈ {money(m.valorArs)}</Text>}
        <Pendiente id={m.id} />
      </View>
    </Pressable>
  </Link>
  );
};

// Selector ARS / USD / USDT tipo "segmented control"
export const SelectorMoneda = ({ valor, onChange, chico = false }: { valor: Moneda; onChange: (m: Moneda) => void; chico?: boolean }) => (
  <View style={{ flexDirection: 'row', backgroundColor: c.card2, borderRadius: 14, padding: 3, gap: 2 }}>
    {MONEDAS.map((m) => (
      <Pressable key={m} onPress={() => { tap(); onChange(m); }} style={{ paddingHorizontal: chico ? 12 : 16, minHeight: chico ? 36 : TOQUE, justifyContent: 'center', borderRadius: 11, backgroundColor: valor === m ? c.accent : 'transparent' }}>
        <Text style={{ color: valor === m ? c.sobre : c.muted, fontWeight: '700', fontSize: chico ? 12 : 14 }}>{m}</Text>
      </Pressable>
    ))}
  </View>
);

// El color va en un View propio: en Android el Link con asChild no siempre pasaba el fondo al botón.
export const Fab = () => {
  const { ancho, escritorio } = useLayout();
  if (!escritorio) return null; // en el celu está el "+" central de la barra de pestañas
  // en compu: el botón queda dentro de la columna de contenido (junto a la barra lateral), no pegado al borde
  const right = escritorio ? Math.max(20, (ancho - 230 - MAX) / 2 + 20) : 20;
  return (
  <View style={[s.fab, { right }]}>
    <Pressable onPress={() => { tap(true); router.push('/nuevo'); }} style={s.fabBtn} android_ripple={{ color: '#ffffff55' }}>
      <Icono nombre="mas" color={c.sobre} size={28} grosor={2.6} />
    </Pressable>
  </View>
  );
};

export const s = StyleSheet.create({
  card: { backgroundColor: c.card, borderRadius: radio.xl, padding: 18, borderWidth: 1, borderColor: c.border, marginBottom: 14 }, // borde sutil; las alertas lo pintan con su color
  cardTitulo: { color: c.text, fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  fila: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14 },
  titulo: { color: c.text, fontSize: 15, fontWeight: '600' },
  sub: { color: c.muted, fontSize: 12, marginTop: 2 },
  fab: { position: 'absolute', right: 20, bottom: 20, width: 60, height: 60, borderRadius: 20, backgroundColor: c.accent, overflow: 'hidden', elevation: 6, shadowColor: c.accent, shadowOpacity: 0.5, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  fabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent },
  h: { color: c.muted, fontSize: 12, marginBottom: 6, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  big: { color: c.text, fontSize: 34, fontWeight: '700', letterSpacing: -0.5 },
  mes: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 2, paddingBottom: 12 },
  mesTxt: { color: c.text, fontSize: 14, fontWeight: '600', minWidth: 110, textAlign: 'center' },
  flechaBtn: { width: 40, height: 40, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' },
  flecha: { color: c.text, fontSize: 26, lineHeight: 28, marginTop: -3 },
  tip: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 12, marginBottom: 14 },
});
