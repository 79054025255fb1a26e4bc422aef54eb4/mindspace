-- Tests des règles de la base (supabase/migrations) sur un Postgres nu + supabase_stub.sql.
-- Lancés par scripts/test-db.sh. Chaque bloc agit sous un rôle (anon / authenticated) et un
-- utilisateur, comme une requête de l'app, et échoue bruyamment si une règle ne tient pas.
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null

create schema t;
grant usage on schema t to anon, authenticated;
-- Échoue si la requête passe (elle devait être refusée).
create function t.refused(q text) returns void language plpgsql as $$
begin
  execute q;
  raise exception 'AURAIT DÛ ÊTRE REFUSÉ : %', q using errcode = 'P0099';
exception
  when sqlstate 'P0099' then raise;
  when others then null;
end;
$$;
-- Nombre de lignes touchées / vues par une requête.
create function t.n(q text) returns bigint language plpgsql as $$
declare c bigint;
begin
  execute format('with x as (%s) select count(*) from x', q) into c;
  return c;
end;
$$;
create function t.ok(cond boolean, what text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'ÉCHEC : %', what; end if;
  raise notice 'ok · %', what;
end;
$$;
grant execute on all functions in schema t to anon, authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test');
select t.ok((select count(*) from public.profiles) = 2, 'un profil est créé à l''inscription');

-- ---------------------------------------------------------------- A
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';

update public.profiles set handle = 'alice', pin_lat = 48.85837, pin_lon = 2.29448,
  pin_label = 'Paris, France', pin_spot = 'Tour Eiffel' where id = auth.uid();
select t.ok((select handle::text from public.profiles where id = auth.uid()) = 'alice', 'A choisit son pseudo et son pin');
select t.ok(t.n($q$ update public.profiles set handle = 'pirate'
  where id = '00000000-0000-0000-0000-00000000000b' returning 1 $q$) = 0, 'A ne modifie pas le profil de B');
select t.refused($q$ update public.profiles set handle = 'Al ice!' where id = auth.uid() $q$);
select t.ok(true, 'pseudo invalide refusé');
select t.refused($q$ update public.profiles set created_at = now() where id = auth.uid() $q$);
select t.ok(true, 'colonnes protégées du profil refusées');

insert into public.brains (size, caption) values ('M', 'premier');
insert into public.brains (size, caption) values ('S', 'deuxième');
insert into public.brains (caption) select 'b' || g from generate_series(3, 5) g;
select t.ok((select count(*) from public.brains) = 5, 'A crée 5 brouillons');
select t.refused($q$ insert into public.brains (caption) values ('sixième') $q$);
select t.ok(true, '6e brouillon refusé');
select t.refused($q$ insert into public.brains (owner, caption) values ('00000000-0000-0000-0000-00000000000b', 'x') $q$);
select t.ok(true, 'A ne crée pas de cerveau au nom de B');
select t.refused($q$ update public.brains set published_at = '2000-01-01' $q$);
select t.ok(true, 'la date de publication n''est pas modifiable');

select t.ok((select status from public.publish_brain((select id from public.brains where caption = 'premier'))) = 'published', 'A publie un brouillon');
select t.ok((select published_at is not null from public.brains where caption = 'premier'), 'la date de publication est posée par la base');
select t.ok((select status from public.publish_brain((select id from public.brains where caption = 'deuxième'))) = 'published', 'A publie un autre brouillon');
select t.ok((select count(*) from public.brains where status = 'published') = 1, 'un seul cerveau publié : le nouveau remplace l''ancien');
select t.ok((select count(*) from public.brains where caption = 'premier') = 0, 'l''ancien cerveau publié est supprimé');
select t.refused($q$ update public.brains set status = 'published' where caption = 'b3' $q$);
select t.ok(true, 'deux cerveaux publiés en même temps : impossible');

insert into storage.objects (bucket_id, name) values ('images', '00000000-0000-0000-0000-00000000000a/x.jpg');
select t.ok(true, 'A envoie une image dans son dossier');
select t.refused($q$ insert into storage.objects (bucket_id, name) values ('images', '00000000-0000-0000-0000-00000000000b/y.jpg') $q$);
select t.ok(true, 'A n''écrit pas dans le dossier de B');

-- ---------------------------------------------------------------- B
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select t.ok((select count(*) from public.brains) = 1, 'B voit le cerveau publié de A, pas ses brouillons');
select t.ok(t.n($q$ update public.brains set caption = 'tag' returning 1 $q$) = 0, 'B ne modifie pas le cerveau de A');
select t.ok(t.n($q$ delete from public.brains returning 1 $q$) = 0, 'B ne supprime pas le cerveau de A');
select t.refused($q$ select public.publish_brain((select id from public.brains limit 1)) $q$);
select t.ok(true, 'B ne publie pas le cerveau de A');
insert into storage.objects (bucket_id, name) values ('images', '00000000-0000-0000-0000-00000000000b/y.jpg');
update public.profiles set handle = 'bob', pin_lat = 45.76, pin_lon = 4.84, on_map = false where id = auth.uid();

-- ---------------------------------------------------------------- visiteur sans compte
reset request.jwt.claim.sub;
set role anon;
select t.ok((select count(*) from public.brains) = 1, 'sans compte : seuls les cerveaux publiés');
select t.ok((select count(*) from storage.objects) = 1, 'sans compte : seulement les images des gens qui ont publié');
select t.ok((select count(*) from public.map_pins) = 1 and (select handle::text from public.map_pins) = 'alice', 'un pin caché n''apparaît pas sur la carte');
select t.refused($q$ insert into public.brains (caption) values ('x') $q$);
select t.ok(true, 'sans compte : rien n''est créé');
select t.refused($q$ select public.delete_my_account() $q$);
select t.ok(true, 'sans compte : pas de suppression de compte');

-- ---------------------------------------------------------------- suppression du compte
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.delete_my_account();
reset role;
select t.ok((select count(*) from public.profiles where id = '00000000-0000-0000-0000-00000000000a') = 0, 'A supprime son compte : profil parti');
select t.ok((select count(*) from public.brains) = 0, 'A supprime son compte : cerveaux partis');
select t.ok((select count(*) from public.profiles) = 1, 'B est toujours là');
