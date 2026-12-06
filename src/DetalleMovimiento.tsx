import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ComoSeRegistro from './ComoSeRegistro';
import { Icono, type NombreIcono } from './iconos';
import { BotonIcono } from './inicio';
import { buscarRegla, palabraDe, sugerirCategoria } from './reglas';
import { useFinanzas } from './store';
import { c, catInfo, suave } from './theme';
import type { Movimiento } from './types';
import { Avatar, Boton, centrado, Cifra, conLogo, LogoApp, MAX_FORM, sinCategoria, tap, useCuentasDe } from './ui';
import { fechaCorta, hoyYmd, money, ymdMenos } from './util';

const TIPO_TXT: Record<string, string> = { Egreso: 'Gasto', Ingreso: 'Ingreso', Ahorro: 'Ahorro', Cambio: 'Cambio de moneda', Transferencia: 'Entre mis cuentas', Deuda: 'Deuda', 'Pago deuda': 'Pago de deuda' };
const MES3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const diaTxt = (f: string) => (f === hoyYmd() ? 'Hoy' : f === ymdMenos(1) ? 'Ayer' : f.slice(0, 4) === hoyYmd().slice(0, 4) ? `${+f.slice(8)} ${MES3[+f.slice(5, 7) - 1]}` : fechaCorta(f));

const PastillaInfo = ({ icono, texto, color }: { icono: NombreIcono | string; texto: string; color: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: suave(color, '22') }}>
    <Icono nombre={icono as NombreIcono} color={color} size={15} />
    <Text style={{ color, fontWeight: '600', fontSize: 13 }} numberOfLines={1}>{texto}</Text>
  </View>
);

const Dato = ({ t, children, ultimo }: { t: string; children: React.ReactNode; ultimo?: boolean }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52, borderBottomWidth: ultimo ? 0 : 1, borderBottomColor: c.border }}>
    <Text style={{ color: c.muted, fontSize: 14 }}>{t}</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>{children}</View>
  </View>
);
const Valor = ({ t }: { t: string }) => <Text style={{ color: c.text, fontSize: 15, fontWeight: '600', flexShrink: 1, textAlign: 'right' }} numberOfLines={1}>{t}</Text>;

// Detalle de un movimiento (como el mockup 09): primero se ve, y con el lápiz se edita en el formulario de siempre.
// Si quedó sin categoría muestra lo que propone la IA o las reglas; nada se aplica hasta que tocás "Está bien".
export default function DetalleMovimiento({ m, onEditar, onEliminar }: { m: Movimiento; onEditar: () => void; onEliminar: () => void }) {
  const arriba = useSafeAreaInsets().top;
  const { guardar, guardarRegla, aplicarSugerenciaIA, reglas, porAnio } = useFinanzas();
  const sugIA = useFinanzas((st) => st.sugerenciasIA.find((x) => x.id === m.id && x.tipo !== 'Transferencia' && x.categoria));
  const donde = useCuentasDe(m);
  const planificado = useFinanzas((st) => st.planificados.some((p) => p.movimientoId === m.id));
  const falta = sinCategoria(m);
  const propuesta = useMemo(() => (!falta ? null : sugIA?.categoria ?? sugerirCategoria(m, reglas, Object.values(porAnio).flat())), [falta, sugIA, m, reglas, porAnio]);
  const categoria = m.categoria || propuesta || '';
  const palabra = palabraDe(m.concepto);
  const yaHayRegla = !!buscarRegla(reglas, m.concepto);
  const [recordar, setRecordar] = useState(false);
  const auto = m.origen === 'notificacion' || m.origen === 'mercadopago';
  const ingreso = m.tipo === 'Ingreso';
  const colorMonto = ingreso ? c.ingreso : m.tipo === 'Ahorro' ? c.ahorro : m.tipo === 'Transferencia' || m.tipo === 'Cambio' ? c.transferencia : m.tipo === 'Deuda' || m.tipo === 'Pago deuda' ? c.deuda : c.text;
  const info = catInfo(categoria || (m.tipo === 'Transferencia' ? 'Transferencia' : m.tipo));

  const estaBien = async () => {
    tap(true);
    if (falta && propuesta) {
      if (sugIA) await aplicarSugerenciaIA({ ...sugIA, categoria: propuesta });
      else await guardar({ ...m, categoria: propuesta });
    }
    if (recordar && categoria && palabra && !yaHayRegla) await guardarRegla(palabra, categoria);
    router.back();
  };
  const volver = () => { tap(); if (router.canGoBack()) router.back(); else router.navigate('/'); };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: arriba + 12, paddingHorizontal: 16, paddingBottom: 24, ...centrado(MAX_FORM) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <BotonIcono icono="atras" etiqueta="Volver" onPress={volver} />
          <BotonIcono icono="lapiz" etiqueta="Editar" onPress={onEditar} />
        </View>

        {/* Cabecera: ícono, comercio y monto grande */}
        <View style={{ alignItems: 'center', marginTop: 8, marginBottom: 20 }}>
          <Avatar categoria={categoria || (m.tipo === 'Transferencia' ? 'Transferencia' : m.tipo === 'Ahorro' ? 'Ahorro' : '')} metodo={m.metodo} tipo={m.tipo} size={64} />
          <Text style={{ color: c.text, fontSize: 17, fontWeight: '600', marginTop: 12, textAlign: 'center' }} numberOfLines={2}>{m.concepto || TIPO_TXT[m.tipo]}</Text>
          <View style={{ marginTop: 4 }}>
            <Cifra texto={((ingreso || m.tipo === 'Ahorro') && m.valor > 0 ? '+' : '') + money(m.valor, m.moneda)} size={44} color={colorMonto} />
          </View>
          {m.moneda !== 'ARS' && m.valorArs != null && <Text style={{ color: c.muted, fontSize: 13, marginTop: 2 }}>≈ {money(m.valorArs)} con la cotización del día</Text>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 14 }}>
            {categoria ? <PastillaInfo icono={info.icono ?? 'tag'} texto={categoria} color={info.color} /> : falta && <PastillaInfo icono="alerta" texto="Sin categoría" color={c.aviso} />}
            {falta && propuesta && <PastillaInfo icono="chispa" texto={sugIA ? 'Sugerida por IA' : 'Sugerida por tus reglas'} color={c.ia} />}
            {!propuesta && auto && <PastillaInfo icono="rayo" texto={m.origen === 'mercadopago' ? 'De Mercado Pago' : 'Se anotó solo'} color={c.ia} />}
            {planificado && <PastillaInfo icono="calendario" texto="Planificado" color={c.transferencia} />}
          </View>
        </View>

        {/* Datos */}
        <View style={{ backgroundColor: c.card, borderRadius: 22, borderWidth: 1, borderColor: c.border, paddingHorizontal: 16, marginBottom: 18 }}>
          <Dato t="Cuenta">
            {conLogo(m) && <LogoApp nombre={m.metodo} size={22} />}
            <Valor t={donde || 'Sin cuenta'} />
          </Dato>
          <Dato t="Fecha"><Valor t={`${diaTxt(m.fecha)}${m.hora ? `, ${m.hora}` : ''}`} /></Dato>
          {!!m.categoria2 && <Dato t="Categoría 2"><Valor t={m.categoria2} /></Dato>}
          {!!m.cuotasTotales && <Dato t="Cuotas"><Valor t={`${m.cuotasCumplidas ?? 0} de ${m.cuotasTotales}`} /></Dato>}
          <Dato t="Tipo" ultimo><Valor t={TIPO_TXT[m.tipo] ?? m.tipo} /></Dato>
        </View>

        {m.origen === 'notificacion' && <ComoSeRegistro m={m} />}

        {/* Recordar: deja una regla con la palabra del comercio (solo si la marcás) */}
        {!!categoria && !!palabra && !yaHayRegla && (m.tipo === 'Egreso' || m.tipo === 'Ingreso') && (
          <Pressable onPress={() => { tap(); setRecordar(!recordar); }} accessibilityRole="checkbox" accessibilityState={{ checked: recordar }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
            <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: recordar ? 0 : 1.5, borderColor: c.muted, backgroundColor: recordar ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {recordar && <Icono nombre="check" color={c.sobre} size={16} grosor={3} />}
            </View>
            <Text style={{ color: c.muted, fontSize: 14, flex: 1 }}>Siempre poner “{palabra}” en {categoria}</Text>
          </Pressable>
        )}
      </ScrollView>

      <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 16, ...centrado(MAX_FORM) }}>
        <View style={{ flex: 1 }}>
          <Boton titulo={auto ? 'No es mío' : 'Eliminar'} onPress={onEliminar} variante="borde" color={c.gasto} icono="basura" />
        </View>
        <View style={{ flex: 1 }}>
          {falta && !propuesta
            ? <Boton titulo="Ponerle categoría" onPress={onEditar} icono="lapiz" />
            : <Boton titulo={falta || recordar || auto ? 'Está bien' : 'Listo'} onPress={estaBien} icono="check" />}
        </View>
      </View>
    </View>
  );
}
