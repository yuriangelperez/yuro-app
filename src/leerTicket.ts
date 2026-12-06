import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { supabase } from './supabase';
import { useFinanzas } from './store';
import { aParametrosNuevo, type ListasTicket } from './ticket';
import { hoyYmd } from './util';

// Saca o elige una foto de un ticket/comprobante, la achica y la manda a la función "ia-ticket" (Gemini).
// Devuelve los parámetros para abrir /nuevo precargado, o null si el usuario canceló. Nada se guarda: la confirmación es en /nuevo.
export type OrigenFoto = 'galeria' | 'camara';
export type CuentaFoto = { nombre: string; tipo: string };

const MAX_BASE64 = 2_400_000; // la función rechaza más de ~2,5 MB

// Achica (máx. 1600 px de ancho) y comprime a JPEG; si todavía pesa mucho, una segunda pasada más chica
async function prepararImagen(uri: string, ancho: number): Promise<string> {
  for (const [lado, calidad] of [[1600, 0.7], [1000, 0.55]] as const) {
    const acciones = ancho > lado ? [{ resize: { width: lado } }] : [];
    const r = await manipulateAsync(uri, acciones, { compress: calidad, format: SaveFormat.JPEG, base64: true });
    if (r.base64 && r.base64.length <= MAX_BASE64) return r.base64;
  }
  throw new Error('No pude leer la foto: es demasiado pesada. Probá con una captura más chica.');
}

export async function leerTicket(origen: OrigenFoto, cuentas: CuentaFoto[], categorias: string[]) {
  const { nubeUid, modoLocal, url } = useFinanzas.getState();
  if (!nubeUid) {
    throw new Error(url && !modoLocal ? 'Leer fotos con IA necesita tu cuenta de Yuro en la nube: iniciá sesión (no funciona con la hoja de Google).' : modoLocal ? 'Leer fotos con IA necesita tu cuenta de Yuro en la nube: iniciá sesión para usarlo.' : 'Necesitás iniciar sesión para usar esto');
  }

  // La galería usa el selector del sistema (no pide permiso); la cámara sí
  if (origen === 'camara') {
    const permiso = await ImagePicker.requestCameraPermissionsAsync();
    if (!permiso.granted) throw new Error('Para sacar la foto Yuro necesita permiso de la cámara. Podés darlo desde los ajustes del teléfono.');
  }
  const opciones: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: false, quality: 0.8 };
  const res = origen === 'camara' ? await ImagePicker.launchCameraAsync(opciones) : await ImagePicker.launchImageLibraryAsync({ ...opciones, allowsMultipleSelection: false });
  if (res.canceled || !res.assets?.[0]) return null;
  const foto = res.assets[0];

  let imagen: string;
  try {
    imagen = await prepararImagen(foto.uri, foto.width);
  } catch (e) {
    throw e instanceof Error && e.message.startsWith('No pude') ? e : new Error('No pude leer la foto: no se pudo procesar la imagen.');
  }

  const hoy = hoyYmd();
  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; datos?: unknown; error?: string }>('ia-ticket', { body: { imagen, categorias, cuentas, hoy } });
  if (error) throw new Error('No pude leer la foto: no se pudo llamar a la función de IA. ¿Tenés internet? Si sigue pasando, puede que falte desplegar "ia-ticket".');
  if (data?.error) throw new Error(data.error);
  const listas: ListasTicket = { categorias, cuentas: cuentas.map((c) => c.nombre) };
  const params = aParametrosNuevo(data?.datos, hoy, listas);
  if (!params) throw new Error('No pude leer la foto: no encontré el monto. Probá con una más clara.');
  return params;
}
