-- Contador diario de usos de la IA por usuario (hoy: lectura de fotos de tickets, tipo 'ticket') para poner un tope por día.
-- Cada fila es de un usuario (RLS). El usuario solo puede LEER su contador: el único modo de sumarle es la función
-- yuro.consumir_uso_ia, así nadie puede reiniciarse su propio conteo desde la app.
-- Idempotente: se puede pegar de nuevo en el SQL Editor sin romper nada. La app y la función siguen andando si todavía no la corriste (sin tope).

create table if not exists yuro.uso_ia (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dia date not null default (now() at time zone 'America/Argentina/Buenos_Aires')::date,
  tipo text not null check (length(btrim(tipo)) between 1 and 30),
  cantidad integer not null default 0 check (cantidad >= 0),
  primary key (user_id, dia, tipo)
);

alter table yuro.uso_ia enable row level security;
drop policy if exists uso_ia_propios on yuro.uso_ia;
drop policy if exists uso_ia_lectura on yuro.uso_ia;
create policy uso_ia_lectura on yuro.uso_ia for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on yuro.uso_ia from anon;
revoke insert, update, delete on yuro.uso_ia from authenticated;
grant select on yuro.uso_ia to authenticated;
grant all on yuro.uso_ia to service_role;

-- Suma un uso de hoy (día de Argentina) si todavía no se llegó al tope. true = se consumió; false = tope alcanzado o sin sesión.
create or replace function yuro.consumir_uso_ia(p_tipo text, p_tope int)
returns boolean
language plpgsql
security definer
set search_path = yuro, public
as $$
declare
  v_uid uuid := auth.uid();
  v_dia date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_cantidad integer;
begin
  if v_uid is null or p_tipo is null or length(btrim(p_tipo)) = 0 or p_tope is null or p_tope < 1 then
    return false;
  end if;
  -- Una sola sentencia: crea la fila o suma 1 solo si cantidad < tope (atómico ante pedidos simultáneos)
  insert into yuro.uso_ia as u (user_id, dia, tipo, cantidad)
  values (v_uid, v_dia, left(btrim(p_tipo), 30), 1)
  on conflict (user_id, dia, tipo) do update set cantidad = u.cantidad + 1
    where u.cantidad < p_tope
  returning u.cantidad into v_cantidad;
  return v_cantidad is not null;
end;
$$;

revoke all on function yuro.consumir_uso_ia(text, int) from public, anon;
grant execute on function yuro.consumir_uso_ia(text, int) to authenticated;
