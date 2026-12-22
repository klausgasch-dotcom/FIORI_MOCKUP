-- Team-Speicher für das Fiori-Mock-up-Launchpad (Supabase / Postgres)
-- Entspricht den Migrationen "flp_team_storage" und "flp_images_select_for_editors".
-- Alle Objekte haben das Präfix flp_ und berühren keine anderen Tabellen des Projekts.

create table if not exists public.flp_editors (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);

create table if not exists public.flp_customers (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  data jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by text
);

create table if not exists public.flp_pages (
  customer_id text not null check (customer_id ~ '^[a-z0-9-]{1,60}$'),
  tile_id text not null check (char_length(tile_id) between 1 and 100),
  html text not null check (char_length(html) <= 2000000),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by text,
  primary key (customer_id, tile_id)
);

create or replace function public.flp_is_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.flp_editors e where e.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

create or replace function public.flp_can_sign_in(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.flp_editors e where e.email = lower(trim(p_email)));
$$;

revoke all on function public.flp_is_editor() from public;
revoke all on function public.flp_can_sign_in(text) from public;
revoke all on function public.flp_is_editor() from anon;
grant execute on function public.flp_is_editor() to authenticated;
grant execute on function public.flp_can_sign_in(text) to anon, authenticated;

create or replace function public.flp_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := auth.jwt() ->> 'email';
  return new;
end;
$$;

drop trigger if exists flp_customers_touch on public.flp_customers;
create trigger flp_customers_touch before insert or update on public.flp_customers for each row execute function public.flp_touch();
drop trigger if exists flp_pages_touch on public.flp_pages;
create trigger flp_pages_touch before insert or update on public.flp_pages for each row execute function public.flp_touch();

alter table public.flp_editors enable row level security;
alter table public.flp_customers enable row level security;
alter table public.flp_pages enable row level security;

-- Lesen: alle. Schreiben: nur freigegebene E-Mail-Adressen.
create policy "flp_customers lesen" on public.flp_customers for select to anon, authenticated using (true);
create policy "flp_customers schreiben" on public.flp_customers for insert to authenticated with check ((select public.flp_is_editor()));
create policy "flp_customers aendern" on public.flp_customers for update to authenticated using ((select public.flp_is_editor())) with check ((select public.flp_is_editor()));
create policy "flp_customers loeschen" on public.flp_customers for delete to authenticated using ((select public.flp_is_editor()));
create policy "flp_pages lesen" on public.flp_pages for select to anon, authenticated using (true);
create policy "flp_pages schreiben" on public.flp_pages for insert to authenticated with check ((select public.flp_is_editor()));
create policy "flp_pages aendern" on public.flp_pages for update to authenticated using ((select public.flp_is_editor())) with check ((select public.flp_is_editor()));
create policy "flp_pages loeschen" on public.flp_pages for delete to authenticated using ((select public.flp_is_editor()));

-- flp_editors hat keine Policies: über die API weder lesbar noch änderbar (Pflege per SQL).
revoke all on public.flp_editors from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('flp-images', 'flp-images', true, 5242880, array['image/png','image/jpeg','image/gif','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "flp-images hochladen" on storage.objects for insert to authenticated with check (bucket_id = 'flp-images' and (select public.flp_is_editor()));
create policy "flp-images auflisten" on storage.objects for select to authenticated using (bucket_id = 'flp-images' and (select public.flp_is_editor()));
create policy "flp-images loeschen" on storage.objects for delete to authenticated using (bucket_id = 'flp-images' and (select public.flp_is_editor()));

-- Team-Verwaltung in der App (Migration "flp_editor_management")
alter table public.flp_editors add column if not exists added_by text;

create or replace function public.flp_list_editors()
returns table (email text, added_at timestamptz, added_by text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.flp_is_editor() then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return query select e.email, e.added_at, e.added_by from public.flp_editors e order by e.email;
end;
$$;

create or replace function public.flp_add_editor(p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare v text := lower(trim(p_email));
begin
  if not public.flp_is_editor() then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v) > 254 then raise exception 'Ungültige E-Mail-Adresse' using errcode = '22023'; end if;
  insert into public.flp_editors(email, added_by) values (v, lower(auth.jwt() ->> 'email')) on conflict (email) do nothing;
end;
$$;

create or replace function public.flp_remove_editor(p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare v text := lower(trim(p_email));
begin
  if not public.flp_is_editor() then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if v = lower(auth.jwt() ->> 'email') then raise exception 'Die eigene Adresse kann nicht entfernt werden' using errcode = '22023'; end if;
  delete from public.flp_editors where email = v;
end;
$$;

revoke all on function public.flp_list_editors() from public, anon;
revoke all on function public.flp_add_editor(text) from public, anon;
revoke all on function public.flp_remove_editor(text) from public, anon;
grant execute on function public.flp_list_editors() to authenticated;
grant execute on function public.flp_add_editor(text) to authenticated;
grant execute on function public.flp_remove_editor(text) to authenticated;
