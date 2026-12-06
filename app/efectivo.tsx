import { Redirect } from 'expo-router';

// Pantalla absorbida por Mis cuentas (efectivo / digital y ajustar saldos); queda para los links viejos.
export default function Efectivo() {
  return <Redirect href="/cuentas" />;
}
