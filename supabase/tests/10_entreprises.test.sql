-- =============================================================================
-- TESTS — SÉPARATION ENTRE ENTREPRISES
-- =============================================================================
-- A = l'entreprise d'origine (comptes de jeu_de_test.psql). B = une seconde.
-- Chaque rôle de l'une essaie de lire, créer, modifier et supprimer chez l'autre,
-- en appelant la base directement, sans passer par l'application.
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- -----------------------------------------------------------------------------
-- Tant qu'il n'y a qu'une entreprise, tout s'y rattache tout seul
-- -----------------------------------------------------------------------------
select is_empty($$ select 1 from public.profils where entreprise_id is null $$, 'Une seule entreprise : chaque compte y est rattaché d''office');

-- Revenir au propriétaire de la base, sans personne de connecté.
create function tests.sortir() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end; $$;
grant usage on schema tests to service_role;
grant execute on function tests.sortir() to authenticated, anon, service_role;

create temp table e as select id as a, null::uuid as b from public.entreprises;
set local role service_role;
select lives_ok($$ select public.creer_entreprise('  Entreprise B ', (select id from public.entreprises)) $$, 'Le serveur crée une entreprise en recopiant les sections');
select throws_ok($$ select public.creer_entreprise('entreprise b') $$, '23505', null, 'Deux entreprises ne peuvent pas porter le même nom');
select throws_ok($$ insert into public.entreprises (nom) values ('X') $$, '42501', null, 'Le serveur passe par la fonction prévue, pas par la table');
select tests.sortir();
update e set b = (select id from public.entreprises where nom = 'Entreprise B');
grant select on e to authenticated, service_role;

select results_eq(
  $$ select o.slug, o.nom, o.couleur, o.genre from public.sections o where o.entreprise_id = (select b from e) order by 1 $$,
  $$ select o.slug, o.nom, o.couleur, o.genre from public.sections o where o.entreprise_id = (select a from e) order by 1 $$,
  'B a les mêmes sections que A, bien à elle'
);
select is_empty($$ select 1 from public.taches where entreprise_id = (select b from e) $$, 'Aucune tâche n''est recopiée');
select throws_ok($$ insert into public.sections (slug, nom, couleur) values ('perdue', 'Perdue', '#112233') $$, '23502', null, 'Avec plusieurs entreprises, une section sans entreprise est refusée');

-- -----------------------------------------------------------------------------
-- Un nouveau compte n'est à personne tant que le serveur ne l'a pas rattaché
-- -----------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', x, '', now(), '{}',
       jsonb_build_object('nom', x, 'entreprise_id', (select a from e), 'est_admin', true), now(), now()
from unnest(array['admin.b@rls.test', 'resp.b@rls.test', 'emp.b@rls.test', 'perdu@rls.test']) x;

select is_empty($$ select 1 from public.profils where email like '%.b@rls.test' and (entreprise_id is not null or est_admin) $$,
  'L''entreprise et le rôle écrits dans les métadonnées du compte sont ignorés');

create function tests.nb(p_table text) returns bigint language plpgsql as $$
declare n bigint; begin execute format('select count(*) from public.%I', p_table) into n; return n; end; $$;
create function tests.section(p_entreprise uuid, p_slug text) returns uuid
language sql stable security definer as $$ select id from public.sections where slug = p_slug and entreprise_id = p_entreprise $$;
grant execute on all functions in schema tests to authenticated, anon, service_role;

select tests.se_connecter('perdu@rls.test');
select is(tests.nb(t), 0::bigint, 'Compte sans entreprise : rien dans ' || t)
from unnest(array['entreprises', 'sections', 'profils', 'acces_sections', 'taches', 'dossiers', 'equipiers', 'dossiers_equipe', 'jours_travailles', 'abonnements_push', 'coordonnees']) t;
select throws_ok($$ select public.enregistrer_abonnement_push('https://fcm.googleapis.com/x', 'k', 'a') $$, '42501', null, 'Compte sans entreprise : pas de notifications');
select tests.sortir();

set local role service_role;
select lives_ok($$ update public.profils set entreprise_id = (select b from e) where email like '%.b@rls.test' $$, 'Le serveur rattache les comptes de B');
select throws_ok($$ update public.profils set entreprise_id = (select a from e) where email = 'emp.b@rls.test' $$, '42501', null, 'Un compte rattaché ne change plus d''entreprise, même par le serveur');
select tests.sortir();
update public.profils set est_admin = true where email = 'admin.b@rls.test';

insert into public.acces_sections (profil_id, section_id, role) values
  (tests.id('resp.b@rls.test'), tests.section((select b from e), 'operationnel'), 'responsable'),
  (tests.id('emp.b@rls.test'),  tests.section((select b from e), 'operationnel'), 'employe');
insert into public.taches (section_id, titre, debut, assignee_id, cree_par, urgente) values
  (tests.section((select b from e), 'operationnel'), 'B1 assignée à emp.b', now() + interval '3 hours', tests.id('emp.b@rls.test'), tests.id('resp.b@rls.test'), true),
  (tests.section((select b from e), 'bureau'),      'B2 créée par admin.b', now() + interval '1 day', null, tests.id('admin.b@rls.test'), false);
insert into public.abonnements_push (profil_id, endpoint, p256dh, auth) values
  (tests.id('emp.b@rls.test'),  'https://fcm.googleapis.com/b', 'k', 'a'),
  (tests.id('emp.op1@rls.test'), 'https://fcm.googleapis.com/a', 'k', 'a');
insert into public.coordonnees (profil_id, telephone) values
  (tests.id('emp.b@rls.test'), '+33600000002'), (tests.id('emp.op1@rls.test'), '+33600000001');

-- -----------------------------------------------------------------------------
-- LIRE : chaque rôle ne voit que son entreprise, dans toutes les tables
-- -----------------------------------------------------------------------------
create function tests.lignes_etrangeres(p_table text, p_mienne uuid) returns bigint language plpgsql as $$
declare n bigint; begin
  execute format(case p_table
    when 'entreprises'      then 'select count(*) from public.%I where id <> $1'
    when 'coordonnees'      then 'select count(*) from public.%I where telephone <> case when $1 = (select b from e) then ''+33600000002'' else ''+33600000001'' end'
    when 'abonnements_push' then 'select count(*) from public.%I where endpoint <> case when $1 = (select b from e) then ''https://fcm.googleapis.com/b'' else ''https://fcm.googleapis.com/a'' end'
    else 'select count(*) from public.%I where entreprise_id is distinct from $1' end, p_table) into n using p_mienne;
  return n;
end; $$;
grant execute on all functions in schema tests to authenticated;

create function tests.verifier_lecture(p_email text, p_mienne uuid) returns setof text language plpgsql as $$
declare t text; begin
  perform tests.se_connecter(p_email);
  foreach t in array array['entreprises', 'sections', 'profils', 'acces_sections', 'taches', 'dossiers', 'equipiers', 'dossiers_equipe', 'jours_travailles', 'abonnements_push', 'coordonnees'] loop
    return next is(tests.lignes_etrangeres(t, p_mienne), 0::bigint, p_email || ' ne lit rien de l''autre entreprise dans ' || t);
  end loop;
  perform tests.sortir();
end; $$;

select tests.verifier_lecture(x, (select b from e)) from unnest(array['admin.b@rls.test', 'resp.b@rls.test', 'emp.b@rls.test']) x;
select tests.verifier_lecture(x, (select a from e)) from unnest(array['admin@rls.test', 'resp.op@rls.test', 'emp.op1@rls.test']) x;

-- … et voit bien la sienne (sinon les tests ci-dessus ne prouveraient rien).
select tests.se_connecter('admin.b@rls.test');
select results_eq($$ select titre from public.taches order by titre $$, array['B1 assignée à emp.b', 'B2 créée par admin.b'], 'L''admin de B voit toutes les tâches de B, et rien d''autre');
select results_eq($$ select email from public.profils order by email $$, array['admin.b@rls.test', 'emp.b@rls.test', 'resp.b@rls.test'], 'L''admin de B voit les comptes de B, et rien d''autre');
select results_eq($$ select nom from public.entreprises $$, array['Entreprise B'], 'L''admin de B voit le nom de son entreprise seulement');
select tests.se_connecter('admin@rls.test');
select is(tests.nb('taches'), 11::bigint, 'L''admin de A voit toujours ses 11 tâches');
select tests.sortir();

-- -----------------------------------------------------------------------------
-- ÉCRIRE : l'admin de B (le plus puissant) essaie tout chez A
-- -----------------------------------------------------------------------------
create temp table avant as
  select (select md5(string_agg(t::text, '|' order by t.id)) from public.taches t where entreprise_id = (select a from e)) as taches,
         (select md5(string_agg(x::text, '|' order by x.profil_id, x.section_id)) from public.acces_sections x where entreprise_id = (select a from e)) as acces,
         (select md5(string_agg(p::text, '|' order by p.id)) from public.profils p where entreprise_id = (select a from e)) as profils,
         (select count(*) from public.abonnements_push) as appareils,
         (select string_agg(telephone, ',' order by telephone) from public.coordonnees) as numeros;

-- Identifiants de A, comme si B les avait devinés.
create temp table cible as select tests.section((select a from e), 'operationnel') as section, tests.id('emp.op1@rls.test') as compte,
  tests.tache('O1 assignée à emp.op1') as tache, tests.section((select b from e), 'operationnel') as section_b, tests.tache('B1 assignée à emp.b') as tache_b;
grant select on cible to authenticated, service_role;

create function tests.attaquer(p_email text) returns setof text language plpgsql as $$
declare r record; n bigint; begin
  perform tests.se_connecter(p_email);
  for r in select * from (values
    ('crée une tâche dans une section de A',         $q$ insert into public.taches (section_id, titre, debut) select section, 'intrus', now() from cible $q$),
    ('assigne une tâche de B à un compte de A',      $q$ insert into public.taches (section_id, titre, debut, assignee_id) select section_b, 'intrus', now(), compte from cible $q$),
    ('réassigne une tâche de B à un compte de A',    $q$ update public.taches set assignee_id = (select compte from cible) where id = (select tache_b from cible) $q$),
    ('déplace une tâche de B dans une section de A', $q$ update public.taches set section_id = (select section from cible) where id = (select tache_b from cible) $q$),
    ('déplace une tâche sans assigné vers A',        $q$ update public.taches set section_id = (select section from cible) where titre = 'B2 créée par admin.b' $q$),
    ('donne à un compte de A un accès chez B',       $q$ insert into public.acces_sections (profil_id, section_id) select compte, section_b from cible $q$),
    ('se donne un accès chez A',                     $q$ insert into public.acces_sections (profil_id, section_id, role) select auth.uid(), section, 'responsable' from cible $q$),
    ('se donne un accès chez A en mentant sur l''entreprise', $q$ insert into public.acces_sections (profil_id, section_id, role, entreprise_id) select auth.uid(), section, 'responsable', (select b from e) from cible $q$),
    ('déplace un accès de B vers une section de A',  $q$ update public.acces_sections set section_id = (select section from cible) where profil_id = auth.uid() or true $q$),
    ('change son entreprise',                        $q$ update public.profils set entreprise_id = (select a from e) where id = auth.uid() $q$),
    ('choisit l''entreprise d''une tâche',           $q$ insert into public.taches (section_id, titre, debut, entreprise_id) select section_b, 'intrus', now(), (select a from e) from cible $q$),
    ('crée une section chez A',                      $q$ insert into public.sections (slug, nom, couleur, entreprise_id) select 'intrus', 'Intrus', '#112233', a from e $q$),
    ('renomme l''entreprise A',                      $q$ update public.entreprises set nom = 'piraté' where id = (select a from e) $q$),
    ('enregistre un numéro pour un compte de A',    $q$ insert into public.coordonnees (profil_id, telephone) values (tests.id('emp.op2@rls.test'), '+33699999999') $q$),
    ('crée une entreprise',                          $q$ select public.creer_entreprise('pirate', (select a from e)) $q$)
  ) as x(quoi, requete) loop
    begin
      execute r.requete;
      get diagnostics n = row_count;
      return next is(n, 0::bigint, p_email || ' : ' || r.quoi || ' → aucun effet');
    exception when others then
      return next ok(sqlstate in ('42501', '23503', '23514'), p_email || ' : ' || r.quoi || ' → refusé (' || sqlstate || ')');
    end;
  end loop;

  for r in select * from (values
    ('modifie une tâche de A',            $q$ update public.taches set titre = 'piraté', statut = 'annulee' where id = (select tache from cible) $q$),
    ('modifie TOUTES les tâches de A',    $q$ update public.taches set titre = 'piraté' where entreprise_id = (select a from e) $q$),
    ('supprime une tâche de A',           $q$ delete from public.taches where id = (select tache from cible) $q$),
    ('retire un accès chez A',            $q$ delete from public.acces_sections where section_id = (select section from cible) $q$),
    ('change un rôle chez A',             $q$ update public.acces_sections set role = 'employe' where section_id = (select section from cible) $q$),
    ('renomme un compte de A',            $q$ update public.profils set nom = 'piraté' where id = (select compte from cible) $q$),
    ('change le numéro d''un compte de A', $q$ update public.coordonnees set telephone = '+33699999999' where profil_id = (select compte from cible) $q$),
    ('coupe les notifications de A',      $q$ delete from public.abonnements_push where profil_id = (select compte from cible) $q$)
  ) as x(quoi, requete) loop
    execute r.requete;
    get diagnostics n = row_count;
    return next is(n, 0::bigint, p_email || ' : ' || r.quoi || ' → aucune ligne touchée');
  end loop;
  perform tests.sortir();
end; $$;

select tests.attaquer(x) from unnest(array['admin.b@rls.test', 'resp.b@rls.test', 'emp.b@rls.test']) x;

select is((select md5(string_agg(t::text, '|' order by t.id)) from public.taches t where entreprise_id = (select a from e)), (select taches from avant), 'Après toutes ces tentatives, les tâches de A sont identiques');
select is((select md5(string_agg(x::text, '|' order by x.profil_id, x.section_id)) from public.acces_sections x where entreprise_id = (select a from e)), (select acces from avant), '… les accès de A aussi');
select is((select md5(string_agg(p::text, '|' order by p.id)) from public.profils p where entreprise_id = (select a from e)), (select profils from avant), '… les comptes de A aussi');
select is((select count(*) from public.abonnements_push), (select appareils from avant), '… et les appareils aussi');
select is((select string_agg(telephone, ',' order by telephone) from public.coordonnees), (select numeros from avant), '… et les numéros de téléphone aussi');

-- -----------------------------------------------------------------------------
-- STRUCTURE : même le serveur (qui passe au-dessus des règles) ne peut pas mélanger
-- -----------------------------------------------------------------------------
select throws_ok($$ insert into public.acces_sections (profil_id, section_id) select compte, section_b from cible $$, '23503', null, 'Structure : pas d''accès à cheval');
select throws_ok($$ insert into public.taches (section_id, titre, debut, cree_par) select section_b, 'x', now(), compte from cible $$, '23503', null, 'Structure : pas de tâche créée par un compte d''ailleurs');
select throws_ok($$ insert into public.taches (section_id, titre, debut, cree_par, assignee_id) select section_b, 'x', now(), tests.id('admin.b@rls.test'), tests.id('admin@rls.test') from cible $$, '23514', null, 'Structure : l''admin de A ne peut pas recevoir une tâche de B');
-- (B2 n'est assignée à personne : seul le lien tâche → section peut la retenir.)
select throws_ok($$ update public.taches set section_id = (select section from cible) where titre = 'B2 créée par admin.b' $$, '23503', null, 'Structure : une tâche ne part pas dans une section d''une autre entreprise');
select throws_ok($$ update public.taches set entreprise_id = (select a from e) where titre = 'B2 créée par admin.b' $$, '42501', null, 'Structure : une tâche ne change pas d''entreprise');
select throws_ok($$ update public.sections set entreprise_id = (select b from e) where id = (select section from cible) $$, '42501', null, 'Structure : une section ne change pas d''entreprise');

-- -----------------------------------------------------------------------------
-- RAPPELS : chaque rappel va à quelqu'un de la même entreprise
-- -----------------------------------------------------------------------------
select results_eq($$ select titre, profil_id from public.rappels_a_envoyer() $$, $$ values ('B1 assignée à emp.b'::text, tests.id('emp.b@rls.test')) $$, 'Le rappel de B part au compte de B');

-- -----------------------------------------------------------------------------
-- EN DIRECT : une suppression ne se voit que dans son entreprise
-- -----------------------------------------------------------------------------
select ok(pubinsert and pubupdate and not pubdelete, 'Les suppressions ne sont pas diffusées (Supabase ne les filtre pas)') from pg_publication where pubname = 'supabase_realtime';
select is((select string_agg(tablename::text, ', ' order by tablename) from pg_publication_tables where pubname = 'supabase_realtime'), 'dossiers, dossiers_equipe, entreprises, jours_travailles, taches', 'Seules ces cinq tables sont diffusées, et elles ont leur cloison');
insert into public.taches (section_id, titre, debut, cree_par) select section_b, 'B3 à supprimer', now(), tests.id('resp.b@rls.test') from cible;
update public.entreprises set derniere_suppression = null;
select tests.se_connecter('resp.b@rls.test');
delete from public.taches where titre = 'B3 à supprimer';
select tests.sortir();
select results_eq($$ select nom from public.entreprises where derniere_suppression is not null $$, array['Entreprise B'], 'Seule l''entreprise de la tâche supprimée est prévenue');

-- -----------------------------------------------------------------------------
-- COUPER une entreprise : tout s'éteint pour elle, rien ne bouge pour l'autre
-- -----------------------------------------------------------------------------
set local role service_role;
select lives_ok($$ update public.entreprises set actif = false where nom = 'Entreprise B' $$, 'Le serveur désactive B');
select tests.sortir();
select is_empty($$ select * from public.rappels_a_envoyer() $$, 'Entreprise désactivée : plus aucun rappel');
select tests.se_connecter('admin.b@rls.test');
select is(tests.nb(t), 0::bigint, 'Entreprise désactivée : même son admin ne voit rien dans ' || t)
from unnest(array['entreprises', 'sections', 'profils', 'acces_sections', 'taches', 'dossiers', 'equipiers', 'dossiers_equipe', 'jours_travailles', 'abonnements_push', 'coordonnees']) t;
select throws_ok($$ insert into public.taches (section_id, titre, debut) select section_b, 'x', now() from cible $$, '42501', null, 'Entreprise désactivée : rien ne s''ajoute');
select tests.se_connecter('admin@rls.test');
select is(tests.nb('taches'), 11::bigint, 'L''entreprise A ne voit aucune différence');
select tests.sortir();

-- -----------------------------------------------------------------------------
-- GARDE-FOU pour la suite : une nouvelle table sans cloison fait échouer ce test
-- -----------------------------------------------------------------------------
select is_empty($$
  select c.relname from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
    and not (c.relrowsecurity and (
      c.relname = 'entreprises'
      or exists (select 1 from pg_policy p where p.polrelid = c.oid and not p.polpermissive and p.polcmd = '*')
      or not (has_table_privilege('authenticated', c.oid, 'select') or has_any_column_privilege('authenticated', c.oid, 'select, insert, update'))
    )) $$, 'Chaque table a sa cloison, ou n''est accessible qu''au serveur');
select is_empty($$
  select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm')
    and (has_table_privilege('authenticated', c.oid, 'select') or has_table_privilege('anon', c.oid, 'select')) $$,
  'Aucune vue ne contourne les cloisons');

select * from finish();
rollback;
