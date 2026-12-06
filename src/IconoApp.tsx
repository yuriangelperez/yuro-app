import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { iconoApp } from '../modules/yuro-notificaciones';
import { c } from './theme';

// Ícono real de una app instalada. Se pide al módulo nativo una sola vez por paquete y queda en memoria mientras la app está abierta.
const cache = new Map<string, string | null>();
const enCurso = new Map<string, Promise<string | null>>();
const pedir = (paquete: string) => {
  let p = enCurso.get(paquete);
  if (!p) {
    p = iconoApp(paquete).then((b64) => { cache.set(paquete, b64); enCurso.delete(paquete); return b64; });
    enCurso.set(paquete, p);
  }
  return p;
};

export const IconoApp = ({ paquete, nombre, size = 40 }: { paquete: string; nombre: string; size?: number }) => {
  const [b64, setB64] = useState<string | null | undefined>(cache.get(paquete));
  useEffect(() => {
    let vivo = true;
    if (cache.has(paquete)) setB64(cache.get(paquete));
    else pedir(paquete).then((x) => { if (vivo) setB64(x); });
    return () => { vivo = false; };
  }, [paquete]);
  const radio = size / 3.5;
  if (b64) return <Image source={{ uri: `data:image/png;base64,${b64}` }} style={{ width: size, height: size, borderRadius: radio }} />;
  // Mientras carga o si no se pudo leer: la inicial del nombre
  return (
    <View style={{ width: size, height: size, borderRadius: radio, backgroundColor: c.card2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: c.muted, fontSize: size * 0.42, fontWeight: '800' }}>{(nombre.trim()[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
};
