-- Brodi · base de datos
-- Instalación desde cero. El proyecto en producción YA tiene estas tablas: no hace falta volver a ejecutar nada.
-- Las líneas de borrado están comentadas a propósito: descoméntalas solo para reinstalar en un proyecto vacío,
-- porque eliminan todos los datos, incluido el catálogo de carreras.
-- drop table if exists cheers, pings, follows, entries, strava_links, strava_pending, profiles, races cascade;
-- drop function if exists can_view cascade;
-- drop function if exists lookup_code cascade;
-- drop function if exists hide_finished cascade;
-- drop type if exists visibility cascade;

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default '',
  pubkey jsonb,
  strava_id bigint,
  updated_at timestamptz default now()
);

create table strava_links (
  user_id uuid primary key references auth.users on delete cascade,
  athlete_id bigint not null,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null
);

create table strava_pending (
  state text primary key,
  athlete jsonb not null,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  created_at timestamptz default now()
);

create type visibility as enum ('friends','link','public');

create table entries (
  id uuid primary key default gen_random_uuid(),
  runner_id uuid not null references auth.users on delete cascade,
  race_id text not null,
  visibility visibility not null default 'friends',
  code_hash text not null,
  open_key text,
  link_key jsonb,
  state text not null default 'pre',
  goal_s int,
  strategy text,
  started_at timestamptz,
  updated_at timestamptz default now(),
  unique (runner_id, race_id)
);
create index on entries (code_hash);

create table pings (
  entry_id uuid references entries on delete cascade,
  seq int not null,
  t_s real not null,
  box jsonb not null,
  primary key (entry_id, seq)
);

create table follows (
  follower_id uuid references auth.users on delete cascade,
  runner_id uuid references auth.users on delete cascade,
  status text not null default 'pending',
  wrapped_key jsonb,
  created_at timestamptz default now(),
  primary key (follower_id, runner_id)
);

create table cheers (
  id bigserial primary key,
  from_id uuid references auth.users on delete cascade,
  entry_id uuid references entries on delete cascade,
  box jsonb not null,
  created_at timestamptz default now()
);

alter table profiles enable row level security;
alter table strava_links enable row level security;
alter table strava_pending enable row level security;
alter table entries enable row level security;
alter table pings enable row level security;
alter table follows enable row level security;
alter table cheers enable row level security;

create function can_view(e entries) returns boolean
language sql stable security definer set search_path = public as $$
  select e.runner_id = auth.uid()
      or (e.state <> 'hidden' and (
           e.visibility in ('public','link')
        or exists (select 1 from follows f where f.runner_id = e.runner_id
                   and f.follower_id = auth.uid() and f.status = 'accepted')))
$$;

create function lookup_code(h text)
returns table (entry_id uuid, runner_id uuid, race_id text, visibility visibility, display_name text)
language sql stable security definer set search_path = public as $$
  select e.id, e.runner_id, e.race_id, e.visibility, p.display_name
  from entries e left join profiles p on p.id = e.runner_id
  where e.code_hash = h
$$;
grant execute on function lookup_code(text) to anon, authenticated;

create policy "perfiles visibles" on profiles for select using (true);
create policy "crear mi perfil" on profiles for insert with check (id = auth.uid());
create policy "editar mi perfil" on profiles for update using (id = auth.uid());

create policy "ver entrada" on entries for select using (can_view(entries));
create policy "crear mi entrada" on entries for insert with check (runner_id = auth.uid());
create policy "editar mi entrada" on entries for update using (runner_id = auth.uid());
create policy "borrar mi entrada" on entries for delete using (runner_id = auth.uid());

create policy "ver puntos" on pings for select
  using (exists (select 1 from entries e where e.id = pings.entry_id and can_view(e)));
create policy "subir mis puntos" on pings for insert
  with check (exists (select 1 from entries e where e.id = pings.entry_id and e.runner_id = auth.uid()));
create policy "reescribir mis puntos" on pings for update
  using (exists (select 1 from entries e where e.id = pings.entry_id and e.runner_id = auth.uid()));
create policy "borrar mis puntos" on pings for delete
  using (exists (select 1 from entries e where e.id = pings.entry_id and e.runner_id = auth.uid()));

create policy "ver mis follows" on follows for select using (follower_id = auth.uid() or runner_id = auth.uid());
create policy "pedir acceso" on follows for insert
  with check (follower_id = auth.uid() and status = 'pending' and wrapped_key is null);
create policy "aprobar" on follows for update using (runner_id = auth.uid());
create policy "quitar" on follows for delete using (follower_id = auth.uid() or runner_id = auth.uid());

create policy "animar" on cheers for insert
  with check (from_id = auth.uid() and exists (select 1 from entries e where e.id = cheers.entry_id and can_view(e)));
create policy "leer mis animos" on cheers for select
  using (exists (select 1 from entries e where e.id = cheers.entry_id and e.runner_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- v2 · Catálogo de carreras
-- Reconstruido a partir de la tabla ya creada en el proyecto (8 dic 2026).
-- Es idempotente: si la tabla existe no cambia nada.
-- ---------------------------------------------------------------------------
create table if not exists races (
  id text primary key,
  name text not null,
  city text default '',
  country text default '',
  kind text not null default 'other',          -- marathon | half | 10k | ultra | other
  dist_m integer not null,
  date date,
  search text not null default '',             -- nombre + ciudad en minúsculas y sin acentos
  poly text not null,                          -- trazado en formato polyline (precisión 5)
  meta jsonb not null default '{}'::jsonb,     -- cajones, avituallamientos, puntos de interés
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists races_search_idx on races (search);
alter table races enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'races' and policyname = 'races_read') then
    create policy races_read on races for select using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'races' and policyname = 'races_insert') then
    create policy races_insert on races for insert with check (created_by = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'races' and policyname = 'races_update') then
    create policy races_update on races for update using (created_by = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'races' and policyname = 'races_delete') then
    create policy races_delete on races for delete using (created_by = auth.uid());
  end if;
end $$;

-- v3 · Foto de perfil de Strava
alter table profiles add column if not exists avatar_url text;
