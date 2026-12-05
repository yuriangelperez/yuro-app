import { ScrollView, View } from 'react-native';
import { c } from '../../src/theme';
import { centrado, Encabezado, MenuGrupo, MenuItem } from '../../src/ui';

// Pestaña "Más": todas las funciones de Yuro agrupadas (los ajustes van aparte, en Ajustes).
export default function Mas() {
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <Encabezado titulo="Más" sub="Todo Yuro a un toque" />
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 120, ...centrado(680) }}>
      <MenuGrupo titulo="Plata">
        <MenuItem emoji="billetera" color={c.ahorro} titulo="Resumen de tu plata" sub="Un dato por tema, en una sola vista" ruta="/plata" />
        <MenuItem emoji="banco" color={c.transferencia} titulo="Cuentas" sub="Bancos, billeteras y efectivo" ruta="/cuentas" />
        <MenuItem emoji="carpeta" color={c.reserva} titulo="Reservas" sub="Plata apartada para un fin" ruta="/reservas" />
        <MenuItem emoji="moneda" color={c.ahorro} titulo="Saldos" sub="Con cuánto empezaste el año" ruta="/saldos" />
        <MenuItem emoji="billete" color={c.ingreso} titulo="Efectivo y digital" sub="Cuánto tenés en cada lugar" ruta="/efectivo" />
        <MenuItem emoji="tendencia" color={c.ingreso} titulo="Patrimonio" sub="Cómo evoluciona todo lo que tenés" ruta="/patrimonio" ultimo />
      </MenuGrupo>
      <MenuGrupo titulo="Planificación">
        <MenuItem emoji="calendario" color={c.transferencia} titulo="Planificados" sub="Pagos y cobros que van a llegar" ruta="/planificados" />
        <MenuItem emoji="repetir" color={c.ingreso} titulo="Recurrentes" sub="Sueldo, alquiler y suscripciones" ruta="/recurrentes" />
        <MenuItem emoji="objetivo" color={c.accent} titulo="Presupuestos" sub="Un tope mensual por categoría" ruta="/presupuestos" />
        <MenuItem emoji="cuota" color={c.aviso} titulo="Cuotas" sub="Cuánto te falta pagar" ruta="/cuotas" ultimo />
      </MenuGrupo>
      <MenuGrupo titulo="Deudas y ahorro">
        <MenuItem emoji="usuario" color={c.deuda} titulo="Deudas" sub="Lo que debés y lo que te deben" ruta="/deudas" />
        <MenuItem emoji="ahorro" color={c.ahorro} titulo="Ahorros" sub="Cuánto ahorraste y tu meta" ruta="/ahorros" ultimo />
      </MenuGrupo>
      <MenuGrupo titulo="Herramientas">
        <MenuItem emoji="chispa" color={c.ia} titulo="Sugerencias de la IA" sub="Categorías para lo que no se clasificó" ruta="/ia" />
        <MenuItem emoji="filtro" color={c.ia} titulo="Reglas automáticas" sub="Si dice “sube”, categoría Transporte" ruta="/reglas" />
        <MenuItem emoji="pulso" color={c.aviso} titulo="Revisar mis datos" sub="Encontrá errores de carga" ruta="/revisar" />
        <MenuItem emoji="bajar" color={c.transferencia} titulo="Importar extracto" sub="Excel o CSV de tu banco" ruta="/importar" />
        <MenuItem emoji="calculadora" color={c.muted} titulo="Calculadora" sub="Cuentas rápidas a un movimiento" ruta="/calculadora" ultimo />
      </MenuGrupo>
      <MenuGrupo titulo="Yuro">
        <MenuItem emoji="ajustes" color={c.muted} titulo="Ajustes" sub="Cuenta, conexiones, monedas, PIN y tus datos" ruta="/ajustes" ultimo />
      </MenuGrupo>
    </ScrollView>
    </View>
  );
}
