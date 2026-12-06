import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Icono, iconoCuenta } from './iconos';
import { type Cuenta, TIPOS_CUENTA } from './proveedores';
import { type Saldo, useFinanzas } from './store';
import { c, suave } from './theme';
import type { Moneda } from './types';
import { CuadroIcono, DatoHero, GrupoLista, LogoApp, Pastilla, s, tap } from './ui';
import { money, parseMonto } from './util';

// Piezas del modo "Ajustar saldos" de Mis cuentas (antes pantallas "Efectivo y digital" y "Tu dinero por moneda").

export const FilaCuenta = ({ x, actual, real, onChange, ultimo }: { x: Cuenta; actual: number; real: string; onChange: (t: string) => void; ultimo: boolean }) => {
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
export const Bloque = ({ titulo, lista, total, vacio, actual, reales, onChange }: DatosBloque) => (
  <GrupoLista titulo={titulo} total={lista.length ? total : undefined}>
    {lista.length === 0 ? vacio : lista.map((x, i) => <FilaCuenta key={x.id} x={x} actual={actual(x)} real={reales[x.id] ?? ''} onChange={(t) => onChange(x.id, t)} ultimo={i === lista.length - 1} />)}
  </GrupoLista>
);

const NOMBRE: Record<Moneda, string> = { ARS: 'Pesos', USD: 'Dólares', USDT: 'USDT' };
const ICONO: Record<Moneda, { i: string; col: string }> = { ARS: { i: 'billetera', col: c.ingreso }, USD: { i: '💵', col: c.transferencia }, USDT: { i: '🪙', col: c.ahorro } };
const inputAjuste = { flex: 1, minWidth: 0, backgroundColor: c.card2, color: c.text, borderRadius: 12, padding: 10, fontSize: 16 } as const;

// Campo + botón Guardar (también guarda con "listo" en el teclado) y un aviso de confirmación.
const Ajuste = ({ titulo, placeholder, onGuardar }: { titulo: string; placeholder: string; onGuardar: (n: number) => string }) => {
  const [texto, setTexto] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const guardar = () => {
    const n = parseMonto(texto);
    if (n === null) return setAviso('Escribí un número, ej. 1.057.000');
    tap(true);
    setAviso(onGuardar(n));
    setTexto('');
  };
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={s.sub}>{titulo}</Text>
      <View style={{ flexDirection: 'row', marginTop: 6, gap: 8 }}>
        <TextInput
          style={inputAjuste}
          placeholder={placeholder}
          placeholderTextColor={c.muted}
          keyboardType="decimal-pad"
          returnKeyType="done"
          value={texto}
          onChangeText={(t) => { setTexto(t); setAviso(null); }}
          onSubmitEditing={guardar}
        />
        <Pressable onPress={guardar} disabled={!texto} style={{ backgroundColor: texto ? c.accent : c.border, borderRadius: 999, paddingHorizontal: 18, justifyContent: 'center' }}>
          <Text style={{ color: texto ? c.sobre : c.muted, fontWeight: '700' }}>Guardar</Text>
        </Pressable>
      </View>
      {aviso && <Text style={{ color: aviso.startsWith('✓') ? c.ingreso : c.gasto, marginTop: 6 }}>{aviso}</Text>}
    </View>
  );
};

// `base` = saldos calculados solo con los movimientos (sin ajustes); los ajustes guardan la diferencia con lo real.
export const FilaMoneda = ({ anio, base }: { anio: string; base: Saldo }) => {
  const { moneda } = base;
  const inicial = useFinanzas((st) => st.saldosIniciales[anio]?.[moneda] ?? 0);
  const ahorroIni = useFinanzas((st) => st.ahorrosIniciales[anio]?.[moneda] ?? 0);
  const setSaldoInicial = useFinanzas((st) => st.setSaldoInicial);
  const setAhorroInicial = useFinanzas((st) => st.setAhorroInicial);
  const total = inicial + base.total;
  const ahorrado = ahorroIni + base.ahorrado;
  const $ = (n: number) => money(n, moneda);

  return (
    <View style={s.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <CuadroIcono icono={ICONO[moneda].i} color={ICONO[moneda].col} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={s.sub}>{NOMBRE[moneda]}</Text>
          <Text style={{ color: total < 0 ? c.gasto : c.text, fontWeight: '800', fontSize: 24, letterSpacing: -0.5 }} numberOfLines={1} adjustsFontSizeToFit>{$(total)}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', backgroundColor: c.card2, borderRadius: 14, padding: 12, marginTop: 12 }}>
        <DatoHero etiqueta="Disponible" valor={$(total - ahorrado)} />
        <DatoHero etiqueta="Ahorrado" valor={$(ahorrado)} color={c.ahorro} derecha />
      </View>

      <Ajuste
        titulo="¿Cuánto tenés en total hoy?"
        placeholder={$(total)}
        onGuardar={(n) => {
          setSaldoInicial(anio, moneda, Math.round((n - base.total) * 100) / 100);
          return `✓ Guardado: tenés ${$(n)} en total`;
        }}
      />
      <Ajuste
        titulo="¿Cuánto de eso tenés ahorrado hoy?"
        placeholder={$(ahorrado)}
        onGuardar={(n) => {
          setAhorroInicial(anio, moneda, Math.round((n - base.ahorrado) * 100) / 100);
          return `✓ Guardado: ${$(n)} ahorrado y ${$(total - n)} disponible`;
        }}
      />
    </View>
  );
};
