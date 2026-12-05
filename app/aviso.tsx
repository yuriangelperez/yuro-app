import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { movDeAviso, procesarNotificaciones } from '../src/notificaciones';
import { useFinanzas } from '../src/store';
import { c } from '../src/theme';

// yuro://aviso?t=<hora del aviso>: lo abre la notificación de Yuro. Primero se lee la cola de avisos (por si el movimiento todavía
// no se anotó), después se abre ese movimiento; si es plata que entró desde otra cuenta tuya, va directo la pregunta de cuál vino.
export default function Aviso() {
  const { t } = useLocalSearchParams<{ t?: string }>();
  useEffect(() => {
    (async () => {
      await procesarNotificaciones().catch(() => {});
      const id = t ? await movDeAviso(Number(t)) : null;
      const { porAnio, entrantes } = useFinanzas.getState();
      const m = id ? Object.values(porAnio).flat().find((x) => x.id === id) : undefined;
      if (!m) return router.replace('/');
      if (m.tipo === 'Ingreso' && entrantes.some((e) => e.movId === m.id)) {
        useFinanzas.setState({ entranteFoco: m.id }); // PreguntaEntrante la muestra primero, aunque antes hayas tocado "Después"
        return router.replace('/');
      }
      router.replace({ pathname: '/nuevo', params: { id: m.id, fecha: m.fecha } });
    })();
  }, [t]);
  return <View style={{ flex: 1, backgroundColor: c.bg }} />;
}
