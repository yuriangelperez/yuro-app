// Registra la tarea Headless JS "YuroAvisos": el servicio de Android la despierta cuando llega un aviso de un banco
// con la app cerrada. El texto del aviso no sale del teléfono: solo se sincroniza el movimiento resultante, como siempre.
import { AppRegistry, Platform } from 'react-native';
import { leer } from '../modules/yuro-notificaciones';
import { procesarNotificaciones } from './notificaciones';
import { useFinanzas } from './store';
import { supabase } from './supabase';
import { correrTareaAvisos } from './tareaAvisos';

if (Platform.OS === 'android') {
  AppRegistry.registerHeadlessTask('YuroAvisos', () => () => correrTareaAvisos({
    esperarDatos: () => new Promise<void>((ok) => {
      if (useFinanzas.persist.hasHydrated()) return ok();
      const baja = useFinanzas.persist.onFinishHydration(() => { baja(); ok(); });
    }),
    procesar: procesarNotificaciones,
    quedan: () => leer().length,
    hayNube: () => !!useFinanzas.getState().nubeUid,
    haySesion: async () => !!(await supabase.auth.getSession()).data.session,
    subir: () => useFinanzas.getState().sincronizar(),
  }));
}
