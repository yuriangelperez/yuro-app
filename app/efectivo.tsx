import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { avisar } from '../src/alerta';
import { proyectar } from '../src/proyeccion';
import { type Cuenta, TIPOS_CUENTA } from '../src/proveedores';
import { saldosAl, saldosPorCuenta, useAgenda, useConversor, useFinanzas } from '../src/store';
import { c, suave } from '../src/theme';
import { BarraAccion, Boton, centrado, ChipAccion, DatoHero, Encabezado, GrupoLista, Hero, LogoApp, MAX_FORM, PantallaTeclado, Pastilla, s, tap, Tip } from '../src/ui';
import { MONEDAS, type Moneda } from '../src/types';
import { hoyYmd, mesActual, money, parseMonto } from '../src/util';
import { Icono, iconoCuenta } from '../src/iconos';

const FilaCuenta = ({ x, actual, real, onChange, ultimo }: { x: Cuenta; actual: number; real: string; onChange: (t: string) => void; ultimo: boolean }) => {
  const n = parseMonto(real);
  const dif = n !== null && real.trim() ? n - actual : null;
  return (
    <View style={{ paddingVertical: 14, paddingHorizontal: 14, borderBottomWidth: ultimo ? 0 : 1, borderBottomColor: c.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ marginRight: 12 }}>
          {x.tipo === 'cash' ? (
            <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: suave(c.ingreso, '26'), alignItems: 'center', justifyContent: 'center' }}><Icono nombre={iconoCuenta(x)} color={c.ingreso} size={21} /></View>
          ) : <LogoApp nombre={x.nombre} size={42} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.titulo} numberOfLines={1}>{x.nombre}</Text>
          <Text style={s.sub} numberOfLines={1}>{TIPOS_CUENTA.find((t) => t.t === x.tipo)?.label.replace(/^\S+\s/, '')}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: actual < 0 ? c.gasto : c.text, fontWeight: '700', fontSize: 15 }}>{money(actual, x.moneda)}</Text>
          <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>según Yuro</Text>
        </View>
      </View>
      <TextInput
        style={{ backgroundColor: c.card2, color: c.text, borderRadius: 14, padding: 12, fontSize: 16, marginTop: 12 }}
        placeholder={`¿Cuánto tenés de verdad? (${x.moneda})`}
        placeholderTextColor={c.muted}
        keyboardType="decimal-pad"
        value={real}
        onChangeText={onChange}
      />
      {dif !== null && Math.abs(dif) >= 0.01 && (
        <View style={{ marginTop: 8 }}>
          <Pastilla texto={`${dif > 0 ? 'Te sobran' : 'Te faltan'} ${money(Math.abs(dif), x.moneda)}`} positivo={dif > 0} />
        </View>
      )}
    </View>
  );
};

type DatosBloque = { titulo: string; lista: Cuenta[]; total: string; vacio: React.ReactNode; actual: (x: Cuenta) => number; reales: Record<string, string>; onChange: (id: string, t: string) => void };
const Bloque = ({ titulo, lista, total, vacio, actual, reales, onChange }: DatosBloque) => (
  <GrupoLista titulo={titulo} total={lista.length ? total : undefined}>
    {lista.length === 0 ? vacio : lista.map((x, i) => <FilaCuenta key={x.id} x={x} actual={actual(x)} real={reales[x.id] ?? ''} onChange={(t) => onChange(x.id, t)} ultimo={i === lista.length - 1} />)}
  </GrupoLista>
);

// "Cuánto tengo": efectivo por un lado, cuentas digitales por el otro. Escribís lo que realmente tenés y Yuro ajusta el saldo
// inicial de esa cuenta para que coincida (los movimientos no se tocan).
export default function EfectivoDigital() {
  const cuentas = useFinanzas((st) => st.cuentas);
  const porAnio = useFinanzas((st) => st.porAnio);
  const guardarCuenta = useFinanzas((st) => st.guardarCuenta);
  const setSaldoInicial = useFinanzas((st) => st.setSaldoInicial);
  const { vista, conv, puede } = useConversor();
  const [reales, setReales] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);

  const saldos = useMemo(() => saldosPorCuenta(porAnio, cuentas), [porAnio, cuentas]);
  const agenda = useAgenda();
  const pendientes = agenda.filter((i) => i.estado === 'pendiente');
  const recurrentes = useFinanzas((st) => st.recurrentes);
  const saldosIniciales = useFinanzas((st) => st.saldosIniciales);
  const ahorrosIniciales = useFinanzas((st) => st.ahorrosIniciales);
  const activas = cuentas.filter((x) => x.activa);

  // "Mis monedas" (inicio) vs. la suma de tus cuentas. Lo ahorrado sigue estando en alguna cuenta (lo que escribís ya lo incluye): se compara con el total.
  const desfases = useMemo(() => {
    const totales = saldosAl(porAnio, saldosIniciales, ahorrosIniciales, mesActual());
    return MONEDAS.filter((mon) => cuentas.some((x) => x.moneda === mon)).map((mon) => {
      // Solo lo que cada cuenta tiene en su moneda habitual (lo que vos cargás acá); restos en otra moneda no cuentan
      const enCuentas = Math.round(cuentas.filter((x) => x.moneda === mon).reduce((a, x) => a + (saldos.get(x.id)?.[mon] ?? 0), 0) * 100) / 100;
      const inicio = totales.find((d) => d.moneda === mon)?.total ?? 0;
      return { mon, enCuentas, inicio, dif: Math.round((enCuentas - inicio) * 100) / 100 };
    }).filter((d) => Math.abs(d.dif) >= 0.01);
  }, [porAnio, saldosIniciales, ahorrosIniciales, cuentas, saldos]);

  const alinear = () => {
    tap(true);
    const anio = hoyYmd().slice(0, 4);
    for (const d of desfases) {
      const previo = useFinanzas.getState().saldosIniciales[anio]?.[d.mon] ?? 0;
      setSaldoInicial(anio, d.mon, Math.round((previo + d.dif) * 100) / 100);
    }
    avisar('Listo: "Mis monedas" ahora coincide con tus cuentas.');
  };
  const efectivo = activas.filter((x) => x.tipo === 'cash');
  const digital = activas.filter((x) => x.tipo !== 'cash');
  const actual = (x: Cuenta) => saldos.get(x.id)?.[x.moneda] ?? 0;
  const proy = useMemo(() => proyectar(pendientes, cuentas, recurrentes), [pendientes, cuentas, recurrentes]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = (lista: Cuenta[]) => lista.reduce((a, x) => a + (puede(x.moneda) ? conv(actual(x), x.moneda) : 0), 0);
  const cambios = activas.filter((x) => reales[x.id]?.trim() && parseMonto(reales[x.id]) !== null && Math.abs((parseMonto(reales[x.id]) ?? 0) - actual(x)) >= 0.01);

  const cambiar = (id: string, t: string) => setReales((r) => ({ ...r, [id]: t }));

  const guardar = async () => {
    if (!cambios.length || guardando) return;
    tap(true);
    setGuardando(true);
    // La diferencia entre lo real y lo calculado se absorbe en el saldo inicial de cada cuenta y, por la misma cantidad,
    // en el saldo inicial de esa moneda del año: así también se ajustan "Dinero total" y "Mis monedas" del inicio.
    const anio = hoyYmd().slice(0, 4);
    for (const x of cambios) {
      const dif = (parseMonto(reales[x.id]) ?? 0) - actual(x);
      await guardarCuenta({ ...x, saldoInicial: Math.round((x.saldoInicial + dif) * 100) / 100 });
      const previo = useFinanzas.getState().saldosIniciales[anio]?.[x.moneda] ?? 0;
      setSaldoInicial(anio, x.moneda, Math.round((previo + dif) * 100) / 100);
    }
    setReales({});
    setGuardando(false);
    avisar(`Listo: se actualizaron ${cambios.length} ${cambios.length === 1 ? 'cuenta' : 'cuentas'}.`);
  };

  const crearEfectivo = async () => { tap(true); await guardarCuenta({ nombre: 'Efectivo', proveedorId: 'efectivo', tipo: 'cash', moneda: 'ARS', saldoInicial: 0 }); };

  return (
    <PantallaTeclado>
    <Encabezado titulo="Efectivo y digital" sub="Cuánto tenés de verdad en cada lugar" atras ancho={MAX_FORM} />
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40, ...centrado(MAX_FORM) }} keyboardShouldPersistTaps="handled">
      <Hero etiqueta="Tenés en total" valor={money(total(efectivo) + total(digital), vista)}>
        <View style={{ flexDirection: 'row' }}>
          <DatoHero etiqueta="Efectivo" valor={money(total(efectivo), vista)} color={c.ingreso} />
          <DatoHero etiqueta="Digital" valor={money(total(digital), vista)} color={c.transferencia} derecha />
        </View>
      </Hero>
      <Tip id="efectivo-digital" emoji="💵">Escribí lo que dice tu billetera o cada app. Yuro ajusta la diferencia sin tocar tus movimientos.</Tip>

      {desfases.length > 0 && (
        <View style={{ backgroundColor: suave(c.aviso, '1a'), borderColor: suave(c.aviso, '66'), borderWidth: 1, borderRadius: 20, padding: 16, marginBottom: 16 }}>
          <Text style={{ color: c.text, fontWeight: '700' }}>“Mis monedas” no coincide con tus cuentas</Text>
          {desfases.map((d) => (
            <Text key={d.mon} style={[s.sub, { marginTop: 4 }]}>{d.mon}: tus cuentas suman {money(d.enCuentas, d.mon as Moneda)} y el inicio dice {money(d.inicio, d.mon as Moneda)}.</Text>
          ))}
          <View style={{ flexDirection: 'row', marginTop: 12 }}>
            <ChipAccion t="Alinear con mis cuentas" color={c.aviso} fuerte onPress={alinear} />
          </View>
          <Text style={[s.sub, { marginTop: 8 }]}>Ajusta el saldo inicial de cada moneda. Los movimientos no se tocan.</Text>
        </View>
      )}

      <Bloque
        titulo="Efectivo" lista={efectivo} total={money(total(efectivo), vista)} actual={actual} reales={reales} onChange={cambiar}
        vacio={
          <Pressable onPress={crearEfectivo} style={{ padding: 16 }}>
            <Text style={s.sub}>Todavía no tenés una cuenta de efectivo.</Text>
            <Text style={{ color: c.accent, fontWeight: '700', marginTop: 6 }}>＋ Crear cuenta “Efectivo”</Text>
          </Pressable>
        }
      />
      <Bloque
        titulo="Digital" lista={digital} total={money(total(digital), vista)} actual={actual} reales={reales} onChange={cambiar}
        vacio={<Text style={[s.sub, { padding: 16 }]}>Todavía no tenés cuentas digitales. Creá una desde “Mis cuentas”.</Text>}
      />

      {pendientes.length > 0 && (
        <View style={{ marginBottom: 16 }}>
          <Text style={[s.h, { marginLeft: 4, marginBottom: 8 }]}>Después de lo pendiente ({pendientes.length})</Text>
          <View style={{ backgroundColor: c.card, borderRadius: 20, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>
            {activas.filter((x) => proy.porCuenta.has(x.id)).map((x) => {
              const delta = proy.porCuenta.get(x.id)?.[x.moneda] ?? 0;
              const queda = actual(x) + delta;
              return (
                <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: c.border }}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.titulo}>{x.nombre}</Text>
                    <Text style={s.sub}>{money(actual(x), x.moneda)} hoy · {delta >= 0 ? '+' : ''}{money(delta, x.moneda)} pendiente</Text>
                  </View>
                  <Text style={{ color: queda < 0 ? c.gasto : c.text, fontWeight: '700' }}>{money(queda, x.moneda)}</Text>
                </View>
              );
            })}
            {(Object.entries(proy.sinCuenta) as [Moneda, number][]).filter(([, v]) => v !== 0).map(([mon, v]) => (
              <View key={mon} style={{ paddingVertical: 10, paddingHorizontal: 14 }}>
                <Text style={s.titulo}>Sin cuenta asignada</Text>
                <Text style={s.sub}>{v >= 0 ? '+' : ''}{money(v, mon)} pendiente: no se sabe de qué cuenta sale.</Text>
                <Pressable onPress={() => { tap(); router.push('/revisar'); }}><Text style={{ color: c.accent, fontWeight: '600', fontSize: 12, marginTop: 4 }}>Asignarle una cuenta ›</Text></Pressable>
              </View>
            ))}
          </View>
        </View>
      )}

      <Text style={[s.sub, { marginTop: 4, paddingHorizontal: 4 }]}>Los movimientos sin cuenta asignada no entran acá. Una cuenta en dólares se muestra en su moneda.</Text>
    </ScrollView>
    <BarraAccion>
      <Boton titulo={guardando ? 'Guardando…' : cambios.length ? `Guardar ${cambios.length} ${cambios.length === 1 ? 'cambio' : 'cambios'}` : 'Escribí un monto para ajustar'} icono={cambios.length ? 'check' : undefined} onPress={guardar} deshabilitado={!cambios.length || guardando} />
    </BarraAccion>
    </PantallaTeclado>
  );
}
