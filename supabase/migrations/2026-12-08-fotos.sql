-- Foto de perfil de Strava. Se puede ejecutar varias veces.
alter table profiles add column if not exists avatar_url text;
