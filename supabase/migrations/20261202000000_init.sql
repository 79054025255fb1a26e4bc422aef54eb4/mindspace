-- Mindspace · phase 1 : profils, cerveaux, images.
--
-- Règles (ROADMAP §2, §3, §11) :
-- - Row Level Security sur toutes les tables : on ne modifie que ses propres données, on ne lit
--   que ce qui est public (profils, cerveaux publiés) ou à soi (brouillons).
-- - Un seul cerveau publié par personne (contrainte en base) + 5 brouillons maximum.
-- - Publier un brouillon remplace le cerveau en ligne.
-- - Le pin sur la carte est posé par la personne (jamais sa position) ; il peut être caché.
-- - Suppression du compte depuis l'app (exigé par Apple) : delete_my_account().
--
-- Les images d'un cerveau sont dans son contenu (jsonb) : le cerveau est enregistré d'un seul
-- coup, comme dans l'app (src/types.ts, Brain). Les fichiers sont dans le bucket « images »,
-- rangés par propriétaire : images/<id du propriétaire>/<uuid>.jpg

create extension if not exists citext;

-- ---------------------------------------------------------------- profils

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Choisi après l'inscription (null en attendant) : lettres, chiffres, point, tiret bas.
  handle citext unique check (handle ~ '^[a-z0-9._]{3,24}$'),
  display_name text check (char_length(display_name) <= 50),
  avatar_path text,
  -- Le pin : posé par la personne, à l'endroit exact choisi (jamais sa position).
  pin_lat double precision check (pin_lat between -90 and 90),
  pin_lon double precision check (pin_lon between -180 and 180),
  pin_label text check (char_length(pin_label) <= 120),
  pin_spot text check (char_length(pin_spot) <= 120),
  on_map boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Un pin est complet ou absent.
  check ((pin_lat is null) = (pin_lon is null))
);

alter table public.profiles enable row level security;

create policy "Profils visibles par tous" on public.profiles
  for select to anon, authenticated using (true);
create policy "Modifier son profil" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select on public.profiles to anon, authenticated;
grant update (handle, display_name, avatar_path, pin_lat, pin_lon, pin_label, pin_spot, on_map)
  on public.profiles to authenticated;

-- Le pin d'une personne cachée de la carte n'est montré à personne d'autre.
create view public.map_pins with (security_invoker = true) as
  select id, handle, pin_lat, pin_lon, pin_label, pin_spot
  from public.profiles
  where on_map and pin_lat is not null and handle is not null;
grant select on public.map_pins to anon, authenticated;

-- Un profil est créé à l'inscription.
create function public.on_new_user() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.on_new_user();

-- ---------------------------------------------------------------- cerveaux

create table public.brains (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'published')),
  size text not null default 'M' check (size in ('S', 'M', 'L')),
  layout smallint not null default 2,
  -- Les images (Item[] de l'app) : mur, position, taille, recadrage, gomme, fichier.
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array'),
  caption text not null default '' check (char_length(caption) <= 2200),
  comment_setting text not null default 'public'
    check (comment_setting in ('public', 'followers', 'off')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Un seul cerveau publié par personne.
create unique index brains_one_published on public.brains (owner) where status = 'published';
create index brains_owner on public.brains (owner);
create index brains_feed on public.brains (published_at desc) where status = 'published';

alter table public.brains enable row level security;

create policy "Cerveaux publiés visibles par tous, brouillons par leur auteur" on public.brains
  for select to anon, authenticated
  using (status = 'published' or owner = (select auth.uid()));
create policy "Créer ses cerveaux" on public.brains
  for insert to authenticated with check (owner = (select auth.uid()));
create policy "Modifier ses cerveaux" on public.brains
  for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "Supprimer ses cerveaux" on public.brains
  for delete to authenticated using (owner = (select auth.uid()));

grant select on public.brains to anon, authenticated;
grant insert (size, layout, items, caption, comment_setting) on public.brains to authenticated;
grant update (size, layout, items, caption, comment_setting) on public.brains to authenticated;
grant delete on public.brains to authenticated;

-- 5 brouillons maximum par personne.
create function public.brains_guard() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'draft' and (tg_op = 'INSERT' or old.status <> 'draft') and (
    select count(*) from public.brains where owner = new.owner and status = 'draft'
  ) >= 5 then
    raise exception 'Cinq brouillons maximum' using errcode = 'check_violation';
  end if;
  -- La date de publication n'est jamais choisie par l'app (elle classe le feed).
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    new.published_at := now();
  elsif new.status = 'draft' then
    new.published_at := null;
  else
    new.published_at := old.published_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger brains_guard before insert or update on public.brains
  for each row execute function public.brains_guard();

-- Publier un brouillon : il remplace le cerveau en ligne (l'ancien est supprimé), d'un coup.
create function public.publish_brain(draft uuid) returns public.brains
  language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  result public.brains;
begin
  if me is null then
    raise exception 'Connexion requise' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.brains where id = draft and owner = me and status = 'draft') then
    raise exception 'Brouillon introuvable' using errcode = 'no_data_found';
  end if;
  delete from public.brains where owner = me and status = 'published';
  update public.brains set status = 'published'
    where id = draft and owner = me
    returning * into result;
  return result;
end;
$$;
revoke execute on function public.publish_brain(uuid) from public, anon;
grant execute on function public.publish_brain(uuid) to authenticated;
-- Le statut ne change que par publish_brain (pas de colonne status dans les droits d'écriture) :
-- la fonction s'exécute avec les droits de l'appelant, il lui faut donc ce droit-là.
grant update (status) on public.brains to authenticated;

-- ---------------------------------------------------------------- images (stockage)

insert into storage.buckets (id, name, public)
  values ('images', 'images', false)
  on conflict (id) do nothing;

-- Chacun écrit seulement dans son dossier : images/<son id>/…
create policy "Envoyer ses images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Remplacer ses images" on storage.objects
  for update to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Supprimer ses images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Lecture : ses propres images, et celles des gens qui ont un cerveau publié (les noms de
-- fichiers sont des uuid : impossibles à deviner).
create policy "Voir les images" on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'images' and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.brains b
        where b.status = 'published' and b.owner::text = (storage.foldername(name))[1]
      )
    )
  );

-- ---------------------------------------------------------------- compte

-- Supprimer son compte depuis l'app : le profil et les cerveaux partent en cascade. Les
-- fichiers ne peuvent pas être effacés en SQL (Supabase l'interdit) : l'app supprime d'abord
-- ses images par l'API de stockage, puis appelle cette fonction.
create function public.delete_my_account() returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Connexion requise' using errcode = 'insufficient_privilege';
  end if;
  delete from auth.users where id = me;
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- updated_at des profils.
create function public.touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch();
