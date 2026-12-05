import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { avisar, confirmar } from '../src/alerta';
import { aplicables } from '../src/reglas';
import { useCategorias, useFinanzas } from '../src/store';
import { c, catInfo } from '../src/theme';
import { CampoFila, centrado, Chip, ChipAccion, CuadroIcono, Encabezado, FormFila, FormTarjeta, GrupoLista, MAX_FORM, PantallaTeclado, s, tap, Tip, Vacio } from '../src/ui';
import { hoyYmd, ymdMenos } from '../src/util';
import { Icono } from '../src/iconos';

export default function Reglas() {
  const { reglas, guardarRegla, borrarRegla, aplicarReglas } = useFinanzas();
  const porAnio = useFinanzas((st) => st.porAnio);
  const categorias = useCategorias('cat');
  const [patron, setPatron] = useState('');
  const [categoria, setCategoria] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);

  const pendientes = useMemo(() => aplicables(reglas, Object.values(porAnio).flat(), ymdMenos(90), hoyYmd()).length, [reglas, porAnio]);

  const agregar = async () => {
    if (!patron.trim()) return avisar('Escribí la palabra (ej. sube)');
    if (!categoria) return avisar('Elegí la categoría');
    tap(true);
    await guardarRegla(patron, categoria);
    setPatron('');
    setCategoria('');
  };

  return (
    <PantallaTeclado>
    <Encabezado titulo="Reglas automáticas" sub="Si el concepto dice tal palabra, va a tal categoría" atras ancho={MAX_FORM} />
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40, ...centrado(MAX_FORM) }} keyboardShouldPersistTaps="handled">
      <Tip id="reglas-ayuda" emoji="🧠">Se aplican solas a lo nuevo, sin IA ni internet. Si coinciden varias, gana la más específica ("uber eats" antes que "uber").</Tip>

      {pendientes > 0 && (
        <View style={[s.card, { borderColor: c.accent }]}>
          <Text style={{ color: c.text, lineHeight: 20 }}>{pendientes} sin categoría de los últimos 90 días coinciden con tus reglas.</Text>
          <View style={{ flexDirection: 'row', marginTop: 10 }}>
            <ChipAccion t="Aplicar ahora" icono="rayo" color={c.accent} fuerte onPress={async () => { tap(true); const n = await aplicarReglas(); setAviso(`✓ Se clasificaron ${n} movimiento(s).`); }} />
          </View>
        </View>
      )}
      {aviso && <Text style={{ color: c.ingreso, marginBottom: 10 }}>{aviso}</Text>}

      <Text style={[s.h, { marginLeft: 4 }]}>Nueva regla</Text>
      <FormTarjeta>
        <FormFila etiqueta="Si dice" ultimo>
          <CampoFila placeholder='Ej. "sube"' autoCapitalize="none" value={patron} onChangeText={setPatron} />
        </FormFila>
      </FormTarjeta>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {categorias.map((x) => <Chip key={x} label={x} icono={catInfo(x).icono} on={categoria === x} onPress={() => setCategoria(categoria === x ? '' : x)} />)}
      </View>
      <Pressable onPress={agregar} accessibilityRole="button" style={{ backgroundColor: c.accent, borderRadius: 18, minHeight: 50, alignItems: 'center', justifyContent: 'center', marginTop: 6, marginBottom: 20 }}>
        <Text style={{ color: c.sobre, fontWeight: '800' }}>Guardar regla</Text>
      </Pressable>

      {reglas.length === 0 ? (
        <Vacio icono="chispa" color={c.ia} titulo="Todavía no tenés reglas" texto="Creá una arriba o desde una sugerencia de la IA." />
      ) : (
      <GrupoLista titulo="Tus reglas" total={`${reglas.length}`}>
        {[...reglas].sort((a, b) => a.patron.localeCompare(b.patron)).map((r, i) => (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingLeft: 14, paddingRight: 4, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
            <CuadroIcono icono={catInfo(r.categoria).icono ?? 'tag'} color={catInfo(r.categoria).color} />
            <View style={{ flex: 1, marginLeft: 12, minWidth: 0 }}>
              <Text style={s.titulo} numberOfLines={1}>"{r.patron}"</Text>
              <Text style={s.sub} numberOfLines={1}>→ {r.categoria}</Text>
            </View>
            <Pressable onPress={async () => { if (await confirmar('¿Borrar la regla?', `"${r.patron}" deja de clasificar solo. Los movimientos ya clasificados no cambian.`, 'Borrar')) borrarRegla(r.id); }}>
              <View style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Icono nombre="basura" color={c.gasto} size={18} /></View>
            </Pressable>
          </View>
        ))}
      </GrupoLista>
      )}
    </ScrollView>
    </PantallaTeclado>
  );
}
