// Texto original del aviso del banco que originó un movimiento, guardado por id del movimiento (solo en el teléfono).
export type AvisoTexto = { t: number; app: string; texto: string };
export type MapaAvisos = Record<string, AvisoTexto>;

const MAX_TEXTO = 600;

export const agregarAviso = (mapa: MapaAvisos, movId: string, aviso: AvisoTexto): MapaAvisos => ({ ...mapa, [movId]: { ...aviso, texto: aviso.texto.slice(0, MAX_TEXTO) } });

// El aviso pasa al movimiento que sobrevive; si ese ya tenía uno propio, se queda el suyo
export const moverAvisoEn = (mapa: MapaAvisos, de: string, a: string): MapaAvisos => {
  if (de === a || !mapa[de]) return mapa;
  const { [de]: aviso, ...resto } = mapa;
  return { ...resto, [a]: resto[a] ?? aviso };
};

// Se conservan los más nuevos
export const recortarAvisos = (mapa: MapaAvisos, max = 500): MapaAvisos =>
  Object.fromEntries(Object.entries(mapa).sort((x, y) => y[1].t - x[1].t).slice(0, max));
