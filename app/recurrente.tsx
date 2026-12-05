import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { avisar, confirmar } from '../src/alerta';
import { type Recurrente, useCategorias, useFinanzas } from '../src/store';
import { METODOS, c, catInfo, radio, suave } from '../src/theme';
import type { Moneda } from '../src/types';
import { DIAS_SEMANA, descripcion, FRECUENCIAS, type Frecuencia, vecesPorMes } from '../src/recurrentes';
import { BarraAccion, Boton, CampoFila, centrado, Chip, FormFila, FormTarjeta, MAX_FORM, MontoGrande, NuevaCategoria, PantallaTeclado, s, SelectorMoneda, tap } from '../src/ui';
import { hoyYmd, mesActual, money, norm, parseMonto } from '../src/util';
import { iconoMetodo } from '../src/iconos';

const TIPOS: { t: Recurrente['tipo']; label: string; color: string }[] = [
  { t: 'Egreso', label: 'Gasto', color: c.gasto },
  { t: 'Ingreso', label: 'Ingreso', color: c.ingreso },
  { t: 'Ahorro', label: 'Ahorro', color: c.ahorro },
];
const Etiqueta = ({ t }: { t: string }) => <Text style={[s.h, { marginTop: 14, marginLeft: 4 }]}>{t}</Text>;
const unir = (base: string[], usados: string[]) => [...new Set([...base, ...usados.filter(Boolean)])];

export default function EditarRecurrente() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { recurrentes, porAnio, guardarRecurrente, borrarRecurrente, generarRecurrentes, eliminar } = useFinanzas();
  const previo = recurrentes.find((r) => r.id === id);
  const todos = useMemo(() => Object.values(porAnio).flat(), [porAnio]);

  const [tipo, setTipo] = useState<Recurrente['tipo']>(previo?.tipo ?? 'Egreso');
  const [monto, setMonto] = useState(previo ? String(Math.abs(previo.valor)).replace('.', ',') : '');
  const [moneda, setMoneda] = useState<Moneda>(previo?.moneda ?? 'ARS');
  const [concepto, setConcepto] = useState(previo?.concepto ?? '');
  const [dia, setDia] = useState(String(previo?.dia ?? +hoyYmd().slice(8)));
  const [metodo, setMetodo] = useState(previo?.metodo ?? 'Mercado pago');
  const [categoria, setCategoria] = useState(previo?.categoria ?? '');
  const [categoria2, setCategoria2] = useState(previo?.categoria2 ?? '');
  const [activo, setActivo] = useState(previo?.activo ?? true);
  const [frecuencia, setFrecuencia] = useState<Frecuencia>(previo?.frecuencia ?? 'mensual');
  const [diaSemana, setDiaSemana] = useState<number>(previo?.diaSemana ?? 1);

  const cuentas = useFinanzas((st) => st.cuentas);
  const metodos = useMemo(() => unir(METODOS, [...cuentas.filter((x) => x.activa).map((x) => x.nombre), ...todos.map((m) => m.metodo)]), [todos, cuentas]);
  const listaCat = useCategorias('cat');
  const listaCat2 = useCategorias('cat2');
  const categorias = useMemo(() => unir(listaCat, [previo?.categoria ?? '']), [listaCat, previo]);
  const categorias2 = useMemo(() => unir(listaCat2, [previo?.categoria2 ?? '']), [listaCat2, previo]);
  const color = TIPOS.find((x) => x.t === tipo)!.color;
  const input = { backgroundColor: c.card, color: c.text, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: c.border } as const;
  const n = parseMonto(monto);
  const d = Math.round(Number(dia));

  const onGuardar = async () => {
    if (!n || n <= 0) return avisar('Ingresá un monto válido');
    if (!concepto.trim()) return avisar('Ingresá un concepto');
    if (frecuencia !== 'semanal' && !(d >= 1 && d <= 31)) return avisar('El día tiene que ser entre 1 y 31');
    tap(true);
    guardarRecurrente({
      id: previo?.id, concepto: concepto.trim(), valor: (tipo === 'Ingreso' ? 1 : -1) * n, moneda, tipo, metodo, categoria, categoria2, dia: d >= 1 && d <= 31 ? d : 1, activo,
      // Uno mensual arranca este mes: si su día ya pasó se carga ahora (salvo que ya lo hayas cargado a mano)
      desde: previo?.desde ?? mesActual(),
      ultimoYm: previo?.ultimoYm ?? null,
      // Quincenal / semanal arrancan hoy (no se cargan fechas anteriores); si cambia la frecuencia, se vuelve a contar desde hoy
      frecuencia,
      diaSemana: frecuencia === 'semanal' ? diaSemana : null,
      inicio: frecuencia === 'mensual' ? null : previo?.frecuencia === frecuencia ? previo.inicio ?? hoyYmd() : hoyYmd(),
      ultimaFecha: frecuencia === 'mensual' || previo?.frecuencia !== frecuencia ? null : previo.ultimaFecha ?? null,
    });
    router.back();
    if (activo) await generarRecurrentes();
  };

  const onBorrar = async () => {
    if (!previo) return;
    if (!(await confirmar('¿Borrar recurrente?', `"${previo.concepto}" deja de cargarse solo. Lo que ya se cargó queda.`, 'Borrar'))) return;
    tap(true);
    borrarRecurrente(previo.id);
    // Lo que se cargó con fecha de meses siguientes (de la hoja o de antes) seguiría contando en las estimaciones: se ofrece borrarlo
    const futuros = todos.filter((m) => m.fecha > hoyYmd() && m.tipo === previo.tipo && norm(m.concepto) === norm(previo.concepto));
    if (futuros.length && (await confirmar(`¿Borrar también los ${futuros.length} programados de "${previo.concepto}"?`, 'Tienen fecha de meses siguientes y seguirían apareciendo en lo que falta pagar o cobrar.', 'Borrar'))) {
      for (const m of futuros) await eliminar(m);
    }
    router.back();
  };

  return (
    <PantallaTeclado>
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 40, ...centrado(MAX_FORM) }} keyboardShouldPersistTaps="handled">
      {/* Monto grande arriba, el tipo como pastillas y los datos básicos en una tarjeta */}
      <MontoGrande valor={monto} onChange={setMonto} moneda={moneda} color={color} etiqueta={frecuencia === 'mensual' ? 'Monto por mes' : frecuencia === 'quincenal' ? 'Monto por quincena' : 'Monto por semana'} autoFocus={!previo}>
        {!!n && <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>Por mes: {money(n * vecesPorMes({ frecuencia, dia: d }), moneda)} · Al año: {money(n * vecesPorMes({ frecuencia, dia: d }) * 12, moneda)}</Text>}
      </MontoGrande>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
        {TIPOS.map((x) => (
          <Pressable key={x.t} onPress={() => { tap(); setTipo(x.t); }} accessibilityRole="button" accessibilityState={{ selected: tipo === x.t }}
            style={{ flex: 1, minHeight: 44, borderRadius: radio.total, alignItems: 'center', justifyContent: 'center', backgroundColor: tipo === x.t ? suave(x.color, '33') : c.card, borderWidth: 1.5, borderColor: tipo === x.t ? x.color : c.border }}>
            <Text style={{ color: tipo === x.t ? x.color : c.muted, fontWeight: '700' }}>{x.label}</Text>
          </Pressable>
        ))}
      </View>
      <FormTarjeta>
        <FormFila etiqueta="Concepto">
          <CampoFila placeholder="Netflix, Sueldo…" value={concepto} onChangeText={setConcepto} />
        </FormFila>
        <FormFila etiqueta="Moneda" ultimo>
          <SelectorMoneda valor={moneda} onChange={setMoneda} chico />
        </FormFila>
      </FormTarjeta>

      <Etiqueta t="¿Cada cuánto se repite?" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {FRECUENCIAS.map((x) => <Chip key={x.f} label={x.label} on={frecuencia === x.f} onPress={() => setFrecuencia(x.f)} />)}
      </View>

      {frecuencia === 'semanal' ? (
        <>
          <Etiqueta t="¿Qué día de la semana?" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {DIAS_SEMANA.map((nombre, i) => <Chip key={nombre} label={nombre} on={diaSemana === i} onPress={() => setDiaSemana(i)} />)}
          </View>
          <Text style={{ color: c.muted, fontSize: 12 }}>Se carga solo ese día, todas las semanas, desde hoy.</Text>
        </>
      ) : (
        <>
          <Etiqueta t={frecuencia === 'quincenal' ? '¿Qué día arranca la quincena?' : '¿Qué día del mes?'} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <TextInput style={[input, { width: 80, textAlign: 'center', fontSize: 18 }]} keyboardType="number-pad" value={dia} onChangeText={setDia} maxLength={2} />
            <Text style={{ color: c.muted, flex: 1, fontSize: 12 }}>
              {frecuencia === 'quincenal'
                ? `${d >= 1 && d <= 31 ? descripcion({ frecuencia, dia: d }) : 'Se carga dos veces por mes: el día que elijas y 15 días después'}. Si el mes tiene menos días, el último. Arranca hoy.`
                : 'Se carga solo ese día de cada mes. Si el mes tiene menos días, el último.'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
            {[1, 5, 10, 15, 28].map((x) => <Chip key={x} label={`Día ${x}`} on={d === x} onPress={() => setDia(String(x))} />)}
          </View>
        </>
      )}

      <Etiqueta t="Categoría" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {categorias.map((x) => <Chip key={x} label={x} icono={catInfo(x).icono} on={categoria === x} color={catInfo(x).color} onPress={() => setCategoria(categoria === x ? '' : x)} />)}
        <NuevaCategoria nivel="cat" onCreada={setCategoria} />
      </View>
      <Etiqueta t="Método" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {metodos.map((x) => <Chip key={x} label={x} icono={iconoMetodo(x)} on={metodo === x} onPress={() => setMetodo(x)} />)}
      </View>
      <Etiqueta t="Categoría 2" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {categorias2.map((x) => <Chip key={x} label={x} on={categoria2 === x} onPress={() => setCategoria2(categoria2 === x ? '' : x)} />)}
        <NuevaCategoria nivel="cat2" onCreada={setCategoria2} />
      </View>

      {previo && (
        <>
          <Etiqueta t="Estado" />
          <View style={{ flexDirection: 'row' }}>
            <Chip label="▶️ Activo" on={activo} color={c.ingreso} onPress={() => setActivo(true)} />
            <Chip label="Pausado" on={!activo} color={c.muted} onPress={() => setActivo(false)} />
          </View>
        </>
      )}

      {previo && (
        <Pressable onPress={onBorrar} style={{ padding: 16, marginTop: 10, alignItems: 'center' }}>
          <Text style={{ color: c.gasto, fontWeight: '600' }}>Borrar recurrente</Text>
        </Pressable>
      )}
    </ScrollView>
    <BarraAccion>
      <Boton titulo={previo ? 'Guardar cambios' : 'Crear recurrente'} icono="check" color={color} onPress={onGuardar} />
    </BarraAccion>
    </PantallaTeclado>
  );
}
