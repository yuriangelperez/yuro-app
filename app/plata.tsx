import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { subPlata, useResumenPlata } from '../src/resumenPlata';
import { useConversor } from '../src/store';
import { c } from '../src/theme';
import { centrado, Encabezado, FilaLista, GrupoLista, MAX_FORM } from '../src/ui';
import { money } from '../src/util';

// "Resumen de tu plata": un dato por tema, cada uno lleva a su pantalla. Se abre desde Más (y como acceso directo opcional).
export default function Plata() {
  const datos = useResumenPlata();
  const { vista } = useConversor();
  const ver = (n: number) => money(n, vista);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Encabezado titulo="Resumen de tu plata" sub={`Todo en ${vista}, en una sola vista`} atras ancho={MAX_FORM} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 120, ...centrado(MAX_FORM) }}>
        <GrupoLista titulo="Tu plata">
          {datos.map((d, i) => (
            <FilaLista key={d.id} icono={d.icono} color={d.color} titulo={d.t} sub={subPlata(d, ver)} valor={d.valor === null ? '—' : ver(d.valor)} valorColor={d.rojo ? c.gasto : c.text}
              onPress={() => router.push(d.ruta as never)} ultimo={i === datos.length - 1} />
          ))}
        </GrupoLista>
      </ScrollView>
    </View>
  );
}
