import { createElement, forwardRef } from 'react';
import { StyleSheet } from 'react-native';

// Tope al agrandado de letra del sistema (Android/iOS): con la fuente del teléfono al máximo, la app se rompía
// (textos cortados, botones encimados). Se deja crecer hasta 15% para que siga siendo accesible.
// Además, la letra Inter: en Android fontWeight no elige el peso de una fuente propia, así que cada Text/TextInput
// recibe la familia exacta según su fontWeight (Inter_400Regular … Inter_800ExtraBold).
// Solo Android/iOS (este archivo .native); en web: ver fuente.ts.
// React 19 ignora defaultProps en componentes función, así que se envuelven Text y TextInput de react-native una sola vez al iniciar.
export const MAX_ESCALA_FUENTE = 1.15;

export const FAMILIAS = { 400: 'Inter_400Regular', 500: 'Inter_500Medium', 600: 'Inter_600SemiBold', 700: 'Inter_700Bold', 800: 'Inter_800ExtraBold' } as const;
const familiaDe = (peso: unknown) => {
  const n = peso === 'bold' ? 700 : peso === 'normal' || peso == null ? 400 : Number(peso);
  return n >= 800 ? FAMILIAS[800] : n >= 700 ? FAMILIAS[700] : n >= 600 ? FAMILIAS[600] : n >= 500 ? FAMILIAS[500] : FAMILIAS[400];
};

// Hasta que la letra cargue (o si falla) se usa la del sistema
let conInter = false;
export const usarInter = () => { conInter = true; };

const conFuente = (style: unknown) => {
  if (!conInter) return style;
  const plano = (StyleSheet.flatten(style as never) ?? {}) as { fontWeight?: unknown; fontFamily?: string };
  if (plano.fontFamily) return style; // alguien eligió otra familia a propósito
  return [style, { fontFamily: familiaDe(plano.fontWeight), fontWeight: 'normal' }];
};

type Modulo = { default: React.ComponentType<Record<string, unknown>> & { __tope?: boolean } };
const envolver = (ruta: () => Modulo, nombre: string) => {
  try {
    const mod = ruta();
    const Original = mod.default;
    if (!Original || Original.__tope) return;
    const Envuelto = forwardRef((props: Record<string, unknown>, ref) =>
      createElement(Original, { maxFontSizeMultiplier: MAX_ESCALA_FUENTE, ...props, style: conFuente(props.style), ref })) as unknown as Modulo['default'];
    Envuelto.displayName = nombre;
    Envuelto.__tope = true;
    // TextInput trae estáticos (State, etc.): se copian para no romper a quien los use
    Object.assign(Envuelto, Object.fromEntries(Object.entries(Original).filter(([k]) => !['displayName', '$$typeof', 'render', '__tope'].includes(k))));
    mod.default = Envuelto;
  } catch {
    // si cambia la estructura interna de react-native, se sigue sin tope ni Inter (no rompe nada)
  }
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
envolver(() => require('react-native/Libraries/Text/Text') as Modulo, 'Text');
// eslint-disable-next-line @typescript-eslint/no-require-imports
envolver(() => require('react-native/Libraries/Components/TextInput/TextInput') as Modulo, 'TextInput');
