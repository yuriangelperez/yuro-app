import { useMemo } from 'react';
import { calcularCuotas } from './cuotas';
import type { NombreIcono } from './iconos';
import { convertir, saldosAl, saldosPorCuenta, useAgenda, useConversor, useFinanzas, useMovimientosMes, useReservas, useResumenDeudas } from './store';
import { c } from './theme';
import { hoyYmd } from './util';

// "Resumen de tu plata": un dato por tema (dinero total, efectivo, reservas, cuotas, deudas, por pagar, fijos y presupuesto),
// en la moneda de vista. Lo usan la pantalla /plata y la tarjeta opcional del Inicio (oculta por defecto).
// extra: un segundo monto para el subtítulo (digital, lo que falta de cuotas, lo que te deben, el tope); lo formatea subPlata.
export type DatoPlata = { id: string; icono: NombreIcono; color: string; t: string; valor: number | null; sub: string; ruta: string; rojo?: boolean; extra?: number | null };

export const useResumenPlata = (): DatoPlata[] => {
  const { porAnio, saldosIniciales, ahorrosIniciales, cuentas, recurrentes, presupuestos } = useFinanzas();
  const { mes, movimientos } = useMovimientosMes();
  const { vista, cot, conv, puede } = useConversor();
  const reservas = useReservas();
  const deudas = useResumenDeudas().filter((r) => r.deuda.activa && !r.saldada);
  const agenda = useAgenda();
  return useMemo(() => {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    // Dinero total: lo que tenés de cada moneda, convertido (las monedas sin cotización no se suman)
    const saldos = saldosAl(porAnio, saldosIniciales, ahorrosIniciales, mes);
    const total = r2(saldos.filter((x) => puede(x.moneda)).reduce((a, x) => a + conv(x.total, x.moneda), 0));
    // Efectivo y digital: la moneda habitual de cada cuenta activa
    const porCuenta = saldosPorCuenta(porAnio, cuentas);
    let efectivo = 0, digital = 0;
    for (const x of cuentas.filter((q) => q.activa && puede(q.moneda))) {
      const v = conv(porCuenta.get(x.id)?.[x.moneda] ?? 0, x.moneda);
      if (x.tipo === 'cash') efectivo += v; else digital += v;
    }
    const reservado = r2(reservas.filter((e) => puede(e.reserva.moneda)).reduce((a, e) => a + conv(Math.max(e.queda, 0), e.reserva.moneda), 0));
    const cuotas = calcularCuotas(Object.values(porAnio).flat(), mes);
    const cuotasMes = r2([...cuotas.delMes, ...cuotas.porCargar].filter((p) => puede(p.moneda)).reduce((t, p) => t + conv(p.cuota, p.moneda), 0));
    const cuotasFalta = r2(cuotas.activas.filter((p) => puede(p.moneda)).reduce((t, p) => t + conv(p.deuda, p.moneda), 0));
    const suma = (dir: 'debo' | 'me_deben') => r2(deudas.filter((x) => x.deuda.direccion === dir && puede(x.deuda.moneda)).reduce((a, x) => a + conv(x.pendiente, x.deuda.moneda), 0));
    const pendientes = agenda.filter((i) => i.estado === 'pendiente');
    const porPagar = r2(-pendientes.filter((i) => i.valor < 0 && puede(i.moneda)).reduce((a, i) => a + conv(i.valor, i.moneda), 0));
    const cumplidos = agenda.filter((i) => i.estado === 'cumplido').length;
    const fijos = recurrentes.filter((x) => x.activo);
    const fijosMes = r2(fijos.filter((x) => (x.frecuencia ?? 'mensual') === 'mensual' && x.tipo === 'Egreso' && puede(x.moneda)).reduce((a, x) => a + conv(Math.abs(x.valor), x.moneda), 0));
    // Presupuesto: lo que queda de los topes (gastado del mes hasta hoy, por categoría)
    const gastado: Record<string, number> = {};
    for (const m of movimientos) if (m.tipo === 'Egreso' && m.fecha <= hoyYmd() && puede(m.moneda)) gastado[m.categoria] = (gastado[m.categoria] ?? 0) - conv(m.valor, m.moneda);
    const topes = Object.entries(presupuestos).map(([cat, p]) => ({ tope: convertir(p.monto, p.moneda, vista, cot), g: gastado[cat] ?? 0 })).filter((p): p is { tope: number; g: number } => p.tope !== null && p.tope > 0);
    const tope = r2(topes.reduce((a, p) => a + p.tope, 0)), usado = r2(topes.reduce((a, p) => a + p.g, 0));
    const datos: Omit<DatoPlata, 'extra'>[] = [
      { id: 'total', icono: 'moneda', color: c.ahorro, t: 'Dinero total', valor: total, sub: 'En todas tus monedas', ruta: '/saldos', rojo: total < 0 },
      { id: 'efectivo', icono: 'billete', color: c.ingreso, t: 'Efectivo', valor: r2(efectivo), sub: '', ruta: '/efectivo' },
      { id: 'reservas', icono: 'carpeta', color: c.reserva, t: 'Reservas', valor: reservado, sub: reservas.length ? `${reservas.length} ${reservas.length === 1 ? 'reserva' : 'reservas'}` : 'Separá plata para algo', ruta: '/reservas' },
      { id: 'cuotas', icono: 'cuota', color: c.aviso, t: 'Cuotas del mes', valor: cuotasMes, sub: 'Sin cuotas', ruta: '/cuotas' },
      { id: 'debo', icono: 'usuario', color: c.deuda, t: 'Debés', valor: suma('debo'), sub: '', ruta: '/deudas' },
      { id: 'porpagar', icono: 'calendario', color: c.transferencia, t: 'Por pagar este mes', valor: porPagar, sub: agenda.length ? `${cumplidos} de ${agenda.length} cumplidos` : 'Sin planificados', ruta: '/planificados' },
      { id: 'fijos', icono: 'repetir', color: c.ingreso, t: 'Fijos por mes', valor: fijosMes, sub: fijos.length ? `${fijos.length} recurrentes` : 'Cargá tus fijos', ruta: '/recurrentes' },
      { id: 'presupuesto', icono: 'objetivo', color: c.accent, t: 'Presupuesto que queda', valor: topes.length ? r2(tope - usado) : null, sub: 'Poné tus topes', ruta: '/presupuestos', rojo: topes.length > 0 && usado > tope },
    ];
    return datos.map((d): DatoPlata => ({
      ...d,
      extra: d.id === 'efectivo' ? r2(digital) : d.id === 'cuotas' && cuotas.planes.length ? cuotasFalta : d.id === 'debo' ? suma('me_deben') : d.id === 'presupuesto' && topes.length ? tope : null,
    }));
  }, [porAnio, saldosIniciales, ahorrosIniciales, cuentas, recurrentes, presupuestos, mes, movimientos, vista, cot, reservas, deudas, agenda]); // eslint-disable-line react-hooks/exhaustive-deps
};

// Subtítulo final de cada dato, con el segundo monto ya formateado por quien lo muestra.
export const subPlata = (d: DatoPlata, ver: (n: number) => string) => {
  if (d.extra == null) return d.sub;
  if (d.id === 'efectivo') return `Digital ${ver(d.extra)}`;
  if (d.id === 'cuotas') return `Te faltan ${ver(d.extra)}`;
  if (d.id === 'debo') return `Te deben ${ver(d.extra)}`;
  if (d.id === 'presupuesto') return `de ${ver(d.extra)} de tope`;
  return d.sub;
};
