import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { avisar } from '../src/alerta';
import { type Cuenta, esCuentaReserva, PROVEEDORES, proveedorDe, TIPOS_CUENTA, type TipoCuenta, tipoSugerido } from '../src/proveedores';
import { saldosAl, saldosPorCuenta, useAgenda, useConversor, useDepositosReserva, useFinanzas, useTransferenciasSugeridas } from '../src/store';
import { c, suave } from '../src/theme';
import { MONEDAS, type Moneda } from '../src/types';
import { BarraAccion, Boton, CampoFila, Card, centrado, Chip, ChipAccion, DatoHero, Encabezado, FormFila, FormTarjeta, GrupoLista, Hero, LogoApp, MAX_FORM, PantallaTeclado, s, SelectorMoneda, tap, Tip, Titulo, Vacio } from '../src/ui';
import { fechaCorta, hoyYmd, mesActual, money, parseMonto } from '../src/util';
import { Icono, iconoCuenta } from '../src/iconos';
import { paraGastar, proyectar } from '../src/proyeccion';
import { Bloque, FilaMoneda } from '../src/CuentasAjustes';
import HojaProveedorPropio from '../src/HojaProveedorPropio';
import type { ProveedorPropio } from '../src/proveedores';

const input = { backgroundColor: c.card2, color: c.text, borderRadius: 12, padding: 10, fontSize: 16, marginBottom: 8 } as const;

// Alta / edición de una cuenta. Al escribir el nombre se sugiere proveedor y tipo (ej. "Naranja X" → billetera).
const Formulario = ({ previa, saldoActual, onListo }: { previa?: Cuenta; saldoActual?: number; onListo: () => void }) => {
  const guardarCuenta = useFinanzas((st) => st.guardarCuenta);
  const setSaldoInicial = useFinanzas((st) => st.setSaldoInicial);
  const [nombre, setNombre] = useState(previa?.nombre ?? '');
  const [proveedorId, setProveedorId] = useState<string | null>(previa?.proveedorId ?? null);
  const [tipo, setTipo] = useState<TipoCuenta>(previa?.tipo ?? 'wallet');
  const [moneda, setMoneda] = useState<Moneda>(previa?.moneda ?? 'ARS');
  const [saldo, setSaldo] = useState(previa?.saldoInicial ? String(previa.saldoInicial).replace('.', ',') : '');
  const [enviando, setEnviando] = useState(false);
  const [reserva, setReserva] = useState<boolean | null>(previa?.esReserva ?? null); // null: se decide por el nombre
  const esRes = esCuentaReserva({ nombre, esReserva: reserva ?? undefined });
  const [real, setReal] = useState(''); // conciliar: lo que dice tu banco/billetera hoy
  const propios = useFinanzas((st) => st.proveedoresPropios);
  // "Otro": hoja para agregar un banco o billetera que no está en la lista (o editar uno tuyo)
  const [hojaOtro, setHojaOtro] = useState<{ previo?: ProveedorPropio } | null>(null);
  const propioElegido = !proveedorId ? propios.find((p) => p.nombre.toLowerCase() === nombre.trim().toLowerCase()) : undefined;
  const elegirPropio = (p: ProveedorPropio) => {
    tap();
    if (propioElegido?.id === p.id) return setNombre('');
    setProveedorId(null);
    setNombre(p.nombre);
    setTipo(p.tipo);
  };

  const elegirProveedor = (id: string) => {
    tap();
    const p = PROVEEDORES.find((x) => x.id === id);
    if (!p) return;
    const quita = proveedorId === id;
    setProveedorId(quita ? null : id);
    if (!quita) {
      setTipo(p.tipo);
      if (!nombre.trim()) setNombre(p.nombre);
    }
  };

  const guardar = async () => {
    const n = nombre.trim();
    if (!n || enviando) return;
    let inicial = saldo.trim() ? parseMonto(saldo) : 0;
    let difReal = 0;
    if (inicial === null) return avisar('El saldo inicial tiene que ser un número');
    // Conciliar: la diferencia entre lo real y lo calculado se absorbe en el saldo inicial (los movimientos no se tocan)
    if (real.trim()) {
      const r = parseMonto(real);
      if (r === null) return avisar('El saldo real tiene que ser un número');
      difReal = Math.round((r - (saldoActual ?? 0)) * 100) / 100;
      inicial = Math.round((inicial + difReal) * 100) / 100;
    }
    const otra = useFinanzas.getState().cuentas.find((x) => x.id !== previa?.id && x.nombre.toLowerCase() === n.toLowerCase());
    if (otra) return avisar(`Ya tenés una cuenta llamada "${otra.nombre}"`);
    tap(true);
    setEnviando(true);
    await guardarCuenta({ id: previa?.id, nombre: n, proveedorId: proveedorId ?? proveedorDe(n)?.id ?? null, tipo, moneda, saldoInicial: inicial, ...(reserva === null ? {} : { esReserva: reserva }) });
    // Igual que "Ajustar saldos": la misma diferencia va al saldo inicial del año de esa moneda, para que "Mis monedas" y el total del inicio coincidan
    if (Math.abs(difReal) >= 0.01) {
      const anio = hoyYmd().slice(0, 4);
      const previo = useFinanzas.getState().saldosIniciales[anio]?.[moneda] ?? 0;
      setSaldoInicial(anio, moneda, Math.round((previo + difReal) * 100) / 100);
    }
    onListo();
  };

  return (
    <View>
      {/* Logo y nombre grandes arriba, como el monto en los demás formularios */}
      <View style={{ alignItems: 'center', paddingVertical: 10 }}>
        <LogoApp nombre={nombre.trim() || '?'} size={64} />
        <Text style={[s.h, { marginTop: 10, marginBottom: 0 }]}>{previa ? 'Editar cuenta' : 'Nueva cuenta'}</Text>
      </View>
      <FormTarjeta>
        <FormFila etiqueta="Nombre">
          <CampoFila placeholder="Ej. Santander" value={nombre} onChangeText={(t) => { setNombre(t); if (!previa && !proveedorId) setTipo(tipoSugerido(t)); }} />
        </FormFila>
        <FormFila etiqueta="Moneda">
          <SelectorMoneda valor={moneda} onChange={setMoneda} chico />
        </FormFila>
        <FormFila etiqueta="Saldo inicial">
          <CampoFila placeholder={`0 ${moneda}`} keyboardType="decimal-pad" inputMode="decimal" value={saldo} onChangeText={setSaldo} />
        </FormFila>
        {/* Reserva: plata apartada (ej. una reserva de Mercado Pago). No cuenta para gastar y la IA la reconoce como destino de transferencias */}
        <Pressable onPress={() => { tap(); setReserva(!esRes); }} accessibilityRole="switch" accessibilityState={{ checked: esRes }} style={{ flexDirection: 'row', alignItems: 'center', padding: 16 }}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={{ color: c.text, fontSize: 15 }}>Es una reserva</Text>
            <Text style={[s.sub, { marginTop: 2 }]}>Plata apartada: no cuenta para gastar</Text>
          </View>
          <Chip label={esRes ? 'Sí' : 'No'} on={esRes} onPress={() => { tap(); setReserva(!esRes); }} />
        </Pressable>
      </FormTarjeta>
      <Text style={[s.h, { marginLeft: 4 }]}>Banco o billetera</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
        {PROVEEDORES.map((p) => <Chip key={p.id} label={p.nombre} icono={iconoCuenta(p)} on={proveedorId === p.id} onPress={() => elegirProveedor(p.id)} />)}
        {/* Los que agregaste vos con "Otro" (mantené apretado para editarlos) */}
        {propios.map((p) => <Chip key={p.id} label={p.nombre} icono="billetera" on={propioElegido?.id === p.id} onPress={() => elegirPropio(p)} onLongPress={() => { tap(); setHojaOtro({ previo: p }); }} />)}
        <Pressable onPress={() => { tap(); setHojaOtro({}); }} accessibilityRole="button" accessibilityLabel="Agregar otro banco o billetera"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: c.accent, marginRight: 8, marginBottom: 8 }}>
          <Icono nombre="mas" color={c.accent} size={16} />
          <Text style={{ color: c.accent, fontWeight: '600' }}>Otro</Text>
        </Pressable>
      </View>
      {propioElegido && (
        <Pressable onPress={() => { tap(); setHojaOtro({ previo: propioElegido }); }} hitSlop={8} accessibilityRole="button" style={{ marginLeft: 4, marginTop: -4, marginBottom: 12 }}>
          <Text style={{ color: c.accent, fontWeight: '600' }}>Editar {propioElegido.nombre} (color, tipo, avisos) ›</Text>
        </Pressable>
      )}
      <HojaProveedorPropio visible={!!hojaOtro} previo={hojaOtro?.previo} nombreInicial={!proveedorId && !propioElegido ? nombre.trim() : ''} onCerrar={() => setHojaOtro(null)}
        onListo={(p) => { setProveedorId(null); setNombre(p.nombre); setTipo(p.tipo); }} />
      <Text style={[s.h, { marginLeft: 4 }]}>Tipo</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
        {TIPOS_CUENTA.map((t) => <Chip key={t.t} label={t.label} on={tipo === t.t} onPress={() => setTipo(t.t)} />)}
      </View>
      {previa && saldoActual !== undefined && (
        <View style={{ backgroundColor: c.card, borderRadius: 20, borderWidth: 1, borderColor: c.border, padding: 16, marginBottom: 14 }}>
          <Text style={{ color: c.text, fontWeight: '700' }}>¿No coincide con tu {previa.nombre}?</Text>
          <Text style={[s.sub, { marginTop: 2 }]}>Yuro calcula {money(saldoActual, previa.moneda)}. Escribí lo real y la diferencia se ajusta sola.</Text>
          <TextInput style={{ ...input, marginTop: 8, marginBottom: 0, backgroundColor: c.card }} placeholder={`Saldo real hoy en ${previa.moneda}`} placeholderTextColor={c.muted} keyboardType="decimal-pad" value={real} onChangeText={setReal} />
          {!!real.trim() && parseMonto(real) !== null && Math.abs((parseMonto(real) ?? 0) - saldoActual) >= 0.01 && (
            <Text style={{ color: c.aviso, fontSize: 12, marginTop: 6 }}>Diferencia: {money((parseMonto(real) ?? 0) - saldoActual, previa.moneda)}. Si es grande, puede faltar un movimiento o haber uno duplicado.</Text>
          )}
        </View>
      )}
      <Boton titulo={previa ? 'Guardar cambios' : 'Crear cuenta'} icono="check" onPress={guardar} deshabilitado={!nombre.trim()} />
      <Pressable onPress={onListo} style={{ padding: 14, alignItems: 'center' }}>
        <Text style={{ color: c.muted, fontWeight: '600' }}>Cancelar</Text>
      </Pressable>
    </View>
  );
};

export default function Cuentas() {
  const cuentas = useFinanzas((st) => st.cuentas);
  const porAnio = useFinanzas((st) => st.porAnio);
  const guardarCuenta = useFinanzas((st) => st.guardarCuenta);
  const [editando, setEditando] = useState<Cuenta | 'nueva' | null>(null);
  const [verArchivadas, setVerArchivadas] = useState(false);
  const setSaldoInicial = useFinanzas((st) => st.setSaldoInicial);
  const { ver } = useLocalSearchParams<{ ver?: string }>();
  const [verMoneda, setVerMoneda] = useState(ver === 'moneda'); // "Por moneda" cerrada salvo que se llegue desde "Mis monedas" / Ahorros
  useEffect(() => { if (ver === 'moneda') setVerMoneda(true); }, [ver]);
  const [ajustando, setAjustando] = useState(false);
  const [reales, setReales] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);
  const { vista, conv, puede } = useConversor();
  const agenda = useAgenda();
  const recurrentes = useFinanzas((st) => st.recurrentes);
  const saldosIniciales = useFinanzas((st) => st.saldosIniciales);
  const ahorrosIniciales = useFinanzas((st) => st.ahorrosIniciales);

  const saldos = useMemo(() => saldosPorCuenta(porAnio, cuentas), [porAnio, cuentas]);
  const activas = cuentas.filter((x) => x.activa);
  const archivadas = cuentas.filter((x) => !x.activa);
  const totales = useMemo(() => {
    const suma: Partial<Record<Moneda, number>> = {};
    for (const x of cuentas.filter((q) => q.activa)) for (const [m, v] of Object.entries(saldos.get(x.id) ?? {})) suma[m as Moneda] = (suma[m as Moneda] ?? 0) + (v as number);
    return (Object.entries(suma) as [Moneda, number][]).filter(([m, v]) => v !== 0 || m === 'ARS').sort((a, b) => (a[0] === 'ARS' ? -1 : b[0] === 'ARS' ? 1 : 0));
  }, [cuentas, saldos]);
  // Lo mismo que "Para gastar hoy" del Resumen: solo la moneda habitual de las cuentas para gastar (sin reservas, ahorro ni exchanges)
  const libres = useMemo(() => {
    const suma: Partial<Record<Moneda, number>> = {};
    for (const x of cuentas.filter(paraGastar)) suma[x.moneda] = Math.round(((suma[x.moneda] ?? 0) + (saldos.get(x.id)?.[x.moneda] ?? 0)) * 100) / 100;
    return (Object.entries(suma) as [Moneda, number][]).filter(([m, v]) => v !== 0 || m === 'ARS').sort((a, b) => (a[0] === 'ARS' ? -1 : b[0] === 'ARS' ? 1 : 0));
  }, [cuentas, saldos]);
  const hayApartadas = activas.some((x) => !paraGastar(x));
  const hayTransf = useMemo(() => Object.values(porAnio).flat().some((m) => m.tipo === 'Transferencia'), [porAnio]);

  const efectivo = activas.filter((x) => x.tipo === 'cash');
  const digital = activas.filter((x) => x.tipo !== 'cash');
  const actual = (x: Cuenta) => saldos.get(x.id)?.[x.moneda] ?? 0;
  const total = (lista: Cuenta[]) => lista.reduce((a, x) => a + (puede(x.moneda) ? conv(actual(x), x.moneda) : 0), 0);
  const cambios = activas.filter((x) => reales[x.id]?.trim() && parseMonto(reales[x.id]) !== null && Math.abs((parseMonto(reales[x.id]) ?? 0) - actual(x)) >= 0.01);
  const cambiar = (id: string, t: string) => setReales((r) => ({ ...r, [id]: t }));
  const salirAjuste = () => { setAjustando(false); setReales({}); }; // salir sin guardar descarta lo escrito
  const pendientes = useMemo(() => agenda.filter((i) => i.estado === 'pendiente'), [agenda]);
  const proy = useMemo(() => proyectar(pendientes, cuentas, recurrentes), [pendientes, cuentas, recurrentes]);
  const anio = mesActual().slice(0, 4);
  // Sin los ajustes de este año (los de años anteriores sí cuentan: es lo que se arrastra)
  const baseMonedas = useMemo(() => {
    const sinAnio = (x: typeof saldosIniciales) => Object.fromEntries(Object.entries(x).filter(([a]) => a !== anio));
    return saldosAl(porAnio, sinAnio(saldosIniciales), sinAnio(ahorrosIniciales), mesActual());
  }, [porAnio, saldosIniciales, ahorrosIniciales, anio]);

  // "Mis monedas" (inicio) vs. la suma de tus cuentas. Lo ahorrado sigue estando en alguna cuenta: se compara con el total.
  const desfases = useMemo(() => {
    const tot = saldosAl(porAnio, saldosIniciales, ahorrosIniciales, mesActual());
    return MONEDAS.filter((mon) => cuentas.some((x) => x.moneda === mon)).map((mon) => {
      // Solo lo que cada cuenta tiene en su moneda habitual; restos en otra moneda no cuentan
      const enCuentas = Math.round(cuentas.filter((x) => x.moneda === mon).reduce((a, x) => a + (saldos.get(x.id)?.[mon] ?? 0), 0) * 100) / 100;
      const inicio = tot.find((d) => d.moneda === mon)?.total ?? 0;
      return { mon, enCuentas, inicio, dif: Math.round((enCuentas - inicio) * 100) / 100 };
    }).filter((d) => Math.abs(d.dif) >= 0.01);
  }, [porAnio, saldosIniciales, ahorrosIniciales, cuentas, saldos]);

  const alinear = () => {
    tap(true);
    const a = hoyYmd().slice(0, 4);
    for (const d of desfases) {
      const previo = useFinanzas.getState().saldosIniciales[a]?.[d.mon] ?? 0;
      setSaldoInicial(a, d.mon, Math.round((previo + d.dif) * 100) / 100);
    }
    avisar('Listo: "Mis monedas" ahora coincide con tus cuentas.');
  };

  const guardarAjustes = async () => {
    if (!cambios.length || guardando) return;
    tap(true);
    setGuardando(true);
    // La diferencia entre lo real y lo calculado se absorbe en el saldo inicial de cada cuenta y, por la misma cantidad,
    // en el saldo inicial de esa moneda del año: así también se ajustan "Dinero total" y "Mis monedas" del inicio.
    const a = hoyYmd().slice(0, 4);
    for (const x of cambios) {
      const dif = (parseMonto(reales[x.id]) ?? 0) - actual(x);
      await guardarCuenta({ ...x, saldoInicial: Math.round((x.saldoInicial + dif) * 100) / 100 });
      const previo = useFinanzas.getState().saldosIniciales[a]?.[x.moneda] ?? 0;
      setSaldoInicial(a, x.moneda, Math.round((previo + dif) * 100) / 100);
    }
    const n = cambios.length;
    setReales({});
    setGuardando(false);
    setAjustando(false);
    avisar(`Listo: se actualizaron ${n} ${n === 1 ? 'cuenta' : 'cuentas'}.`);
  };

  const crearEfectivo = async () => { tap(true); await guardarCuenta({ nombre: 'Efectivo', proveedorId: 'efectivo', tipo: 'cash', moneda: 'ARS', saldoInicial: 0 }); };

  const sugeridas = useTransferenciasSugeridas();
  const depositos = useDepositosReserva();
  const { convertirEnTransferencia, convertirEnDeposito, descartarTransferencia } = useFinanzas();
  const nombre = (id?: string | null) => cuentas.find((x) => x.id === id)?.nombre ?? '?';

  const Fila = ({ cuenta, ultimo = false }: { cuenta: Cuenta; ultimo?: boolean }) => {
    const sal = saldos.get(cuenta.id) ?? {};
    const monedas = (Object.keys(sal) as Moneda[]).filter((m) => sal[m] !== 0 || m === cuenta.moneda);
    return (
      <Pressable onPress={() => { tap(); setEditando(cuenta); }} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14, borderBottomWidth: ultimo ? 0 : 1, borderBottomColor: c.border, opacity: cuenta.activa ? 1 : 0.55 }}>
        <View style={{ marginRight: 12 }}>
          {cuenta.proveedorId || proveedorDe(cuenta.nombre) ? <LogoApp nombre={cuenta.nombre} size={42} /> : (
            <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.card2, alignItems: 'center', justifyContent: 'center' }}><Icono nombre={iconoCuenta(cuenta)} color={c.text} size={22} /></View>
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.titulo} numberOfLines={1}>{cuenta.nombre}</Text>
          <Text style={s.sub}>{TIPOS_CUENTA.find((t) => t.t === cuenta.tipo)?.label.replace(/^\S+\s/, '')}{cuenta.activa && !paraGastar(cuenta) ? ' · apartada' : ''}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          {(monedas.length ? monedas : [cuenta.moneda]).map((m) => {
            const v = sal[m] ?? 0;
            return <Text key={m} style={{ color: v < 0 ? c.gasto : c.text, fontWeight: '700' }}>{money(v, m)}</Text>;
          })}
        </View>
      </Pressable>
    );
  };

  if (editando) return (
    <PantallaTeclado>
    <Encabezado titulo="Mis cuentas" atras ancho={MAX_FORM} />
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 40, ...centrado(MAX_FORM) }} keyboardShouldPersistTaps="handled">
      <Formulario previa={editando === 'nueva' ? undefined : editando} saldoActual={editando === 'nueva' ? undefined : saldos.get(editando.id)?.[editando.moneda] ?? 0} onListo={() => setEditando(null)} />
      {editando !== 'nueva' && (
        <Pressable
          onPress={async () => { tap(true); await guardarCuenta({ ...editando, activa: !editando.activa }); setEditando(null); }}
          style={{ padding: 14, alignItems: 'center' }}
        >
          <Text style={{ color: editando.activa ? c.gasto : c.ingreso }}>{editando.activa ? 'Archivar cuenta' : 'Reactivar cuenta'}</Text>
        </Pressable>
      )}
    </ScrollView>
    </PantallaTeclado>
  );

  return (
    <PantallaTeclado>
    <Encabezado titulo="Mis cuentas" sub="Dónde está tu plata y cuánto tenés" atras ancho={MAX_FORM} />
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40, ...centrado(MAX_FORM) }} keyboardShouldPersistTaps="handled">
      {/* Total por moneda, sumando todas las cuentas activas; abajo, lo que es para gastar (igual que el Inicio) */}
      <Hero etiqueta="Total en tus cuentas" valor={money(totales[0]?.[1] ?? 0, totales[0]?.[0] ?? 'ARS')} color={(totales[0]?.[1] ?? 0) < 0 ? c.gasto : c.text}
        nota={[...totales.slice(1).map(([m, v]) => money(v, m)), `${activas.length} ${activas.length === 1 ? 'cuenta activa' : 'cuentas activas'}`].join(' · ')}>
        {activas.length > 0 ? (
          <View>
            <View style={{ flexDirection: 'row' }}>
              <DatoHero etiqueta="Efectivo" valor={money(total(efectivo), vista)} color={c.ingreso} />
              <DatoHero etiqueta="Digital" valor={money(total(digital), vista)} color={c.transferencia} derecha />
            </View>
            {hayApartadas && (
              <View style={{ flexDirection: 'row', marginTop: 10 }}>
                <DatoHero etiqueta="Para gastar" valor={libres.map(([m, v]) => money(v, m)).join(' · ') || money(0, 'ARS')} color={c.ingreso} />
              </View>
            )}
          </View>
        ) : undefined}
      </Hero>
      {activas.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {activas.length >= 2 && <ChipAccion t={hayTransf ? 'Transferir' : 'Transferir entre cuentas'} icono="repetir" color={c.transferencia} fuerte onPress={() => { tap(); router.push('/nuevo'); }} />}
          <ChipAccion t={ajustando ? 'Salir de ajustar' : 'Ajustar saldos'} icono={ajustando ? 'cerrar' : 'check'} color={c.accent} onPress={() => { tap(); if (ajustando) salirAjuste(); else setAjustando(true); }} />
          {!ajustando && efectivo.length === 0 && <ChipAccion t="＋ Crear cuenta “Efectivo”" color={c.ingreso} onPress={crearEfectivo} />}
        </View>
      )}
      {ajustando && <Tip id="efectivo-digital" emoji="💵">Escribí lo que dice tu billetera o cada app. Yuro ajusta la diferencia sin tocar tus movimientos.</Tip>}
      <Tip id="cuentas-ayuda" emoji="🏦">Pasar plata de una cuenta a otra es una Transferencia: no cuenta como gasto ni ingreso.</Tip>

      {sugeridas.length > 0 && (
        <Card>
          <Titulo t="¿Son transferencias entre tus cuentas?" sub="Si las unís, dejan de inflar tus ingresos y gastos." />
          {sugeridas.slice(0, 8).map((p) => (
            <View key={p.clave} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.border }}>
              <Text style={s.titulo}>{nombre(p.egreso.cuentaId)} → {nombre(p.ingreso.cuentaId)}</Text>
              <Text style={s.sub}>{money(p.ingreso.valor, p.ingreso.moneda)} · {fechaCorta(p.egreso.fecha)}{p.egreso.hora ? ` ${p.egreso.hora}` : ''}{p.segura ? ' · casi seguro' : ''}{p.comision > 0 ? ` · el banco se quedó ${money(p.comision, p.ingreso.moneda)}` : ''}</Text>
              <Text style={[s.sub, { marginTop: 2 }]} numberOfLines={1}>«{p.egreso.concepto}» y «{p.ingreso.concepto}»</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                <ChipAccion t={p.comision > 0 ? 'Unir y registrar comisión' : 'Unir'} color={c.accent} fuerte onPress={() => { tap(true); convertirEnTransferencia(p); }} />
                <ChipAccion t="No lo es" onPress={() => { tap(); descartarTransferencia(p.clave); }} />
              </View>
            </View>
          ))}
        </Card>
      )}

      {depositos.length > 0 && (
        <Card>
          <Titulo t="¿Es plata que pasaste a una reserva?" sub="No salió de tu bolsillo: como transferencia deja de contar como gasto." />
          {depositos.slice(0, 10).map((d) => (
            <View key={d.clave} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.border }}>
              <Text style={s.titulo}>{money(-d.mov.valor, d.mov.moneda)} · {fechaCorta(d.mov.fecha)}</Text>
              <Text style={s.sub} numberOfLines={1}>«{d.mov.concepto}»</Text>
              <Text style={[s.sub, { marginTop: 2 }]}>Pasaría de {d.origen.nombre} a {d.destino.nombre}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                <ChipAccion t="Convertir en transferencia" color={c.accent} fuerte onPress={() => { tap(true); convertirEnDeposito(d); }} />
                <ChipAccion t="Es un gasto" onPress={() => { tap(); descartarTransferencia(d.clave); }} />
              </View>
            </View>
          ))}
        </Card>
      )}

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

      {activas.length === 0 ? (
        <Vacio icono="billetera" color={c.transferencia} titulo="Todavía no tenés cuentas" texto="Se crean solas con cada movimiento, o agregalas a mano." />
      ) : ajustando ? (
        <>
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
            vacio={<Text style={[s.sub, { padding: 16 }]}>Todavía no tenés cuentas digitales. Creá una con “Agregar cuenta”.</Text>}
          />
        </>
      ) : (
        <GrupoLista titulo="Cuentas" total={`${activas.length}`}>
          {activas.map((x, i) => <Fila key={x.id} cuenta={x} ultimo={i === activas.length - 1} />)}
        </GrupoLista>
      )}

      {pendientes.length > 0 && !ajustando && (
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

      {/* Lo de la antigua pantalla "Tu dinero por moneda": cuánto tenés hoy y cuánto ahorrado en cada moneda */}
      <GrupoLista titulo="Por moneda" accion={verMoneda ? 'Ocultar' : 'Ajustar'} onAccion={() => setVerMoneda(!verMoneda)} sinTarjeta>
        {verMoneda ? (
          <>
            <Tip id="saldos-ayuda" emoji="🧮">Los movimientos no dicen cuánto tenías antes. Cargá tu total y lo ahorrado de hoy, y la app suma desde ahí.</Tip>
            {MONEDAS.map((m) => <FilaMoneda key={m} anio={anio} base={baseMonedas.find((x) => x.moneda === m)!} />)}
          </>
        ) : null}
      </GrupoLista>

      {archivadas.length > 0 && (
        <GrupoLista titulo="Archivadas" accion={verArchivadas ? 'Ocultar' : `Ver (${archivadas.length})`} onAccion={() => setVerArchivadas(!verArchivadas)} sinTarjeta={!verArchivadas}>
          {verArchivadas ? archivadas.map((x, i) => <Fila key={x.id} cuenta={x} ultimo={i === archivadas.length - 1} />) : null}
        </GrupoLista>
      )}
      <Text style={[s.sub, { marginTop: 4, paddingHorizontal: 4 }]}>Saldo = saldo inicial + movimientos. Un ahorro no cambia el saldo: la plata sigue ahí, marcada como ahorrada.</Text>
    </ScrollView>
    <BarraAccion>
      {ajustando ? (
        <Boton titulo={guardando ? 'Guardando…' : cambios.length ? `Guardar ${cambios.length} ${cambios.length === 1 ? 'cambio' : 'cambios'}` : 'Escribí un monto para ajustar'} icono={cambios.length ? 'check' : undefined} onPress={guardarAjustes} deshabilitado={!cambios.length || guardando} />
      ) : (
        <Boton titulo="Agregar cuenta" icono="mas" onPress={() => { tap(); setEditando('nueva'); }} />
      )}
    </BarraAccion>
    </PantallaTeclado>
  );
}
