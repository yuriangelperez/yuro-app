import { requireOptionalNativeModule } from 'expo';

// Módulo nativo de Android (ver android/). En web, iOS o un APK viejo no existe: todo queda inerte.
type Nativo = {
  tieneAcceso: () => boolean;
  abrirAjustes: () => void;
  setPalabras: (palabras: string[]) => void;
  leer: () => string;
  quitar: (n: number) => void;
  reconectar?: () => void; // no existen en APKs viejos
  estado?: () => string;
  permisoAvisos?: () => boolean;
  pedirPermisoAvisos?: () => Promise<unknown>;
  sinAhorroBateria?: () => boolean;
  pedirSinAhorroBateria?: () => void;
};

const nativo = requireOptionalNativeModule<Nativo>('YuroNotificaciones');

export type NotificacionCruda = { paquete: string; app: string; titulo: string; texto: string; hora: number };

export const disponible = nativo !== null;
export const tieneAcceso = () => nativo?.tieneAcceso() ?? false;
export const abrirAjustes = () => nativo?.abrirAjustes();
export const setPalabras = (p: string[]) => nativo?.setPalabras(p);
export const quitar = (n: number) => nativo?.quitar(n);
export type EstadoServicio = { conectado: number; desconectado: number; vista: number; vistaPaquete: string; vistas: number };
export const reconectar = () => { try { nativo?.reconectar?.(); } catch { /* sin permiso para tocar el componente: no pasa nada */ } };
export const estado = (): EstadoServicio | null => {
  try {
    const t = nativo?.estado?.();
    return t ? (JSON.parse(t) as EstadoServicio) : null;
  } catch {
    return null;
  }
};
// Permiso para las notificaciones propias de Yuro (la pregunta de "¿de qué cuenta vino?")
export const permisoAvisos = () => { try { return nativo?.permisoAvisos?.() ?? false; } catch { return false; } };
export const pedirPermisoAvisos = async () => { try { await nativo?.pedirPermisoAvisos?.(); } catch { /* lo rechazó o no se pudo preguntar */ } return permisoAvisos(); };
// Segundo plano: si Android optimiza la batería de Yuro, puede cortar el lector de avisos
export const sinAhorroBateria = () => { try { return nativo?.sinAhorroBateria?.() ?? false; } catch { return false; } };
export const pedirSinAhorroBateria = () => { try { nativo?.pedirSinAhorroBateria?.(); return !!nativo?.pedirSinAhorroBateria; } catch { return false; } };
export const leer = (): NotificacionCruda[] => {
  try {
    return nativo ? (JSON.parse(nativo.leer()) as NotificacionCruda[]) : [];
  } catch {
    return [];
  }
};
