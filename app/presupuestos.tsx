import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { convertir, useCategorias, useFinanzas, useMovimientosMes } from '../src/store';
import { c, catInfo } from '../src/theme';
import type { Moneda } from '../src/types';
import { Avatar, BarraProgreso, centrado, DatoHero, Encabezado, GrupoLista, Hero, MAX_FORM, s, SelectorMoneda, tap, Tip } from '../src/ui';
import { etiquetaMes, money, parseMonto, pct, yaPaso } from '../src/util';

// Una fila por categoría: si tiene tope muestra el avance; al tocarla se abre el editor (el tope se guarda al escribir).
const Fila = ({ cat, gastadoArs, ultimo }: { cat: string; gastadoArs: number; ultimo?: boolean }) => {
  const actual = useFinanzas((st) => st.presupuestos[cat]);
  const cot = useFinanzas((st) => st.cotizaciones);
  const setPresupuesto = useFinanzas((st) => st.setPresupuesto);
  const [texto, setTexto] = useState(actual ? String(actual.monto) : '');
  const [moneda, setMoneda] = useState<Moneda>(actual?.moneda ?? 'ARS');
  const [abierto, setAbierto] = useState(false);
  const i = catInfo(cat);

  const guardar = (t: string, m: Moneda) => {
    const n = parseMonto(t);
    setPresupuesto(cat, n && n > 0 ? { monto: n, moneda: m } : null);
  };
  const gastado = convertir(gastadoArs, 'ARS', moneda, cot) ?? 0;
  const p = actual ? pct(gastado, actual.monto) : 0;
  const color = p >= 100 ? c.gasto : p >= 80 ? c.aviso : i.color;

  return (
    <View style={{ paddingVertical: 14, paddingHorizontal: 14, borderBottomWidth: ultimo ? 0 : 1, borderBottomColor: c.border }}>
      <Pressable onPress={() => { tap(); setAbierto(!abierto); }} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Avatar categoria={cat} size={40} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={s.titulo}>{cat}</Text>
          <Text style={s.sub}>{actual ? (p >= 100 ? `Te pasaste ${money(gastado - actual.monto, moneda)}` : `Te quedan ${money(actual.monto - gastado, moneda)}`) : 'Sin tope'}</Text>
        </View>
        {actual ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>{money(gastado, moneda)}</Text>
            <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>de {money(actual.monto, moneda)}</Text>
          </View>
        ) : (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>{money(gastado, moneda)}</Text>
            <Text style={{ color: c.accent, fontWeight: '600', fontSize: 12, marginTop: 2 }}>＋ Tope</Text>
          </View>
        )}
      </Pressable>
      {actual && <BarraProgreso valor={p} color={color} />}
      {abierto && (
        <View style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TextInput
              style={{ flex: 1, backgroundColor: c.card2, color: c.text, borderRadius: 12, padding: 10, fontSize: 16 }}
              placeholder="Monto máximo por mes"
              placeholderTextColor={c.muted}
              keyboardType="decimal-pad"
              value={texto}
              onChangeText={(t) => { setTexto(t); guardar(t, moneda); }}
            />
            <SelectorMoneda valor={moneda} onChange={(m) => { setMoneda(m); if (texto) guardar(texto, m); }} chico />
          </View>
          {actual && <Pressable onPress={() => { tap(); setTexto(''); guardar('', moneda); setAbierto(false); }} style={{ paddingTop: 10 }}><Text style={{ color: c.gasto, fontSize: 13 }}>Quitar tope</Text></Pressable>}
        </View>
      )}
    </View>
  );
};

export default function Presupuestos() {
  const { mes, movimientos } = useMovimientosMes();
  const lista = useCategorias('cat');
  const cot = useFinanzas((st) => st.cotizaciones);

  // Categorías de gasto conocidas + gastado este mes (en pesos, se convierte en cada fila)
  const { cats, gastado } = useMemo(() => {
    const g: Record<string, number> = {};
    for (const m of movimientos) if (m.tipo === 'Egreso' && yaPaso(m)) g[m.categoria] = (g[m.categoria] ?? 0) - (convertir(m.valor, m.moneda, 'ARS', cot) ?? 0);
    // Tus categorías (sin las de ingreso/ahorro) + cualquiera con gastos este mes, aunque la hayas borrado
    const todas = [...new Set([...lista.filter((x) => !['Sueldo', 'Reserva', 'Ahorro'].includes(x)), ...Object.keys(g).filter(Boolean)])];
    return { cats: todas.sort((a, b) => (g[b] ?? 0) - (g[a] ?? 0)), gastado: g };
  }, [lista, movimientos, cot]);

  const presupuestos = useFinanzas((st) => st.presupuestos);
  const conTope = cats.filter((x) => presupuestos[x]);
  const sinTope = cats.filter((x) => !presupuestos[x]);
  const topeTotal = conTope.reduce((a, x) => a + (convertir(presupuestos[x].monto, presupuestos[x].moneda, 'ARS', cot) ?? 0), 0);
  const gastadoConTope = conTope.reduce((a, x) => a + (gastado[x] ?? 0), 0);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <Encabezado titulo="Presupuestos" sub={`Tus topes de ${etiquetaMes(mes)}`} atras ancho={MAX_FORM} />
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40, ...centrado(MAX_FORM) }} keyboardShouldPersistTaps="handled">
      {topeTotal ? (
        <Hero etiqueta="Te queda para gastar" valor={money(topeTotal - gastadoConTope, 'ARS')} color={gastadoConTope > topeTotal ? c.gasto : c.text}>
          <View style={{ flexDirection: 'row' }}>
            <DatoHero etiqueta="Gastado" valor={money(gastadoConTope, 'ARS')} />
            <DatoHero etiqueta="Presupuestado" valor={money(topeTotal, 'ARS')} derecha />
          </View>
          <BarraProgreso valor={pct(gastadoConTope, topeTotal)} color={gastadoConTope > topeTotal ? c.gasto : gastadoConTope >= topeTotal * 0.8 ? c.aviso : c.ingreso} />
        </Hero>
      ) : (
        <Hero etiqueta="Todavía no tenés topes" valor="Poné tu primer tope" nota="Tocá una categoría de abajo y escribí cuánto querés gastar por mes." />
      )}
      <Tip id="presupuestos" emoji="🎯">Empezá por las 2 o 3 categorías donde más gastás. Al 80% se pone amarilla; al pasarte, roja.</Tip>
      {conTope.length > 0 && (
        <GrupoLista titulo="Con tope" total={`${conTope.length}`}>
          {conTope.map((cat, i) => <Fila key={cat} cat={cat} gastadoArs={gastado[cat] ?? 0} ultimo={i === conTope.length - 1} />)}
        </GrupoLista>
      )}
      {sinTope.length > 0 && (
        <GrupoLista titulo="Sin tope" total="Tocá para ponerle">
          {sinTope.map((cat, i) => <Fila key={cat} cat={cat} gastadoArs={gastado[cat] ?? 0} ultimo={i === sinTope.length - 1} />)}
        </GrupoLista>
      )}
    </ScrollView>
    </View>
  );
}
