import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Icono } from './iconos';
import type { AvisoTexto } from './avisosTexto';
import { avisoDeMov, fijarAviso, leerLog } from './notificaciones';
import { resaltarAviso } from './notifParser';
import { c, suave } from './theme';
import type { Movimiento } from './types';
import { LogoApp, s } from './ui';

const COLORES = { monto: c.accent, comercio: c.ingreso, tarjeta: c.transferencia } as const;
const p2 = (n: number) => String(n).padStart(2, '0');

// Detalle de un movimiento que se anotó solo: muestra el aviso original con el monto, el comercio y la tarjeta resaltados.
// El texto sale del historial de avisos leídos, que vive solo en este teléfono (se guardan los últimos 30).
export default function ComoSeRegistro({ m }: { m: Movimiento }) {
  const [aviso, setAviso] = useState<AvisoTexto | null | undefined>(undefined);
  useEffect(() => {
    (async () => {
      const guardado = await avisoDeMov(m.id);
      if (guardado) return setAviso(guardado);
      // Movimientos de antes de que se guardara el texto por id: se busca en el historial de los últimos 30 avisos
      const log = await leerLog();
      const fecha = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
      const e = log.find((x) => x.ok && x.concepto === m.concepto && x.valor === m.valor && fecha(x.t) === m.fecha);
      if (e) fijarAviso(m.id, { t: e.t, app: e.app, texto: e.texto }).catch(() => {});
      setAviso(e ?? null);
    })().catch(() => setAviso(null));
  }, [m.id, m.concepto, m.valor, m.fecha]);
  if (aviso === undefined) return null;
  const hora = aviso ? new Date(aviso.t) : null;
  return (
    <View style={{ marginTop: 8, marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <Icono nombre="rayo" color={c.ia} size={18} />
        <Text style={s.cardTitulo}>Cómo se registró</Text>
      </View>
      <View style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: suave(c.ia, '77'), borderRadius: 20, padding: 14, backgroundColor: c.card }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {!!m.metodo && <LogoApp nombre={m.metodo} size={18} />}
          <Text style={[s.sub, { marginTop: 0 }]}>Aviso de {aviso?.app ?? m.metodo}{hora ? ` · ${p2(hora.getDate())}/${p2(hora.getMonth() + 1)} ${p2(hora.getHours())}:${p2(hora.getMinutes())}` : ''}</Text>
        </View>
        {aviso ? (
          <>
            <View style={{ backgroundColor: c.card2, borderRadius: 14, padding: 12, marginTop: 10 }}>
              <Text style={{ color: c.text, fontSize: 15, lineHeight: 23 }}>
                “{resaltarAviso(aviso.texto, m.concepto).map((p, i) => (p.tipo
                  ? <Text key={i} style={{ color: COLORES[p.tipo], backgroundColor: suave(COLORES[p.tipo], '26'), fontWeight: '600' }}>{p.t}</Text>
                  : <Text key={i}>{p.t}</Text>))}”
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 14, marginTop: 10 }}>
              {(['monto', 'comercio', 'tarjeta'] as const).map((k) => (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COLORES[k] }} />
                  <Text style={[s.sub, { marginTop: 0 }]}>{k === 'monto' ? 'Monto' : k === 'comercio' ? 'Comercio' : 'Tarjeta'}</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <Text style={[s.sub, { marginTop: 8 }]}>Se anotó solo desde un aviso de tu banco o billetera. El texto original ya no está en el historial del teléfono.</Text>
        )}
      </View>
      <Text style={[s.sub, { marginTop: 6 }]}>El texto del aviso se procesa en tu teléfono y no se sube.</Text>
    </View>
  );
}
