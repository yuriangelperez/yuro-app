import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { avisar, confirmar } from '../src/alerta';
import type { Deuda, ResumenDeuda } from '../src/deudas';
import { useConversor, useFinanzas, useResumenDeudas } from '../src/store';
import { c, radio, suave } from '../src/theme';
import type { Moneda } from '../src/types';
import { BarraProgreso, CampoFila, centrado, Chip, ChipAccion, CuadroIcono, Encabezado, FormFila, FormTarjeta, GrupoLista, Hero, MAX_FORM, MontoGrande, Fila, PantallaTeclado, s, SelectorFecha, SelectorMoneda, tap, Tip, BarraAccion, Boton, Vacio } from '../src/ui';
import { fechaCorta, hoyYmd, money, parseMonto } from '../src/util';
import { Icono } from '../src/iconos';

const MORADO = c.deuda;

// Selector del método/cuenta con el que se movió la plata
const Metodos = ({ valor, onChange }: { valor: string; onChange: (m: string) => void }) => {
  const cuentas = useFinanzas((st) => st.cuentas);
  const nombres = useMemo(() => [...new Set(['Efectivo', 'Mercado pago', ...cuentas.filter((x) => x.activa).map((x) => x.nombre)])], [cuentas]);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
      {nombres.map((n) => <Chip key={n} label={n} on={valor === n} onPress={() => onChange(n)} />)}
    </View>
  );
};

// Alta / edición de una deuda
const FormularioDeuda = ({ previa, onListo }: { previa?: Deuda; onListo: () => void }) => {
  const guardarDeuda = useFinanzas((st) => st.guardarDeuda);
  const [direccion, setDireccion] = useState<Deuda['direccion']>(previa?.direccion ?? 'debo');
  const [nombre, setNombre] = useState(previa?.nombre ?? '');
  const [monto, setMonto] = useState(previa ? String(previa.monto).replace('.', ',') : '');
  const [moneda, setMoneda] = useState<Moneda>(previa?.moneda ?? 'ARS');
  const [fecha, setFecha] = useState(previa?.fecha ?? hoyYmd());
  const [vence, setVence] = useState(previa?.vencimiento ?? '');
  const [nota, setNota] = useState(previa?.nota ?? '');
  const [conMov, setConMov] = useState(true); // registrar también la plata que entró / salió
  const [metodo, setMetodo] = useState('Efectivo');

  const guardar = async () => {
    const n = parseMonto(monto);
    if (!nombre.trim()) return avisar('¿Con quién es la deuda?');
    if (!n || n <= 0) return avisar('Ingresá un monto válido');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return avisar('Fecha con formato AAAA-MM-DD');
    if (vence && !/^\d{4}-\d{2}-\d{2}$/.test(vence)) return avisar('Vencimiento con formato AAAA-MM-DD');
    tap(true);
    await guardarDeuda(
      { id: previa?.id, nombre: nombre.trim(), direccion, monto: Math.round(n * 100) / 100, moneda, fecha, vencimiento: vence || null, nota: nota.trim() },
      !previa && conMov ? { metodo } : undefined,
    );
    onListo();
  };

  return (
    <View>
      <Text style={[s.h, { textAlign: 'center' }]}>{previa ? 'Editar deuda' : 'Nueva deuda'}</Text>
      {/* Monto grande arriba; el resto de los datos en una sola tarjeta de filas */}
      <MontoGrande valor={monto} onChange={setMonto} moneda={moneda} color={direccion === 'debo' ? c.gasto : c.ingreso} etiqueta="Monto total" autoFocus={!previa}>
        <SelectorMoneda valor={moneda} onChange={setMoneda} chico />
      </MontoGrande>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
        {([['debo', 'Yo debo', c.gasto], ['me_deben', 'Me deben', c.ingreso]] as const).map(([d, label, col]) => (
          <Pressable key={d} onPress={() => { tap(); setDireccion(d); }} accessibilityRole="button" accessibilityState={{ selected: direccion === d }}
            style={{ flex: 1, minHeight: 46, borderRadius: radio.total, alignItems: 'center', justifyContent: 'center', backgroundColor: direccion === d ? suave(col, '33') : c.card, borderWidth: 1.5, borderColor: direccion === d ? col : c.border }}>
            <Text style={{ color: direccion === d ? col : c.muted, fontWeight: '700' }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <FormTarjeta>
        <FormFila etiqueta={direccion === 'debo' ? 'A quién' : 'Quién'}>
          <CampoFila placeholder={direccion === 'debo' ? 'Juan, Banco…' : 'Nombre'} value={nombre} onChangeText={setNombre} />
        </FormFila>
        <SelectorFecha enFila valor={fecha} onChange={setFecha} etiqueta="Fecha" />
        <SelectorFecha enFila valor={vence || fecha} onChange={setVence} etiqueta="Vence" vacio={vence ? undefined : 'Sin vencimiento'} />
        {!!vence && <FormFila etiqueta="Quitar vencimiento" onPress={() => setVence('')} />}
        <FormFila etiqueta="Nota" ultimo>
          <CampoFila placeholder="Opcional" value={nota} onChangeText={setNota} />
        </FormFila>
      </FormTarjeta>
      {!previa && (
        <FormTarjeta>
          <Pressable onPress={() => { tap(); setConMov(!conMov); }} accessibilityRole="checkbox" accessibilityState={{ checked: conMov }} style={{ flexDirection: 'row', alignItems: 'center', padding: 16 }}>
            <View style={{ width: 22, height: 22, borderRadius: 6, marginRight: 10, borderWidth: 2, borderColor: conMov ? c.accent : c.border, backgroundColor: conMov ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{conMov && <Icono nombre="check" color={c.sobre} size={14} grosor={3} />}</View>
            <Text style={{ color: c.text, flex: 1 }}>{direccion === 'debo' ? 'Ya recibí esa plata' : 'Ya les presté esa plata'}</Text>
          </Pressable>
          {conMov && <View style={{ paddingHorizontal: 12, paddingBottom: 10 }}><Metodos valor={metodo} onChange={setMetodo} /></View>}
        </FormTarjeta>
      )}
      <Boton titulo="Guardar" icono="check" onPress={guardar} />
      <Pressable onPress={onListo} style={{ padding: 14, alignItems: 'center' }}><Text style={{ color: c.muted, fontWeight: '600' }}>Cancelar</Text></Pressable>
    </View>
  );
};

const FormularioPago = ({ r, onListo }: { r: ResumenDeuda; onListo: () => void }) => {
  const pagarDeuda = useFinanzas((st) => st.pagarDeuda);
  const { deuda } = r;
  const [monto, setMonto] = useState(String(r.pendiente).replace('.', ','));
  const [fecha, setFecha] = useState(hoyYmd());
  const [metodo, setMetodo] = useState('Efectivo');
  const debo = deuda.direccion === 'debo';
  const guardar = async () => {
    const n = parseMonto(monto);
    if (!n || n <= 0) return avisar('Ingresá un monto válido');
    if (n > r.pendiente + 0.005 && !(await confirmar('¿Es más de lo que falta?', `Falta ${money(r.pendiente, deuda.moneda)} y estás cargando ${money(n, deuda.moneda)}.`, 'Cargar igual'))) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return avisar('Fecha con formato AAAA-MM-DD');
    tap(true);
    await pagarDeuda(deuda.id, { monto: Math.round(n * 100) / 100, fecha, metodo });
    onListo();
  };
  return (
    <View style={{ backgroundColor: c.card2, borderRadius: radio.l, padding: 12, marginTop: 12 }}>
      <MontoGrande valor={monto} onChange={setMonto} moneda={deuda.moneda} color={MORADO} etiqueta={debo ? 'Cuánto pagás' : 'Cuánto te pagaron'} autoFocus />
      <SelectorFecha valor={fecha} onChange={setFecha} etiqueta="Fecha" />
      <Text style={s.sub}>{debo ? 'Con qué pagás' : 'Dónde lo recibís'}</Text>
      <Metodos valor={metodo} onChange={setMetodo} />
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' }}>
        <View style={{ flex: 1 }}><Boton titulo="Registrar" color={MORADO} onPress={guardar} /></View>
        <ChipAccion t="Cancelar" onPress={onListo} />
      </View>
    </View>
  );
};

const ItemDeuda = ({ r, onEditar, primero = false }: { r: ResumenDeuda; onEditar: () => void; primero?: boolean }) => {
  const { guardarDeuda, borrarDeuda } = useFinanzas();
  const [pagando, setPagando] = useState(false);
  const [abierta, setAbierta] = useState(false);
  const { deuda } = r;
  const debo = deuda.direccion === 'debo';
  const vencida = !r.saldada && !!deuda.vencimiento && deuda.vencimiento < hoyYmd();
  const pct = deuda.monto ? Math.min(100, (r.pagado / deuda.monto) * 100) : 0;
  return (
    <View style={{ paddingVertical: 14, paddingHorizontal: 14, borderTopWidth: primero ? 0 : 1, borderTopColor: c.border, opacity: deuda.activa ? 1 : 0.55 }}>
      <Pressable onPress={() => { tap(); setAbierta(!abierta); }} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <CuadroIcono icono={r.saldada ? 'check' : 'usuario'} color={r.saldada ? c.ingreso : debo ? c.gasto : c.ingreso} />
        <View style={{ flex: 1, marginLeft: 12, minWidth: 0 }}>
          <Text style={s.titulo} numberOfLines={1}>{deuda.nombre}{r.saldada ? ' · saldada' : ''}</Text>
          <Text style={[s.sub, vencida && { color: c.aviso }]} numberOfLines={1}>
            {vencida ? `Venció el ${fechaCorta(deuda.vencimiento!)}` : deuda.vencimiento && !r.saldada ? `Vence el ${fechaCorta(deuda.vencimiento)}` : `Desde ${fechaCorta(deuda.fecha)}`}
            {deuda.nota ? ` · ${deuda.nota}` : ''}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: r.saldada ? c.muted : debo ? c.gasto : c.ingreso, fontWeight: '800' }}>{money(r.pendiente, deuda.moneda)}</Text>
          <Text style={s.sub}>de {money(deuda.monto, deuda.moneda)}</Text>
        </View>
      </Pressable>
      <BarraProgreso valor={pct} color={r.saldada ? c.ingreso : MORADO} etiqueta={`${debo ? 'Pagaste' : 'Te pagaron'} ${money(r.pagado, deuda.moneda)}`} />

      {!pagando && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          {!r.saldada && <ChipAccion t={debo ? 'Registrar pago' : 'Registrar cobro'} icono="mas" color={MORADO} fuerte onPress={() => { tap(); setPagando(true); }} />}
          <ChipAccion t={abierta ? 'Ocultar' : `Pagos (${r.pagos.length})`} onPress={() => { tap(); setAbierta(!abierta); }} />
        </View>
      )}
      {pagando && <FormularioPago r={r} onListo={() => setPagando(false)} />}

      {abierta && (
        <View style={{ marginTop: 8 }}>
          {r.pagos.length === 0 ? <Text style={s.sub}>Todavía no hay pagos registrados.</Text> : r.pagos.map((m) => <Fila key={m.id} m={m} />)}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <ChipAccion t="Editar" icono="lapiz" color={c.accent} onPress={() => { tap(); onEditar(); }} />
            <ChipAccion t={deuda.activa ? 'Archivar' : 'Reactivar'} onPress={() => { tap(); guardarDeuda({ ...deuda, activa: !deuda.activa }); }} />
            <ChipAccion t="Borrar" icono="basura" color={c.gasto} onPress={async () => { tap(); if (await confirmar('¿Borrar la deuda?', `Se borra "${deuda.nombre}". Los movimientos que ya cargaste se conservan.`, 'Borrar')) borrarDeuda(deuda.id); }} />
          </View>
        </View>
      )}
    </View>
  );
};

export default function Deudas() {
  const resumenes = useResumenDeudas();
  const { conv, vista } = useConversor();
  const [form, setForm] = useState<Deuda | 'nueva' | null>(null);
  const [archivadas, setArchivadas] = useState(false);
  const [dir, setDir] = useState<Deuda['direccion']>('debo');
  const hojaConectada = useFinanzas((st) => !!st.url && !st.nubeUid);
  if (hojaConectada) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Encabezado titulo="Deudas" atras ancho={MAX_FORM} />
        <View style={{ padding: 16, ...centrado(MAX_FORM) }}>
          <Vacio icono="usuario" color={c.deuda} titulo="No disponible con Google Sheets" texto="La hoja no tiene dónde guardar deudas. Desconectala en Ajustes o usá tu cuenta de Yuro." />
        </View>
      </View>
    );
  }

  const activas = resumenes.filter((r) => r.deuda.activa);
  const pendientes = (dir: Deuda['direccion']) => activas.filter((r) => r.deuda.direccion === dir && !r.saldada);
  const total = (dir: Deuda['direccion']) => pendientes(dir).reduce((a, r) => a + conv(r.pendiente, r.deuda.moneda), 0);
  const lista = (dir: Deuda['direccion']) => activas.filter((r) => r.deuda.direccion === dir).sort((a, b) => Number(a.saldada) - Number(b.saldada) || (a.deuda.vencimiento ?? '9').localeCompare(b.deuda.vencimiento ?? '9'));
  const archivo = resumenes.filter((r) => !r.deuda.activa);
  const editar = (r: ResumenDeuda) => setForm(r.deuda);

  return (
    <PantallaTeclado>
    <Encabezado titulo="Deudas" sub="Lo que debés y lo que te deben" atras ancho={MAX_FORM} />
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40, ...centrado(MAX_FORM) }} keyboardShouldPersistTaps="handled">
      {form ? (
        <FormularioDeuda key={form === 'nueva' ? 'nueva' : form.id} previa={form === 'nueva' ? undefined : form} onListo={() => setForm(null)} />
      ) : (
        <>
          {/* El número grande es el lado elegido; tocando el otro recuadro se cambia la lista */}
          <Hero etiqueta={dir === 'debo' ? 'Debés en total' : 'Te deben en total'} valor={money(total(dir), vista)} color={dir === 'debo' ? c.gasto : c.ingreso}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['debo', 'me_deben'] as const).map((d) => {
                const col = d === 'debo' ? c.gasto : c.ingreso;
                return (
                  <Pressable key={d} onPress={() => { tap(); setDir(d); }} accessibilityRole="button" accessibilityState={{ selected: dir === d }}
                    style={{ flex: 1, borderRadius: radio.m, padding: 10, backgroundColor: dir === d ? suave(col, '26') : 'transparent', borderWidth: 1, borderColor: dir === d ? col : c.border }}>
                    <Text style={{ color: c.muted, fontSize: 13 }}>{d === 'debo' ? 'Yo debo' : 'Me deben'}</Text>
                    <Text style={{ color: col, fontWeight: '800', fontSize: 17, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{money(total(d), vista)}</Text>
                    <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>{pendientes(d).length} {pendientes(d).length === 1 ? 'pendiente' : 'pendientes'}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Hero>
          <Tip id="deudas-ayuda" emoji="🤝">Pedir o prestar plata no es ingreso ni gasto: mueve tu dinero pero no infla tus números del mes.</Tip>
        </>
      )}

      {!form && lista(dir).length > 0 && (
        <GrupoLista titulo={dir === 'debo' ? 'Lo que debo' : 'Lo que me deben'} total={`${lista(dir).length}`}>
          {lista(dir).map((r, i) => <ItemDeuda key={r.deuda.id} r={r} onEditar={() => editar(r)} primero={!i} />)}
        </GrupoLista>
      )}
      {activas.length === 0 && !form && <Vacio icono="usuario" color={c.deuda} titulo="No tenés deudas cargadas" texto="Anotá lo que debés o te deben y registrá cada pago." />}
      {activas.length > 0 && lista(dir).length === 0 && !form && <Vacio icono="check" color={c.ingreso} titulo={dir === 'debo' ? 'No le debés a nadie' : 'Nadie te debe'} />}

      {!form && archivo.length > 0 && (
        <GrupoLista titulo="Archivadas" accion={archivadas ? 'Ocultar' : `Ver (${archivo.length})`} onAccion={() => setArchivadas(!archivadas)} sinTarjeta={!archivadas}>
          {archivadas ? archivo.map((r, i) => <ItemDeuda key={r.deuda.id} r={r} onEditar={() => editar(r)} primero={!i} />) : null}
        </GrupoLista>
      )}
    </ScrollView>
    {!form && (
      <BarraAccion>
        <Boton titulo="Agregar deuda" icono="mas" color={c.deuda} onPress={() => setForm('nueva')} />
      </BarraAccion>
    )}
    </PantallaTeclado>
  );
}
