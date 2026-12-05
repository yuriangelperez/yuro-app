import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { avisar, confirmar } from '../src/alerta';
import type { EstadoReserva, Reserva } from '../src/reservas';
import { saldosPorCuenta, useCategorias, useConversor, useFinanzas, useReservas } from '../src/store';
import { c, catInfo } from '../src/theme';
import type { Moneda } from '../src/types';
import { BarraAccion, BarraProgreso, Boton, CampoFila, ChipAccion, CuadroIcono, DatoHero, Encabezado, FormFila, FormTarjeta, GrupoLista, Hero, MontoGrande, Vacio, centrado, Chip, Fila, MAX_FORM, PantallaTeclado, s, SelectorFecha, SelectorMoneda, tap, Tip } from '../src/ui';
import { fechaCorta, hoyYmd, money, parseMonto } from '../src/util';
import { Icono, iconoCuenta } from '../src/iconos';

const input = { backgroundColor: c.card2, color: c.text, borderRadius: 12, padding: 10, fontSize: 16, marginBottom: 8 } as const;
const VERDE = c.reserva;

const Formulario = ({ previa, onListo }: { previa?: Reserva; onListo: () => void }) => {
  const guardarReserva = useFinanzas((st) => st.guardarReserva);
  const todas = useFinanzas((st) => st.cuentas);
  const cuentas = useMemo(() => todas.filter((x) => x.activa || x.id === previa?.cuentaId), [todas, previa]);
  const categorias = useCategorias('cat');
  const [nombre, setNombre] = useState(previa?.nombre ?? '');
  const [monto, setMonto] = useState(previa ? String(previa.monto).replace('.', ',') : '');
  const [moneda, setMoneda] = useState<Moneda>(previa?.moneda ?? 'ARS');
  const [cuentaId, setCuentaId] = useState<string | null>(previa?.cuentaId ?? null);
  const [categoria, setCategoria] = useState(previa?.categoria ?? '');
  const [patron, setPatron] = useState(previa?.patron ?? '');
  const [mensual, setMensual] = useState(previa?.mensual ?? false);
  const [desde, setDesde] = useState(previa?.desde ?? `${hoyYmd().slice(0, 7)}-01`); // por defecto, desde el 1 del mes

  const guardar = async () => {
    const n = parseMonto(monto);
    if (!nombre.trim()) return avisar('Poné un nombre (ej. Transportes)');
    if (n === null || n < 0) return avisar('Ingresá el monto que apartás');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(desde)) return avisar('La fecha de inicio va como AAAA-MM-DD');
    tap(true);
    await guardarReserva({ id: previa?.id, nombre: nombre.trim(), monto: Math.round(n * 100) / 100, moneda, cuentaId, categoria, patron: patron.trim(), mensual, desde });
    onListo();
  };

  return (
    <View>
      <Text style={[s.h, { textAlign: 'center' }]}>{previa ? 'Editar reserva' : 'Nueva reserva'}</Text>
      <MontoGrande valor={monto} onChange={setMonto} moneda={moneda} color={VERDE} etiqueta="Cuánto apartás" autoFocus={!previa}>
        <SelectorMoneda valor={moneda} onChange={setMoneda} chico />
      </MontoGrande>
      <FormTarjeta>
        <FormFila etiqueta="Nombre">
          <CampoFila placeholder="Ej. Transportes" value={nombre} onChangeText={setNombre} />
        </FormFila>
        <FormFila etiqueta="Palabra">
          <CampoFila placeholder='Ej. "sube"' autoCapitalize="none" value={patron} onChangeText={setPatron} />
        </FormFila>
        <SelectorFecha enFila valor={desde} onChange={setDesde} etiqueta="Contar desde" />
        <Pressable onPress={() => { tap(); setMensual(!mensual); }} accessibilityRole="checkbox" accessibilityState={{ checked: mensual }} style={{ flexDirection: 'row', alignItems: 'center', padding: 16 }}>
          <View style={{ width: 22, height: 22, borderRadius: 6, marginRight: 10, borderWidth: 2, borderColor: mensual ? c.accent : c.border, backgroundColor: mensual ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{mensual && <Icono nombre="check" color={c.sobre} size={14} grosor={3} />}</View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text }}>Se repone todos los meses</Text>
            <Text style={s.sub}>{mensual ? 'Cada mes arranca de nuevo con el monto' : 'Se va gastando hasta agotarse'}</Text>
          </View>
        </Pressable>
      </FormTarjeta>
      {cuentas.length > 0 && (
        <>
          <Text style={[s.h, { marginLeft: 4 }]}>¿En qué cuenta está?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
            {cuentas.map((x) => <Chip key={x.id} label={x.nombre} icono={iconoCuenta(x)} on={cuentaId === x.id} onPress={() => setCuentaId(cuentaId === x.id ? null : x.id)} />)}
          </View>
        </>
      )}
      <Text style={[s.h, { marginLeft: 4 }]}>¿Qué gastos la descuentan?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 14 }}>
        {categorias.map((x) => <Chip key={x} label={x} icono={catInfo(x).icono} on={categoria === x} onPress={() => setCategoria(categoria === x ? '' : x)} />)}
      </View>
      <Boton titulo="Guardar" icono="check" onPress={guardar} />
      <Pressable onPress={onListo} style={{ padding: 14, alignItems: 'center' }}><Text style={{ color: c.muted, fontWeight: '600' }}>Cancelar</Text></Pressable>
    </View>
  );
};

const Item = ({ e, onEditar, primero = false }: { e: EstadoReserva; onEditar: () => void; primero?: boolean }) => {
  const { guardarReserva, borrarReserva } = useFinanzas();
  const [abierta, setAbierta] = useState(false);
  const [sumando, setSumando] = useState(false);
  const [extra, setExtra] = useState('');
  const { reserva: r } = e;
  const cuentaNombre = useFinanzas((st) => st.cuentas.find((x) => x.id === r.cuentaId)?.nombre ?? '');
  const pct = r.monto ? Math.min(100, (e.gastado / r.monto) * 100) : 100;
  const pasada = e.queda < 0;
  const agregar = async () => {
    const n = parseMonto(extra);
    if (!n || n <= 0) return avisar('Ingresá cuánto sumás');
    tap(true);
    await guardarReserva({ ...r, monto: Math.round((r.monto + n) * 100) / 100 });
    setExtra('');
    setSumando(false);
  };
  return (
    <View style={{ paddingVertical: 14, paddingHorizontal: 14, borderTopWidth: primero ? 0 : 1, borderTopColor: c.border }}>
      <Pressable onPress={() => { tap(); setAbierta(!abierta); }} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ marginRight: 12 }}><CuadroIcono icono={r.categoria ? catInfo(r.categoria).icono ?? 'tag' : 'escudo'} color={r.categoria ? catInfo(r.categoria).color : VERDE} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.titulo} numberOfLines={1}>{r.nombre}</Text>
          <Text style={s.sub} numberOfLines={1}>
            {[r.categoria && `categoría ${r.categoria}`, r.patron && `"${r.patron}"`, r.mensual && 'se repone cada mes', `desde ${fechaCorta(r.desde)}`].filter(Boolean).join(' · ') || 'Sin gastos asignados: se maneja a mano'}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: pasada ? c.gasto : VERDE, fontWeight: '800' }}>{money(e.queda, r.moneda)}</Text>
          <Text style={s.sub}>de {money(r.monto, r.moneda)}</Text>
        </View>
      </Pressable>
      <BarraProgreso valor={pct} color={pasada ? c.gasto : pct >= 80 ? c.aviso : VERDE} etiqueta={pasada ? `Te pasaste por ${money(-e.queda, r.moneda)}` : `Gastaste ${money(e.gastado, r.moneda)}`} />

      {sumando ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' }}>
          <TextInput style={{ ...input, flex: 1, marginBottom: 0 }} placeholder="Cuánto sumás" placeholderTextColor={c.muted} keyboardType="decimal-pad" value={extra} onChangeText={setExtra} autoFocus />
          <ChipAccion t="Sumar" color={VERDE} fuerte onPress={agregar} />
          <ChipAccion t="✕" onPress={() => setSumando(false)} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          <ChipAccion t="Apartar más" icono="mas" color={VERDE} fuerte onPress={() => { tap(); setSumando(true); }} />
          <ChipAccion t={abierta ? 'Ocultar' : `Gastos (${e.gastos.length})`} onPress={() => { tap(); setAbierta(!abierta); }} />
        </View>
      )}

      {abierta && (
        <View style={{ marginTop: 8 }}>
          {e.gastos.length === 0 ? (
            <Text style={s.sub}>
              Todavía no hay gastos que la descuenten. Cuenta los gastos (no ingresos) en {r.moneda} desde el {fechaCorta(r.desde)}
              {r.cuentaId ? ` hechos con ${cuentaNombre}` : ''}, de {[r.categoria && `categoría ${r.categoria}`, r.patron && `concepto con "${r.patron}"`].filter(Boolean).join(' o ') || 'ninguna categoría ni palabra (editala para asignarle una)'}. Si tu movimiento es más viejo, editá la reserva y cambiá la fecha de inicio.
            </Text>
          ) : e.gastos.slice(0, 15).map((m) => <Fila key={m.id} m={m} />)}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <ChipAccion t="Editar" icono="lapiz" color={c.accent} onPress={() => { tap(); onEditar(); }} />
            <ChipAccion t="Archivar" onPress={() => { tap(); guardarReserva({ ...r, activa: false }); }} />
            <ChipAccion t="Borrar" icono="basura" color={c.gasto} onPress={async () => { tap(); if (await confirmar('¿Borrar la reserva?', `Se borra "${r.nombre}". Tus movimientos no cambian.`, 'Borrar')) borrarReserva(r.id); }} />
          </View>
        </View>
      )}
    </View>
  );
};

export default function Reservas() {
  const estados = useReservas();
  const cuentas = useFinanzas((st) => st.cuentas);
  const porAnio = useFinanzas((st) => st.porAnio);
  const todas = useFinanzas((st) => st.reservas);
  const guardarReserva = useFinanzas((st) => st.guardarReserva);
  const [form, setForm] = useState<Reserva | 'nueva' | null>(null);

  const saldos = useMemo(() => saldosPorCuenta(porAnio, cuentas), [porAnio, cuentas]);
  // Por cuenta: cuánto hay, cuánto está reservado y cuánto queda libre
  const grupos = useMemo(() => {
    const m = new Map<string, EstadoReserva[]>();
    for (const e of estados) m.set(e.reserva.cuentaId ?? '', [...(m.get(e.reserva.cuentaId ?? '') ?? []), e]);
    return [...m.entries()].sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : 0));
  }, [estados]);
  const archivadas = todas.filter((r) => !r.activa);
  const { conv, vista, puede } = useConversor();
  const totalReservado = estados.filter((e) => puede(e.reserva.moneda)).reduce((a, e) => a + conv(Math.max(e.queda, 0), e.reserva.moneda), 0);
  const totalGastado = estados.filter((e) => puede(e.reserva.moneda)).reduce((a, e) => a + conv(e.gastado, e.reserva.moneda), 0);

  return (
    <PantallaTeclado>
    <Encabezado titulo="Reservas" sub="Plata apartada para un fin" atras ancho={MAX_FORM} />
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40, ...centrado(MAX_FORM) }} keyboardShouldPersistTaps="handled">
      {form ? (
        <Formulario key={form === 'nueva' ? 'nueva' : form.id} previa={form === 'nueva' ? undefined : form} onListo={() => setForm(null)} />
      ) : grupos.length > 0 ? (
        <>
          <Hero etiqueta="Te queda reservado" valor={money(totalReservado, vista)} color={VERDE}>
            <View style={{ flexDirection: 'row' }}>
              <DatoHero etiqueta="Ya usaste" valor={money(totalGastado, vista)} />
              <DatoHero etiqueta="Reservas" valor={`${estados.length}`} derecha />
            </View>
          </Hero>
          <Tip id="reservas-ayuda" emoji="🗂️">No mueve tu saldo: te muestra cuánto ya está comprometido. Los gastos que coinciden la descuentan solos.</Tip>
        </>
      ) : (
        <Vacio icono="escudo" color={VERDE} titulo="Todavía no tenés reservas" texto="Apartá plata para un fin, como el transporte del mes." />
      )}

      {!form && grupos.map(([cuentaId, lista]) => {
        const cuenta = cuentas.find((x) => x.id === cuentaId);
        const monedas = [...new Set(lista.map((e) => e.reserva.moneda))];
        return (
          <GrupoLista key={cuentaId || 'sin'} titulo={cuenta ? cuenta.nombre : 'Sin cuenta específica'} total={`${lista.length}`}>
            {cuenta && monedas.map((mon) => {
              const saldo = saldos.get(cuenta.id)?.[mon] ?? 0;
              const reservado = lista.filter((e) => e.reserva.moneda === mon).reduce((a, e) => a + Math.max(e.queda, 0), 0);
              return (
                <View key={mon} style={{ backgroundColor: c.card2, padding: 14, borderBottomWidth: 1, borderBottomColor: c.border }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: c.muted }}>Tenés</Text><Text style={{ color: c.text, fontWeight: '700' }}>{money(saldo, mon)}</Text></View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}><Text style={{ color: c.muted }}>Reservado</Text><Text style={{ color: VERDE, fontWeight: '700' }}>−{money(reservado, mon)}</Text></View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: c.border, marginTop: 6, paddingTop: 6 }}>
                    <Text style={{ color: c.text, fontWeight: '700' }}>Libre sin reservar</Text>
                    <Text style={{ color: saldo - reservado < 0 ? c.gasto : c.ingreso, fontWeight: '800' }}>{money(saldo - reservado, mon)}</Text>
                  </View>
                </View>
              );
            })}
            {lista.map((e, i) => <Item key={e.reserva.id} e={e} onEditar={() => setForm(e.reserva)} primero={!i} />)}
          </GrupoLista>
        );
      })}

      {!form && archivadas.length > 0 && (
        <GrupoLista titulo="Archivadas" total={`${archivadas.length}`}>
          {archivadas.map((r, i) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
              <Text style={{ color: c.muted, flex: 1 }} numberOfLines={1}>{r.nombre} · {money(r.monto, r.moneda)}</Text>
              <ChipAccion t="Reactivar" color={c.accent} onPress={() => { tap(); guardarReserva({ ...r, activa: true }); }} />
            </View>
          ))}
        </GrupoLista>
      )}
    </ScrollView>
    {!form && (
      <BarraAccion>
        <Boton titulo="Nueva reserva" icono="mas" color={VERDE} onPress={() => setForm('nueva')} />
      </BarraAccion>
    )}
    </PantallaTeclado>
  );
}
