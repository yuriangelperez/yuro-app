import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { analizarConIA, type Hallazgo } from '../src/analisis';
import { avisar } from '../src/alerta';
import { clasificarConIA, cuentasParaIA, loteDe, MODELO_SUGERIDO, modelosOllama, probarGemini, sinClasificar, type SugerenciaIA } from '../src/ia';
import type { ParTransferencia } from '../src/transferencias';
import { useCategorias, useFinanzas } from '../src/store';
import { c, catInfo } from '../src/theme';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, BotonFijo, Card, centrado, Chip, Cifra, Encabezado, LogoApp, MAX_FORM, s, tap, Tip, Titulo } from '../src/ui';
import { Icono } from '../src/iconos';
import { suave } from '../src/theme';
import { palabraDe } from '../src/reglas';
import { fechaCorta, hoyYmd, money, norm, ymdMenos } from '../src/util';

const COLOR = { alta: c.ingreso, media: c.aviso, baja: c.muted } as const;
// "hoy", "ayer" o "2 dic" (como en las capturas)
const MES3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const cuando = (f: string) => (f === hoyYmd() ? 'hoy' : f === ymdMenos(1) ? 'ayer' : `${+f.slice(8)} ${MES3[+f.slice(5, 7) - 1]}`);
const SEGURIDAD = { alta: 'Muy seguro', media: 'Bastante seguro', baja: 'Poco seguro' } as const;

export default function Asistente() {
  const guardarRegla = useFinanzas((st) => st.guardarRegla);
  const { iaActiva, setIaActiva, iaProveedor, setIaProveedor, iaUrl, iaModelo, setIaConfig, sugerenciasIA, iaVistos, setSugerenciasIA, descartarSugerenciaIA, aplicarSugerenciaIA } = useFinanzas();
  const porAnio = useFinanzas((st) => st.porAnio);
  const cuentas = useFinanzas((st) => st.cuentas);
  const categorias = useCategorias('cat');
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [url, setUrl] = useState(iaUrl);
  const [instalados, setInstalados] = useState<string[] | null>(null);
  const [probando, setProbando] = useState(false);
  const nubeUid = useFinanzas((st) => st.nubeUid);
  const esGemini = iaProveedor === 'gemini';
  const LOTE = loteDe(iaProveedor);
  const [progreso, setProgreso] = useState<{ hechos: number; total: number } | null>(null);
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null);
  // Edición de lo que sugiere la IA: nombre y categoría que querés en vez de las propuestas
  const [ediciones, setEdiciones] = useState<Record<string, { nombre?: string; categoria?: string }>>({});
  const [recordar, setRecordar] = useState<Record<string, boolean>>({});
  const [filtroSug, setFiltroSug] = useState<'todas' | 'categoria' | 'transf'>('todas');
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});
  const editar = (id: string, cambio: { nombre?: string; categoria?: string }) => setEdiciones((e) => ({ ...e, [id]: { ...e[id], ...cambio } }));
  // Análisis completo (duplicados, planificados cumplidos, transferencias propias)
  const { guardar, eliminar, convertirEnTransferencia, cumplirPlanificadoCon, descartarTransferencia } = useFinanzas();
  const planificados = useFinanzas((st) => st.planificados);
  const descartadas = useFinanzas((st) => st.transferenciasDescartadas);
  const [hallazgos, setHallazgos] = useState<Hallazgo[]>([]);
  const [analizando, setAnalizando] = useState(false);
  const [avisoAn, setAvisoAn] = useState<string | null>(null);
  const claveH = (h: Hallazgo) => (h.tipo === 'cumple_planificado' ? `ia|plan|${h.plan.id}|${h.mov.id}` : `ia|${h.tipo}|${[h.a.id, h.b.id].sort().join('|')}`);

  const probarNube = async () => {
    tap();
    setProbando(true);
    setEstado(null);
    try {
      const r = await probarGemini();
      setEstado({ ok: true, texto: `✓ Gemini funciona (modelo ${r.modelo}).` });
    } catch (e) {
      setEstado({ ok: false, texto: e instanceof Error ? e.message : 'No se pudo probar' });
    } finally {
      setProbando(false);
    }
  };

  const probar = async () => {
    tap();
    setProbando(true);
    setEstado(null);
    try {
      const modelos = await modelosOllama(url);
      setInstalados(modelos);
      setIaConfig(url, modelos.includes(iaModelo) ? iaModelo : modelos[0] ?? '');
      setEstado(modelos.length ? { ok: true, texto: `✓ Conectado. ${modelos.length} modelo(s) instalado(s).` } : { ok: false, texto: `Conecta, pero no hay modelos. Instalá uno con: ollama pull ${MODELO_SUGERIDO}` });
    } catch (e) {
      setEstado({ ok: false, texto: e instanceof Error ? e.message : 'No se pudo conectar' });
    } finally {
      setProbando(false);
    }
  };

  const todos = useMemo(() => Object.values(porAnio).flat(), [porAnio]);
  const porRevisar = useMemo(() => sinClasificar(todos, new Set(iaVistos), ymdMenos(60)), [todos, iaVistos]);
  const movDe = (id: string) => todos.find((m) => m.id === id);

  const revisar = async () => {
    const lote = porRevisar.slice(0, LOTE);
    if (!lote.length || cargando) return;
    if (!esGemini && !iaModelo) return setAviso('Primero conectá con Ollama y elegí un modelo (arriba).');
    if (esGemini && !nubeUid) return setAviso('Gemini necesita tu cuenta de Yuro (inició sesión y migrá tus datos desde Ajustes).');
    tap(true);
    setCargando(true);
    setAviso(null);
    setProgreso({ hechos: 0, total: lote.length });
    let hechos = 0;
    let con = 0;
    try {
      // Cada tanda se guarda apenas termina: si se corta a la mitad, lo ya revisado queda a la vista
      await clasificarConIA(iaProveedor, iaUrl, iaModelo, lote, categorias, cuentasParaIA(cuentas), (r, tanda, total) => {
        setSugerenciasIA(r, tanda.map((m) => m.id));
        hechos += tanda.length;
        con += r.length;
        setProgreso({ hechos, total });
      });
      if (!con) setAviso('La IA no encontró nada para sugerir.');
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo revisar');
    } finally {
      setCargando(false);
      setProgreso(null);
    }
  };

  // Desde el Inicio ("Buscar sugerencias") se llega con ?buscar=1: arranca la revisión sola una vez
  const { buscar } = useLocalSearchParams<{ buscar?: string }>();
  const yaBusco = useRef(false);
  useEffect(() => {
    if (buscar !== '1' || yaBusco.current) return;
    yaBusco.current = true;
    if (porRevisar.length) revisar();
    else setAviso('No hay movimientos sin categoría para revisar en los últimos 60 días.');
  }, [buscar]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lo que vas a aplicar: lo que sugiere la IA, salvo lo que hayas editado
  const conEdicion = (sug: SugerenciaIA): SugerenciaIA => ({ ...sug, categoria: ediciones[sug.id]?.categoria ?? sug.categoria });
  const aplicar = async (sug: SugerenciaIA) => {
    tap(true);
    if ((await aplicarSugerenciaIA(conEdicion(sug), ediciones[sug.id]?.nombre)) === 'sin-cuentas') avisar('No encontré las dos cuentas de esa transferencia. Revisá tus cuentas o aplicá solo la categoría.');
  };
  // Aplica y deja una regla con el nombre del comercio para que la próxima vez se clasifique sola, sin IA
  const aplicarYRecordar = async (sug: SugerenciaIA) => {
    const m = movDe(sug.id);
    const categoria = conEdicion(sug).categoria;
    if (m && categoria && sug.tipo !== 'Transferencia') {
      const palabra = palabraDe(m.concepto);
      if (palabra) await guardarRegla(palabra, categoria);
    }
    await aplicar(sug);
  };
  const aplicarAltas = async () => {
    tap(true);
    for (const sug of sugerenciasIA.filter((x) => x.confianza === 'alta' && (x.tipo === 'Transferencia' || x.categoria))) await aplicarSugerenciaIA(sug);
  };
  const analizar = async () => {
    if (analizando) return;
    if (!esGemini && !iaModelo) return setAvisoAn('Primero conectá con Ollama y elegí un modelo (arriba).');
    if (esGemini && !nubeUid) return setAvisoAn('Gemini necesita tu cuenta de Yuro (iniciá sesión y migrá tus datos desde Ajustes).');
    tap(true);
    setAnalizando(true);
    setAvisoAn(null);
    try {
      const r = await analizarConIA(iaProveedor, iaUrl, iaModelo, todos, planificados, cuentas);
      const nuevos = r.hallazgos.filter((h) => !descartadas.includes(claveH(h)));
      setHallazgos(nuevos);
      // Nombre propuesto: en un duplicado, el que cargaste vos; en un planificado cumplido, el del planificado
      for (const h of nuevos) {
        if (h.tipo === 'duplicado') editar(`h|${claveH(h)}`, { nombre: (['mercadopago', 'notificacion'].includes(h.a.origen ?? '') ? h.b : h.a).concepto });
        if (h.tipo === 'cumple_planificado') editar(`h|${claveH(h)}`, { nombre: h.plan.concepto });
      }
      setAvisoAn(nuevos.length ? null : `Revisé ${r.revisados} movimientos de los últimos 45 días y no encontré nada raro.`);
    } catch (e) {
      setAvisoAn(e instanceof Error ? e.message : 'No se pudo analizar');
    } finally {
      setAnalizando(false);
    }
  };
  const quitarH = (h: Hallazgo) => setHallazgos((l) => l.filter((x) => claveH(x) !== claveH(h)));
  const descartarH = (h: Hallazgo) => { tap(); descartarTransferencia(claveH(h)); quitarH(h); };
  const aplicarH = async (h: Hallazgo) => {
    tap(true);
    const nombre = (ediciones[`h|${claveH(h)}`]?.nombre ?? '').trim();
    if (h.tipo === 'duplicado') {
      // Se conserva el movimiento que trajo Mercado Pago (tiene su id y no se vuelve a importar); el otro aporta lo que cargaste a mano
      const [quedar, sobra] = ['mercadopago', 'notificacion'].includes(h.a.origen ?? '') || !['mercadopago', 'notificacion'].includes(h.b.origen ?? '') ? [h.a, h.b] : [h.b, h.a];
      await guardar({ ...quedar, concepto: nombre || quedar.concepto, categoria: quedar.categoria || sobra.categoria, categoria2: quedar.categoria2 || sobra.categoria2, cuotasCumplidas: quedar.cuotasCumplidas ?? sobra.cuotasCumplidas, cuotasTotales: quedar.cuotasTotales ?? sobra.cuotasTotales });
      await eliminar(sobra);
    } else if (h.tipo === 'transferencia_propia') {
      const par: ParTransferencia = { clave: `${h.a.id}|${h.b.id}`, egreso: h.a, ingreso: h.b, segura: false, comision: Math.max(0, Math.round((Math.abs(h.a.valor) - h.b.valor) * 100) / 100) };
      await convertirEnTransferencia(par);
    } else {
      if (!(await cumplirPlanificadoCon(h.plan.id, h.mov.id))) return avisar('Ese movimiento todavía no se subió a la nube: esperá unos segundos y probá de nuevo.');
      if ((nombre && nombre !== h.mov.concepto) || (!h.mov.categoria && h.plan.categoria)) await guardar({ ...h.mov, concepto: nombre || h.mov.concepto, categoria: h.mov.categoria || h.plan.categoria, categoria2: h.mov.categoria2 || h.plan.categoria2 });
    }
    quitarH(h);
  };
  const altas = sugerenciasIA.filter((x) => x.confianza === 'alta').length;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <Encabezado titulo="Sugerencias" sub={sugerenciasIA.length ? 'Yuro revisó tus movimientos nuevos. Aceptá, cambiá o descartá cada una.' : 'La IA propone categorías para lo que llegó sin clasificar. Vos decidís.'} atras ancho={MAX_FORM} />
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40, ...centrado(MAX_FORM) }}>
      {sugerenciasIA.length > 0 && (() => {
            const nTransf = sugerenciasIA.filter((x) => x.tipo === 'Transferencia').length;
            const lista = sugerenciasIA.filter((x) => filtroSug === 'todas' || (filtroSug === 'transf') === (x.tipo === 'Transferencia'));
            const pill = (t: string, color: string) => (
              <View style={{ paddingHorizontal: 12, minHeight: 32, borderRadius: 999, backgroundColor: suave(color, '26'), justifyContent: 'center' }}>
                <Text style={{ color, fontWeight: '600', fontSize: 13 }} numberOfLines={1}>{t}</Text>
              </View>
            );
            return (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 6 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
                <Chip label={`Todas ${sugerenciasIA.length}`} on={filtroSug === 'todas'} onPress={() => setFiltroSug('todas')} />
                <Chip label={`Categoría ${sugerenciasIA.length - nTransf}`} on={filtroSug === 'categoria'} onPress={() => setFiltroSug('categoria')} />
                {nTransf > 0 && <Chip label={`Transferencias ${nTransf}`} on={filtroSug === 'transf'} onPress={() => setFiltroSug('transf')} />}
              </ScrollView>
              {lista.map((sug, idx) => {
                const m = movDe(sug.id);
                if (!m) return null;
                // La primera va abierta (con regla y botones); las demás compactas: se abren al tocarlas
                const abierta = idx === 0 || !!abiertos[sug.id];
                const esTransf = sug.tipo === 'Transferencia';
                const categoria = conEdicion(sug).categoria;
                const palabra = palabraDe(m.concepto);
                const puede = esTransf || !!categoria;
                const conRegla = !esTransf && !!categoria && !!palabra && !!recordar[sug.id];
                return (
                  <Card key={sug.id}>
                    <Pressable onPress={() => { tap(); setAbiertos((x) => ({ ...x, [sug.id]: !abierta })); }} disabled={idx === 0} accessibilityRole="button" accessibilityState={{ expanded: abierta }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Avatar categoria={esTransf ? 'Transferencia' : categoria || m.categoria} metodo={m.metodo} tipo={m.tipo} size={44} />
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={s.titulo} numberOfLines={1}>{m.concepto}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          {!!m.metodo && <LogoApp nombre={m.metodo} size={16} />}
                          <Text style={[s.sub, { marginTop: 0 }]} numberOfLines={1}>{[m.metodo, cuando(m.fecha)].filter(Boolean).join(' · ')}</Text>
                        </View>
                      </View>
                      <View style={{ marginLeft: 8 }}><Cifra texto={money(m.valor, m.moneda)} size={17} peso="700" color={m.valor < 0 ? c.text : c.ingreso} /></View>
                    </View>
                    {/* Antes → después y qué tan segura está la IA */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                      {pill(esTransf ? (m.valor < 0 ? 'Gasto' : 'Ingreso') : m.categoria || 'Sin categoría', c.text)}
                      <Icono nombre="adelante" color={c.muted} size={16} />
                      {pill(esTransf ? `Transferencia a ${sug.cuentaContraria || 'otra cuenta tuya'}` : categoria || 'Sin sugerencia', esTransf ? c.transferencia : categoria ? catInfo(categoria).color : c.muted)}
                      <Text style={{ color: COLOR[sug.confianza], fontWeight: '600', fontSize: 13, marginLeft: 'auto' }}>{SEGURIDAD[sug.confianza]}</Text>
                    </View>
                    </Pressable>
                    {abierta && !!sug.motivo && <Text style={[s.sub, { marginTop: 8 }]}>{sug.motivo}</Text>}
                    {abierta && !esTransf && !!categoria && !!palabra && (
                      <Pressable onPress={() => { tap(); setRecordar((r) => ({ ...r, [sug.id]: !r[sug.id] })); }} accessibilityRole="checkbox" accessibilityState={{ checked: !!recordar[sug.id] }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
                        <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: recordar[sug.id] ? c.accent : c.border, backgroundColor: recordar[sug.id] ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                          {recordar[sug.id] && <Icono nombre="check" color={c.sobre} size={14} grosor={3} />}
                        </View>
                        <Text style={{ color: c.muted, flex: 1 }}>Siempre que diga “{palabra}”, usar {categoria}</Text>
                      </Pressable>
                    )}
                    {abierta && <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                      {puede && (
                        <Pressable onPress={() => (conRegla ? aplicarYRecordar(sug) : aplicar(sug))} accessibilityRole="button" style={{ flex: 1, minHeight: 46, borderRadius: 16, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ color: c.sobre, fontWeight: '700' }}>Aceptar</Text>
                        </Pressable>
                      )}
                      <Pressable onPress={() => { tap(); router.push({ pathname: '/nuevo', params: { id: m.id, fecha: m.fecha } }); }} accessibilityRole="button" style={{ flex: 1, minHeight: 46, borderRadius: 16, backgroundColor: c.card2, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: c.text, fontWeight: '700' }}>Cambiar</Text>
                      </Pressable>
                      <Pressable onPress={() => { tap(); descartarSugerenciaIA(sug.id); }} accessibilityRole="button" accessibilityLabel="Descartar" style={{ width: 46, minHeight: 46, borderRadius: 16, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
                        <Icono nombre="cerrar" color={c.muted} size={18} />
                      </Pressable>
                    </View>}
                  </Card>
                );
              })}
            </>
            );
          })()}

      {/* Configuración y herramientas de la IA: debajo de las sugerencias (lo primero es resolverlas) */}
      {sugerenciasIA.length > 0 && <Text style={[s.h, { marginTop: 10, marginBottom: 8, paddingHorizontal: 4 }]}>Cómo revisa la IA</Text>}
      <Card>
        <Titulo t="Asistente de IA (gratis)" sub="Sugiere categoría y tipo para los movimientos que llegaron sin clasificar. Solo sugiere: vos decidís." />
        <Pressable onPress={() => { tap(); setIaActiva(!iaActiva); }} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontWeight: '700' }}>{iaActiva ? 'Activado' : 'Desactivado'}</Text>
            <Text style={s.sub}>{esGemini ? 'Con Gemini, el concepto, importe, fecha y método de los movimientos que revisás se envían a Google (plan gratis de AI Studio, que puede usar esos datos para mejorar sus productos). Nada se envía hasta que toques "Revisar".' : 'Con Ollama el texto solo viaja a la dirección que pongas abajo: no pasa por ningún servicio en la nube. Nada se envía hasta que toques "Revisar".'}</Text>
          </View>
          <View style={{ width: 44, height: 26, borderRadius: 13, backgroundColor: iaActiva ? c.accent : c.border, justifyContent: 'center', paddingHorizontal: 3 }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: c.text, alignSelf: iaActiva ? 'flex-end' : 'flex-start' }} />
          </View>
        </Pressable>
      </Card>

      {iaActiva && (
        <>
          <Card>
            <Titulo t="¿Con qué IA?" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              <Chip label="Ollama (en mi compu)" on={!esGemini} onPress={() => { setIaProveedor('ollama'); setEstado(null); }} />
              <Chip label="Gemini (Google, gratis)" on={esGemini} onPress={() => { setIaProveedor('gemini'); setEstado(null); }} />
            </View>
          </Card>

          {esGemini ? (
            <Card>
              <Titulo t="Gemini (Google AI Studio)" />
              <Pressable onPress={probarNube} disabled={probando || !nubeUid} style={{ backgroundColor: c.card2, borderRadius: 12, padding: 12, alignItems: 'center', opacity: nubeUid ? 1 : 0.5 }}>
                <Text style={{ color: c.accent, fontWeight: '700' }}>{probando ? 'Probando…' : 'Probar conexión con Gemini'}</Text>
              </Pressable>
              {estado && <Text style={{ color: estado.ok ? c.ingreso : c.gasto, marginTop: 8 }}>{estado.texto}</Text>}
              {!nubeUid && <Text style={{ color: c.aviso, marginTop: 8 }}>Gemini necesita tu cuenta de Yuro: la clave vive en la nube, no en la app.</Text>}
              <Text style={[s.sub, { marginTop: 10, lineHeight: 18 }]}>
                {'1. Sacá una clave gratis en aistudio.google.com/apikey.\n2. En Supabase > Edge Functions > Secrets, creá GEMINI_API_KEY con esa clave.\n3. Desplegá la función "ia-clasificar" con Verify JWT activado.\n4. Tocá "Probar conexión".'}
              </Text>
            </Card>
          ) : (
          <Card>
            <Titulo t="Conexión con Ollama" />
            <TextInput
              style={{ backgroundColor: c.card2, color: c.text, borderRadius: 12, padding: 10, fontSize: 16, marginBottom: 8 }}
              placeholder="http://localhost:11434" placeholderTextColor={c.muted} autoCapitalize="none" autoCorrect={false} value={url} onChangeText={setUrl}
            />
            <Pressable onPress={probar} disabled={probando} style={{ backgroundColor: c.card2, borderRadius: 12, padding: 12, alignItems: 'center' }}>
              <Text style={{ color: c.accent, fontWeight: '700' }}>{probando ? 'Conectando…' : 'Conectar y ver modelos'}</Text>
            </Pressable>
            {estado && <Text style={{ color: estado.ok ? c.ingreso : c.gasto, marginTop: 8 }}>{estado.texto}</Text>}
            {instalados && instalados.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
                {instalados.map((m) => <Chip key={m} label={m} on={iaModelo === m} onPress={() => setIaConfig(url, m)} />)}
              </View>
            )}
            {!!iaModelo && <Text style={[s.sub, { marginTop: 6 }]}>Modelo elegido: {iaModelo}</Text>}
            <Text style={[s.sub, { marginTop: 10, lineHeight: 18 }]}>
              {'1. Instalá Ollama (ollama.com).\n2. En una terminal: ollama pull ' + MODELO_SUGERIDO + '\n3. Para usarlo desde esta app web: iniciá Ollama con OLLAMA_ORIGINS=* (si no, el navegador lo bloquea).\n4. Para usarlo desde el celular: iniciá Ollama con OLLAMA_HOST=0.0.0.0 y poné acá la IP de tu compu, ej. http://192.168.1.20:11434 (misma red wifi).'}
            </Text>
          </Card>
          )}

          <Card>
            <Text style={s.titulo}>{porRevisar.length ? `${porRevisar.length} movimiento(s) sin clasificar (últimos 60 días)` : 'No hay movimientos sin clasificar para revisar'}</Text>
            {porRevisar.length > LOTE && <Text style={s.sub}>Se revisan de a {LOTE}; después podés repetir.</Text>}
            <Pressable onPress={revisar} disabled={!porRevisar.length || cargando} style={{ backgroundColor: porRevisar.length && !cargando ? c.accent : c.border, borderRadius: 14, padding: 14, alignItems: 'center', marginTop: 10 }}>
              <Text style={{ color: porRevisar.length && !cargando ? c.sobre : c.muted, fontWeight: '800' }}>{cargando ? `Revisando… ${progreso?.hechos ?? 0}/${progreso?.total ?? ''}` : `Revisar ${Math.min(porRevisar.length, LOTE)}`}</Text>
            </Pressable>
            {aviso && <Text style={{ color: c.aviso, marginTop: 8 }}>{aviso}</Text>}
          </Card>

          <Card>
            <Titulo t="Análisis completo" sub="La IA mira todo junto y marca lo raro: movimientos duplicados, ingresos o gastos que cumplen algo planificado y plata que pasó entre tus cuentas. No cambia nada sola: cada hallazgo lo confirmás o lo descartás, y podés cambiarle el nombre." />
            <Pressable onPress={analizar} disabled={analizando} style={{ backgroundColor: analizando ? c.border : c.accent, borderRadius: 14, padding: 14, alignItems: 'center', marginTop: 4 }}>
              <Text style={{ color: analizando ? c.muted : c.sobre, fontWeight: '800' }}>{analizando ? 'Analizando…' : 'Analizar mis movimientos (últimos 45 días)'}</Text>
            </Pressable>
            {avisoAn && <Text style={{ color: c.aviso, marginTop: 8 }}>{avisoAn}</Text>}
            {esGemini && <Text style={[s.sub, { marginTop: 8 }]}>Se envían a Google los movimientos recientes (concepto, importe, fecha, hora, cuenta) y tus planificados pendientes. Requiere la versión nueva de la función “ia-clasificar”.</Text>}
          </Card>

          {hallazgos.length > 0 && (
            <Card>
              <Titulo t={`Hallazgos (${hallazgos.length})`} />
              {hallazgos.map((h) => {
                const k = claveH(h);
                const Linea = ({ m }: { m: { concepto: string; fecha: string; hora?: string | null; valor: number; moneda: 'ARS' | 'USD' | 'USDT'; cuentaId?: string | null; metodo: string; origen?: string } }) => (
                  <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 6 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.titulo} numberOfLines={1}>{m.concepto}</Text>
                      <Text style={s.sub} numberOfLines={1}>{fechaCorta(m.fecha)}{m.hora ? ` ${m.hora}` : ''} · {cuentas.find((x) => x.id === m.cuentaId)?.nombre ?? m.metodo ?? 'sin cuenta'}{m.origen && m.origen !== 'manual' ? ` · ${m.origen}` : ''}</Text>
                    </View>
                    <Text style={{ color: m.valor > 0 ? c.ingreso : c.gasto, fontWeight: '700' }}>{money(m.valor, m.moneda)}</Text>
                  </View>
                );
                const titulo = h.tipo === 'duplicado' ? '¿Es el mismo movimiento dos veces?' : h.tipo === 'transferencia_propia' ? '¿Plata que pasaste entre tus cuentas?' : '¿Cumple algo que habías planificado?';
                return (
                  <View key={k} style={{ paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.border }}>
                    <Text style={{ color: c.text, fontWeight: '700' }}>{titulo}<Text style={{ color: COLOR[h.confianza], fontSize: 12, fontWeight: '400' }}>  · confianza {h.confianza}</Text></Text>
                    {!!h.motivo && <Text style={[s.sub, { marginTop: 2 }]}>{h.motivo}</Text>}
                    {h.tipo === 'cumple_planificado' ? (
                      <>
                        <Text style={[s.sub, { marginTop: 6 }]}>Planificado: {h.plan.concepto} · {money(h.plan.valor, h.plan.moneda)} · {fechaCorta(h.plan.fecha)}</Text>
                        <Linea m={h.mov} />
                      </>
                    ) : (
                      <>
                        <Linea m={h.a} />
                        <Linea m={h.b} />
                      </>
                    )}
                    {h.tipo !== 'transferencia_propia' && (
                      <View style={{ marginTop: 8 }}>
                        <Text style={s.sub}>{h.tipo === 'duplicado' ? 'Nombre con el que queda' : 'Cómo querés llamar al movimiento'}</Text>
                        <TextInput
                          style={{ backgroundColor: c.card2, color: c.text, borderRadius: 12, padding: 10, fontSize: 15, marginTop: 4 }}
                          placeholder="Nombre" placeholderTextColor={c.muted} value={ediciones[`h|${k}`]?.nombre ?? ''} onChangeText={(x) => editar(`h|${k}`, { nombre: x })}
                        />
                      </View>
                    )}
                    <View style={{ flexDirection: 'row', gap: 18, marginTop: 10 }}>
                      <Pressable onPress={() => aplicarH(h)}><Text style={{ color: c.accent, fontWeight: '700' }}>{h.tipo === 'duplicado' ? 'Unir en uno' : h.tipo === 'transferencia_propia' ? 'Unir en una transferencia' : 'Sí, lo cumplió'}</Text></Pressable>
                      <Pressable onPress={() => descartarH(h)}><Text style={{ color: c.muted }}>{h.tipo === 'duplicado' ? 'No es duplicado' : 'No'}</Text></Pressable>
                    </View>
                  </View>
                );
              })}
            </Card>
          )}

        </>
      )}
      <Tip id="ia-ayuda" emoji="💡">Tocá cualquier movimiento para editarlo por completo, como un gasto normal. Una vez revisado un movimiento no se vuelve a revisar, aunque descartes la sugerencia. Los modelos locales chicos se equivocan más que los grandes: por eso nada se aplica solo. Si va muy lento, usá un modelo más chico; si se equivoca mucho, uno más grande.</Tip>
    </ScrollView>
    {altas > 0 && <BotonFijo titulo={`Aceptar las ${altas} muy seguras`} icono="check" onPress={aplicarAltas} />}
    </View>
  );
}
