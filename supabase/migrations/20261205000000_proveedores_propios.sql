-- Bancos y billeteras que agrega cada usuario con "Otro" (ej. YoY), además del catálogo común yuro.proveedores.
-- Cada fila es de un usuario (RLS). La cuenta se reconoce por el nombre; leer_avisos = también se leen sus notificaciones.
-- Idempotente: se puede pegar de nuevo en el SQL Editor sin romper nada. La app sigue andando si todavía no la corriste.

create table if not exists yuro.proveedores_propios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  tipo text not null default 'wallet' check (tipo in ('bank','wallet','cash','payment','exchange','savings','investment')),
  color text not null default '#ff8a5c' check (color ~ '^#[0-9a-fA-F]{6}$'),
  leer_avisos boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Un mismo nombre una sola vez por usuario (sin importar mayúsculas)
create unique index if not exists proveedores_propios_nombre_idx on yuro.proveedores_propios (user_id, lower(nombre));

drop trigger if exists proveedores_propios_updated on yuro.proveedores_propios;
create trigger proveedores_propios_updated before update on yuro.proveedores_propios
  for each row execute function yuro.set_updated_at();

alter table yuro.proveedores_propios enable row level security;
drop policy if exists proveedores_propios_propios on yuro.proveedores_propios;
create policy proveedores_propios_propios on yuro.proveedores_propios for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on yuro.proveedores_propios to authenticated;
grant all on yuro.proveedores_propios to service_role;
revoke all on yuro.proveedores_propios from anon;
