import { Redirect } from 'expo-router';

// Lugar del botón "+" central de la barra: si alguien llega a esta ruta, se abre el alta de movimiento.
export default function Agregar() {
  return <Redirect href="/nuevo" />;
}
