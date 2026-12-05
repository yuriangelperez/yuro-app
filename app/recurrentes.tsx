import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { avisar } from '../src/alerta';
import { type Recurrente, useConversor, useFinanzas } from '../src/store';
import { c } from '../src/theme';
import { descripcion, faltaCargar, proxima, tieneMovimiento, vecesPorMes } from '../src/recurrentes';
import { Avatar, BarraAccion, Boton, centrado, ChipAccion, DatoHero, Encabezado, GrupoLista, Hero, MAX_FORM, s, tap, Tip, Vacio } from '../src/ui';
import { diasDelMes, fechaCorta, hoyYmd, mesActual, money } from '../src/util';

// Estado de este mes: ya cargado, o en qué día se carga
const estado = (r: Recurrente, movsMes: { tipo: string; concepto: string }[]) => {
  if (!r.activo) return { t: 'Pausado', col: c.muted };
  if ((r.frecuencia ?? 'mensual') !== 'mensual') {
    const prox = proxima(r, hoyYmd(), r.ultimaFecha);
    return { t: prox ? `Próxima: ${fechaCorta(prox)}` : 'Al día', col: c.aviso };
  }
  const ym = mesActual();
  if (tieneMovimiento(r, movsMes)) return { t: 'Cargado este mes', col: c.ingreso };
  const dia = Math.min(r.dia, diasDelMes(ym));
  if (faltaCargar(r, movsMes, hoyYmd())) return { t: 'Falta cargar este mes', col: c.gasto };
  const faltan = dia - +hoyYmd().slice(8);
  return { t: faltan <= 0 ? 'Se carga al abrir la app' : faltan === 1 ? 'Se carga mañana' : `Se carga el día ${dia} (en ${faltan} días)`, col: c.aviso };
};

const Fila = ({ r, movsMes, primero }: { r: Recurrente; movsMes: { tipo: string; concepto: string }[]; primero: boolean }) => {
  const e = estado(r, movsMes);
  const cargarAhora = useFinanzas((st) => st.cargarRecurrenteAhora);
  const sinCargar = r.activo && !tieneMovimiento(r, movsMes);
  return (
    <Pressable
      onPress={() => { tap(); router.push({ pathname: '/recurrente', params: { id: r.id } }); }}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: primero ? 0 : 1, borderTopColor: c.border, opacity: r.activo ? 1 : 0.5 }}
    >
      <Avatar categoria={r.categoria || (r.tipo === 'Ahorro' ? 'Ahorro' : '')} metodo={r.metodo} tipo={r.tipo} size={42} />
      <View style={{ flex: 1, marginLeft: 12, minWidth: 0 }}>
        <Text style={s.titulo} numberOfLines={1}>{r.concepto}</Text>
        <Text style={s.sub} numberOfLines={1}>{descripcion(r)} · {r.metodo}</Text>
        <Text style={{ color: e.col, fontSize: 12, marginTop: 2, fontWeight: '600' }}>{e.t}</Text>
        {sinCargar && (
          <View style={{ flexDirection: 'row', marginTop: 8 }}>
            <ChipAccion t="Cargar ahora" icono="mas" color={c.accent} fuerte onPress={async () => { tap(true); if (await cargarAhora(r.id)) avisar(`Cargado: ${r.concepto}.`); }} />
          </View>
        )}
      </View>
      <Text style={{ color: r.tipo === 'Ingreso' ? c.ingreso : r.tipo === 'Ahorro' ? c.ahorro : c.gasto, fontWeight: '700', marginLeft: 8 }}>{money(r.valor, r.moneda)}</Text>
    </Pressable>
  );
};

export default function Recurrentes() {
  const recurrentes = useFinanzas((st) => st.recurrentes);
  const porAnio = useFinanzas((st) => st.porAnio);
  const recargarRecurrentes = useFinanzas((st) => st.recargarRecurrentes);
  const { vista, conv } = useConversor();
  const movsMes = useMemo(() => (porAnio[mesActual().slice(0, 4)] ?? []).filter((m) => m.fecha.startsWith(mesActual())), [porAnio]);
  const faltan = recurrentes.filter((r) => faltaCargar(r, movsMes, hoyYmd()));
  const activos = recurrentes.filter((r) => r.activo);
  const total = (t: Recurrente['tipo']) => activos.filter((r) => r.tipo === t).reduce((a, r) => a + Math.abs(conv(r.valor, r.moneda)) * vecesPorMes(r), 0);
  const ingresos = total('Ingreso');
  const gastos = total('Egreso');
  const ahorro = total('Ahorro');
  const grupos: { t: Recurrente['tipo']; titulo: string }[] = [
    { t: 'Ingreso', titulo: 'Ingresos fijos' },
    { t: 'Egreso', titulo: 'Gastos fijos' },
    { t: 'Ahorro', titulo: 'Ahorro automático' },
  ];
  const ordenar = (a: Recurrente, b: Recurrente) => a.dia - b.dia;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <Encabezado titulo="Recurrentes" sub="Lo que se carga solo cada mes" atras ancho={MAX_FORM} />
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40, ...centrado(MAX_FORM) }}>
      {activos.length > 0 && (
        <Hero etiqueta="Te queda por mes, fijo" valor={money(ingresos - gastos - ahorro, vista)} color={ingresos - gastos - ahorro < 0 ? c.gasto : c.text}
          nota={ingresos > 0 && gastos > 0 ? `Tus gastos fijos se llevan el ${Math.round((gastos / ingresos) * 100)}% de tus ingresos fijos` : undefined}>
          <View style={{ flexDirection: 'row' }}>
            <DatoHero etiqueta="Entra" valor={money(ingresos, vista)} color={c.ingreso} />
            <DatoHero etiqueta="Sale" valor={money(gastos + ahorro, vista)} color={c.gasto} derecha />
          </View>
        </Hero>
      )}

      {faltan.length > 0 && (
        <View style={{ flexDirection: 'row', marginBottom: 14 }}>
          <ChipAccion t={`Cargar los ${faltan.length} que faltan este mes`} icono="repetir" color={c.accent} fuerte onPress={async () => { tap(true); const n = await recargarRecurrentes(); avisar(n ? `Listo: se cargaron ${n} recurrentes de este mes.` : 'No había nada para cargar.'); }} />
        </View>
      )}

      <Tip id="recurrentes" emoji="🔁">Se cargan solos el día que toca. Si un mes cambia el monto, editá ese movimiento.</Tip>

      {grupos.map(({ t, titulo }) => {
        const lista = recurrentes.filter((r) => r.tipo === t).sort(ordenar);
        if (!lista.length) return null;
        const suma = lista.filter((r) => r.activo).reduce((a, r) => a + Math.abs(conv(r.valor, r.moneda)) * vecesPorMes(r), 0);
        return (
          <GrupoLista key={t} titulo={titulo} total={`${money(suma, vista)}/mes`}>
            {lista.map((r, i) => <Fila key={r.id} r={r} movsMes={movsMes} primero={!i} />)}
          </GrupoLista>
        );
      })}

      {recurrentes.length === 0 && (
        <Vacio icono="repetir" color={c.aviso} titulo="Todavía no tenés recurrentes" texto="Creá uno o, al cargar un movimiento, activá “Repetir todos los meses”." />
      )}
    </ScrollView>
    <BarraAccion>
      <Boton titulo="Nuevo recurrente" icono="mas" onPress={() => { tap(); router.push('/recurrente'); }} />
    </BarraAccion>
    </View>
  );
}
