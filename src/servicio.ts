import type { EstadoServicio } from '../modules/yuro-notificaciones';

// ¿Android conectó de verdad el servicio? (el permiso puede estar dado y el servicio sin enlazar)
// "vivo" sale de memoria del servicio: si Android lo mató sin avisar, las marcas guardadas siguen diciendo "conectado" pero vivo es false.
export const servicioConectado = (e: EstadoServicio | null) => !e || (e.vivo !== false && e.conectado > 0 && e.conectado >= e.desconectado); // APK viejo sin datos: se asume que sí
