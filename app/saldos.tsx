import { Redirect } from 'expo-router';

// Pantalla absorbida por Mis cuentas (sección "Por moneda"); queda para los links viejos.
export default function Saldos() {
  return <Redirect href="/cuentas?ver=moneda" />;
}
