-- Mercado Pago: (1) sincronización diaria sin la app abierta y (2) diagnóstico de las filas de reservas del reporte.
-- Idempotente: se puede pegar más de una vez en el SQL Editor.
--
-- ANTES de pegar la parte del cron (no escribas valores reales en este archivo):
--  1. Database > Extensions: habilitá pg_cron y pg_net.
--  2. Generá un texto largo al azar (24+ caracteres) y guardalo como secreto de la función:  supabase secrets set CRON_SECRET=<el texto>
--  3. Guardá en Vault (SQL Editor) el mismo texto, la URL de la función y la anon key (la clave JWT "anon" de Settings > API):
--       select vault.create_secret('<el texto>', 'yuro_cron_secret');
--       select vault.create_secret('https://<proyecto>.supabase.co/functions/v1/mp-api', 'yuro_mp_url');
--       select vault.create_secret('<anon key>', 'yuro_anon_key');
--  4. Desplegá mp-api (supabase functions deploy mp-api) y recién ahí pegá este archivo.
-- Sin el secreto correcto la función responde 401 y no sincroniza nada.

-- ───────── Diagnóstico de reservas ─────────
-- Filas "reserve_for…" del reporte que todavía no se importan: la fila completa del CSV y el detalle de la operación consultado por su id.
-- Sirve para ver el formato real (¿trae el nombre de la reserva?) antes de convertirlas en transferencias. Solo lectura para el usuario.
create table if not exists yuro.mp_diagnostico (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  source_id text not null default '',
  record_type text not null default '',
  description text not null default '',
  fecha date,
  importe numeric(18,2) not null default 0,
  fila jsonb not null default '{}'::jsonb,
  detalle jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, source_id, description, importe)
);

alter table yuro.mp_diagnostico enable row level security;
drop policy if exists mp_diagnostico_propias on yuro.mp_diagnostico;
create policy mp_diagnostico_propias on yuro.mp_diagnostico for select to authenticated using (user_id = (select auth.uid()));

grant select on yuro.mp_diagnostico to authenticated;
grant all on yuro.mp_diagnostico to service_role;
revoke all on yuro.mp_diagnostico from anon;

-- ───────── Sincronización diaria ─────────
-- Dos pasadas seguidas cada madrugada (hora argentina = UTC-3): la primera importa lo listo y pide un reporte nuevo;
-- la segunda, 20 minutos después, descarga ese reporte (Mercado Pago lo arma con demora).
create or replace function yuro.mp_sincronizar_todos() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'yuro_mp_url');
  v_anon text := (select decrypted_secret from vault.decrypted_secrets where name = 'yuro_anon_key');
  v_secreto text := (select decrypted_secret from vault.decrypted_secrets where name = 'yuro_cron_secret');
begin
  if v_url is null or v_anon is null or v_secreto is null then
    raise warning 'mp_sincronizar_todos: faltan yuro_mp_url, yuro_anon_key o yuro_cron_secret en Vault';
    return;
  end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_anon, 'x-cron-secret', v_secreto),
    body := jsonb_build_object('accion', 'sincronizar-todos'),
    timeout_milliseconds := 120000
  );
end;
$$;

revoke all on function yuro.mp_sincronizar_todos() from public, anon, authenticated;

-- cron.schedule con el mismo nombre reemplaza el trabajo anterior (idempotente)
select cron.schedule('yuro-mp-diario', '0 9 * * *', 'select yuro.mp_sincronizar_todos()');          -- 06:00 en Argentina
select cron.schedule('yuro-mp-diario-2', '20 9 * * *', 'select yuro.mp_sincronizar_todos()');       -- 06:20: levanta el reporte pedido
