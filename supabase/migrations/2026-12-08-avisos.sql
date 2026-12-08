-- Avisos (web push) a quien sigue a un corredor. Se puede ejecutar varias veces.
-- Privacidad: el servidor solo sabe quién quiere avisos de quién; el contenido de la carrera sigue cifrado.

-- Suscripciones de cada dispositivo (una fila por navegador/móvil).
create table if not exists push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz default now()
);
alter table push_subs enable row level security;
drop policy if exists "mis dispositivos" on push_subs;
create policy "mis dispositivos" on push_subs for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- A quién quiero seguir con avisos.
create table if not exists push_watch (
  user_id uuid not null references auth.users on delete cascade,
  runner_id uuid not null references auth.users on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, runner_id)
);
alter table push_watch enable row level security;
drop policy if exists "mis avisos" on push_watch;
create policy "mis avisos" on push_watch for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Claves propias del servidor (VAPID). Solo la función con service role las lee: sin políticas = nadie más.
create table if not exists app_keys (
  name text primary key,
  value jsonb not null
);
alter table app_keys enable row level security;

-- Último aviso enviado por corredor y tipo, para no repetir.
create table if not exists push_log (
  runner_id uuid not null,
  kind text not null,
  at timestamptz default now(),
  primary key (runner_id, kind)
);
alter table push_log enable row level security;
