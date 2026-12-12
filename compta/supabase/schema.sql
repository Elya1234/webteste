-- Compta Facile : comptes utilisateurs et synchronisation.
-- À exécuter une fois : Supabase → SQL Editor → coller ce fichier → Run.
-- Sécurité : chaque utilisateur ne peut lire et modifier QUE ses propres données (Row Level Security).

create table if not exists public.compta_espaces (
  user_id    uuid primary key references auth.users on delete cascade,
  data       jsonb not null,
  version    integer not null default 1,
  appareil   text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.compta_espaces enable row level security;

drop policy if exists "lecture de ses données" on public.compta_espaces;
create policy "lecture de ses données" on public.compta_espaces
  for select using (auth.uid() = user_id);
drop policy if exists "création de ses données" on public.compta_espaces;
create policy "création de ses données" on public.compta_espaces
  for insert with check (auth.uid() = user_id);
drop policy if exists "modification de ses données" on public.compta_espaces;
create policy "modification de ses données" on public.compta_espaces
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "suppression de ses données" on public.compta_espaces;
create policy "suppression de ses données" on public.compta_espaces
  for delete using (auth.uid() = user_id);

-- Enregistrement sûr : refuse d'écraser une version plus récente venue d'un autre appareil.
-- Renvoie la nouvelle version, ou -1 en cas de conflit.
create or replace function public.compta_enregistrer(p_data jsonb, p_version integer, p_appareil text default '')
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare v integer;
begin
  update public.compta_espaces
     set data = p_data, version = version + 1, appareil = coalesce(p_appareil, ''), updated_at = now()
   where user_id = auth.uid() and version = p_version
  returning version into v;
  if found then return v; end if;
  if exists (select 1 from public.compta_espaces where user_id = auth.uid()) then return -1; end if;
  insert into public.compta_espaces (user_id, data, version, appareil) values (auth.uid(), p_data, 1, coalesce(p_appareil, ''));
  return 1;
end;
$$;

grant execute on function public.compta_enregistrer(jsonb, integer, text) to authenticated;
