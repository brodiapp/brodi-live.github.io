-- Ánimos (cheers): contador por actividad y total por corredor. Se puede ejecutar varias veces.
-- El contenido de cada mensaje sigue cifrado; solo el tipo ('cheer' o 'msg') va en claro para poder contar.
alter table cheers add column if not exists k text;

-- Ánimos de varias actividades (solo las que quien pregunta puede ver) y si él ya ha animado.
create or replace function cheer_counts(eids uuid[])
returns table(entry_id uuid, n bigint, mine boolean)
language sql stable security definer set search_path = public as $$
  select c.entry_id, count(*), bool_or(c.from_id = auth.uid())
  from cheers c join entries e on e.id = c.entry_id
  where c.entry_id = any(eids) and c.k = 'cheer' and can_view(e)
  group by c.entry_id
$$;
grant execute on function cheer_counts(uuid[]) to anon, authenticated;

-- Total de ánimos recibidos por quien pregunta, en todas sus actividades.
create or replace function my_cheers()
returns bigint
language sql stable security definer set search_path = public as $$
  select count(*) from cheers c join entries e on e.id = c.entry_id
  where e.runner_id = auth.uid() and c.k = 'cheer'
$$;
grant execute on function my_cheers() to anon, authenticated;
