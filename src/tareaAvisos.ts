// Lógica de la tarea en segundo plano que procesa avisos de bancos con la app cerrada (inyectada para poder testearla)
export type DepsTarea = {
  esperarDatos: () => Promise<void>; // el store persistido tiene que estar cargado antes de comparar duplicados
  procesar: () => Promise<unknown>;
  quedan: () => number; // avisos que siguen en la cola (llegaron mientras se procesaba)
  hayNube: () => boolean;
  haySesion: () => Promise<boolean>;
  subir: () => Promise<void>;
};

export const correrTareaAvisos = async (d: DepsTarea, maxVueltas = 3): Promise<void> => {
  try {
    await d.esperarDatos();
    for (let i = 0; i < maxVueltas; i++) {
      await d.procesar();
      if (d.quedan() === 0) break;
    }
  } catch { /* la tarea siempre tiene que terminar; lo pendiente se procesa al abrir la app */ }
  try {
    if (d.hayNube() && (await d.haySesion().catch(() => false))) await d.subir();
  } catch { /* se reintenta la próxima vez que se abra la app */ }
};
