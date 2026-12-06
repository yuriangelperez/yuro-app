import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import { avisar } from './alerta';
import { Icono } from './iconos';
import { leerTicket, type OrigenFoto } from './leerTicket';
import { useCategorias, useFinanzas } from './store';
import { c, radio, suave } from './theme';
import { Hoja, MenuGrupo, MenuItem, tap } from './ui';

// "Desde una foto": elegís una captura o sacás una foto de un ticket/comprobante y se abre el alta precargada (nada se guarda sin confirmar).
export default function DesdeFoto() {
  const [abierta, setAbierta] = useState(false);
  const [leyendo, setLeyendo] = useState(false);
  const cuentas = useFinanzas((st) => st.cuentas);
  const categorias = useCategorias('cat');

  const elegir = async (origen: OrigenFoto) => {
    if (leyendo) return;
    setLeyendo(true);
    try {
      const params = await leerTicket(origen, cuentas.filter((x) => x.activa).map((x) => ({ nombre: x.nombre, tipo: x.tipo })), categorias);
      setLeyendo(false);
      if (!params) return; // canceló el selector: la hoja queda abierta
      setAbierta(false);
      router.replace({ pathname: '/nuevo', params });
    } catch (e) {
      setLeyendo(false);
      avisar(e instanceof Error ? e.message : 'No pude leer la foto. Probá de nuevo.');
    }
  };

  return (
    <>
      <Pressable onPress={() => { tap(); setAbierta(true); }} accessibilityRole="button" accessibilityLabel="Cargar desde una foto"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, borderRadius: radio.l, borderWidth: 1, borderColor: suave(c.ia, '55'), backgroundColor: suave(c.ia, '14'), marginBottom: 12 }}>
        <Icono nombre="chispa" color={c.ia} size={22} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 15, fontWeight: '600' }}>Desde una foto</Text>
          <Text style={{ color: c.muted, fontSize: 12 }}>Un ticket o comprobante: la IA completa el movimiento</Text>
        </View>
        <Icono nombre="adelante" color={c.muted} size={18} />
      </Pressable>
      <Hoja visible={abierta} onCerrar={() => { if (!leyendo) setAbierta(false); }} titulo="Desde una foto">
        {leyendo ? (
          <View style={{ alignItems: 'center', paddingVertical: 28, gap: 12 }}>
            <ActivityIndicator color={c.ia} size="large" />
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>Leyendo la foto…</Text>
          </View>
        ) : (
          <>
            <MenuGrupo titulo="Elegí cómo cargarla">
              <MenuItem emoji="subir" color={c.ia} titulo="Elegir de la galería" sub="Una captura o foto que ya tengas" onPress={() => elegir('galeria')} ultimo={Platform.OS === 'web'} />
              {Platform.OS !== 'web' && <MenuItem emoji="celular" color={c.ia} titulo="Sacar una foto" sub="Con la cámara, al momento" onPress={() => elegir('camara')} ultimo />}
            </MenuGrupo>
            <Text style={{ color: c.muted, fontSize: 13, lineHeight: 18 }}>La foto se manda a la IA para leerla y no se guarda.</Text>
          </>
        )}
      </Hoja>
    </>
  );
}
