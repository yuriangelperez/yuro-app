import { Asset } from 'expo-asset';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold } from '@expo-google-fonts/inter';

// Web: la letra no se agranda con la configuración del sistema, no hay nada que topear (la versión de Android/iOS está en fuente.native.ts).
// La letra Inter: en el navegador fontWeight sí elige el peso, así que se declara una sola familia "Inter" con sus 5 pesos
// y se aplica a todo el texto (react-native-web pone la del sistema con una clase; por eso el !important).
export const MAX_ESCALA_FUENTE = 1.15;

export const FAMILIAS = { 400: 'Inter_400Regular', 500: 'Inter_500Medium', 600: 'Inter_600SemiBold', 700: 'Inter_700Bold', 800: 'Inter_800ExtraBold' } as const;

const ARCHIVOS: [number, number][] = [[400, Inter_400Regular], [500, Inter_500Medium], [600, Inter_600SemiBold], [700, Inter_700Bold], [800, Inter_800ExtraBold]];

type Doc = { getElementById: (id: string) => unknown; createElement: (t: string) => { id: string; textContent: string }; head: { appendChild: (n: unknown) => void } };

export const usarInter = () => {
  const document = (globalThis as { document?: Doc }).document; // el tsconfig no trae los tipos del navegador
  if (!document || document.getElementById('yuro-inter')) return;
  const caras = ARCHIVOS.map(([peso, mod]) => `@font-face{font-family:'Inter';font-weight:${peso};font-style:normal;font-display:swap;src:url('${Asset.fromModule(mod).uri}') format('truetype');}`).join('');
  const css = document.createElement('style');
  css.id = 'yuro-inter';
  css.textContent = `${caras}body *:not(svg):not(svg *),input,textarea{font-family:'Inter',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif !important;}`;
  document.head.appendChild(css);
};
