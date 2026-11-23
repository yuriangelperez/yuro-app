-- Planificados: cuotas (una cuota que se espera pagar, ej. la 3 de 12) y el tipo Ahorro, que la app ya usaba
-- pero la base rechazaba. Idempotente: se puede pegar más de una vez en el SQL Editor.

alter table yuro.planificados add column if not exists cuotas_cumplidas integer check (cuotas_cumplidas is null or cuotas_cumplidas >= 0);
alter table yuro.planificados add column if not exists cuotas_totales integer check (cuotas_totales is null or cuotas_totales >= 1);

alter table yuro.planificados drop constraint if exists planificados_tipo_check;
alter table yuro.planificados add constraint planificados_tipo_check check (tipo in ('Ingreso','Egreso','Ahorro'));
