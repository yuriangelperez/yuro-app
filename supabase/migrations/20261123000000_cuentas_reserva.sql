-- Cuentas: marca explícita "es una reserva" (ej. las reservas de Mercado Pago copiadas como cuentas aparte), en vez de depender
-- de que el nombre diga "Reserva". Idempotente: se puede pegar más de una vez en el SQL Editor.
-- Queda sin default a propósito: una cuenta sin marcar (null, ej. las que crea la base sola desde el "método") se decide por el nombre.

alter table yuro.cuentas add column if not exists es_reserva boolean;

-- Las que hoy se reconocen por el nombre quedan marcadas; el resto, desmarcadas. Solo toca las que todavía no tienen valor.
update yuro.cuentas set es_reserva = (nombre ilike '%reserva%') where es_reserva is null;
