-- Cuentas: uuid de la reserva de Mercado Pago ("pote") que representa la cuenta. Mercado Pago no informa el nombre de la reserva,
-- pero cada movimiento trae ese uuid fijo: se guarda acá la primera vez que elegís la reserva en "Revisar mis datos" y de ahí en más
-- mp-api convierte esos movimientos en transferencias solo. Idempotente: se puede pegar más de una vez en el SQL Editor.

alter table yuro.cuentas add column if not exists mp_reserva_id text;

-- Un mismo uuid no puede quedar en dos cuentas del mismo usuario
create unique index if not exists cuentas_mp_reserva_uidx on yuro.cuentas (user_id, mp_reserva_id) where mp_reserva_id is not null;
