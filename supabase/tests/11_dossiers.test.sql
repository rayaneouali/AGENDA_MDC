-- =============================================================================
-- TESTS — DOSSIERS : qui voit, qui gère, et ce que la base refuse
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

create function tests.sortir() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end; $$;
create function tests.dossier(p_nom text) returns uuid
language sql stable security definer as $$ select id from public.dossiers where nom = p_nom $$;
-- Combien de lignes une écriture a-t-elle vraiment touchées ?
create function tests.touchees(p_sql text) returns integer language plpgsql as $$
declare n integer; begin execute p_sql; get diagnostics n = row_count; return n; end; $$;
grant execute on all functions in schema tests to authenticated, anon;

-- emp.op1 devient responsable des dossiers, emp.bureau les consulte.
insert into public.acces_sections (profil_id, section_id, role) values
  (tests.id('emp.op1@rls.test'),    tests.section('dossiers'), 'responsable'),
  (tests.id('emp.bureau@rls.test'), tests.section('dossiers'), 'employe'),
  (tests.id('inactif@rls.test'),    tests.section('dossiers'), 'responsable');

select results_eq($$ select slug, genre from public.sections order by ordre $$,
  $$ values ('operationnel', 'calendrier'), ('bureau', 'calendrier'), ('projets-paralleles', 'calendrier'), ('dossiers', 'dossiers') $$,
  'Une section Dossiers, à côté des trois calendriers');

-- -----------------------------------------------------------------------------
-- Admin et responsable des dossiers : tout, y compris des dossiers superposés
-- -----------------------------------------------------------------------------
select tests.se_connecter('admin@rls.test');
select lives_ok($$ insert into public.dossiers (section_id, nom, client, debut, fin, couleur, observations)
  values (tests.section('dossiers'), '  D1  ', '   ', '2026-03-02', '2026-03-31', '#8052ff', ' note ') $$, 'L''admin crée un dossier');
select results_eq($$ select nom, client, observations, cree_par, entreprise_id is not null from public.dossiers $$,
  $$ values ('D1', null::text, 'note', tests.id('admin@rls.test'), true) $$, 'Textes nettoyés, créateur et entreprise remplis par la base');

select tests.se_connecter('emp.op1@rls.test');
select lives_ok($$ insert into public.dossiers (section_id, nom, debut, fin, couleur) values
  (tests.section('dossiers'), 'D2', '2026-03-02', '2026-03-31', '#4c9dff'),
  (tests.section('dossiers'), 'D3', '2026-03-15', '2026-04-20', '#4c9dff'),
  (tests.section('dossiers'), 'D4', '2026-03-20', '2026-03-20', '#2fcf9b') $$, 'Le responsable crée des dossiers superposés, dont un d''un seul jour');
select is((select count(*)::int from public.dossiers), 4, 'Le responsable voit tous les dossiers, même ceux de l''admin');
select is(tests.touchees($$ update public.dossiers set fin = '2026-05-01' where nom = 'D1' $$), 1, 'Le responsable prolonge un dossier créé par l''admin');
select is(tests.touchees($$ delete from public.dossiers where nom = 'D4' $$), 1, 'Le responsable supprime un dossier');

-- -----------------------------------------------------------------------------
-- Employé des dossiers : il consulte, rien d'autre
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.bureau@rls.test');
select is((select count(*)::int from public.dossiers), 3, 'L''employé voit tous les dossiers');
select throws_ok($$ insert into public.dossiers (section_id, nom, debut, fin, couleur) values (tests.section('dossiers'), 'X', '2026-01-01', '2026-01-02', '#000000') $$,
  '42501', null, 'L''employé ne crée pas de dossier');
select is(tests.touchees($$ update public.dossiers set fin = '2027-01-01' $$), 0, 'L''employé ne déplace aucun dossier');
select is(tests.touchees($$ delete from public.dossiers $$), 0, 'L''employé ne supprime aucun dossier');

-- -----------------------------------------------------------------------------
-- Sans accès à la section : rien du tout, même en appelant l'API directement
-- -----------------------------------------------------------------------------
select tests.sortir();
create function tests.sans_dossiers(p_email text) returns setof text language plpgsql as $$
begin
  perform tests.se_connecter(p_email);
  return next is((select count(*)::int from public.dossiers), 0, p_email || ' ne lit aucun dossier');
  return next is((select count(*)::int from public.sections where genre = 'dossiers'), 0, p_email || ' ne voit pas la section');
  return next is(tests.touchees($q$ update public.dossiers set nom = 'piraté' $q$), 0, p_email || ' ne modifie aucun dossier');
  return next is(tests.touchees($q$ delete from public.dossiers $q$), 0, p_email || ' ne supprime aucun dossier');
  return next throws_ok($q$ insert into public.dossiers (section_id, nom, debut, fin, couleur) values (tests.section('dossiers'), 'X', '2026-01-01', '2026-01-02', '#000000') $q$,
    '42501', null, p_email || ' ne crée aucun dossier');
  perform tests.sortir();
end; $$;
grant execute on all functions in schema tests to authenticated;
select tests.sans_dossiers(x) from unnest(array['resp.op@rls.test', 'emp.op2@rls.test', 'sans.acces@rls.test', 'inactif@rls.test']) x;

select tests.anonyme();
select throws_ok($$ select 1 from public.dossiers $$, '42501', null, 'Un visiteur n''a aucun droit sur les dossiers');
select tests.sortir();
select is((select count(*)::int from public.dossiers where nom in ('D1', 'D2', 'D3')), 3, 'Après toutes ces tentatives, les dossiers sont intacts');

-- -----------------------------------------------------------------------------
-- Ce que la base refuse à tout le monde, admin compris
-- -----------------------------------------------------------------------------
select tests.se_connecter('admin@rls.test');
select throws_ok($$ update public.dossiers set fin = '2026-03-01' where nom = 'D1' $$, '23514', null, 'La fin ne peut pas être avant le début');
select throws_ok($$ update public.dossiers set debut = '0026-03-01' where nom = 'D1' $$, '23514', null, 'Une année impossible est refusée');
select throws_ok($$ update public.dossiers set nom = '   ' where nom = 'D1' $$, '23514', null, 'Un dossier a un nom');
select throws_ok($$ update public.dossiers set couleur = 'red' where nom = 'D1' $$, '23514', null, 'Une couleur est au format #rrggbb');
select throws_ok($$ update public.dossiers set cree_par = tests.id('emp.op2@rls.test') where nom = 'D1' $$, '42501', null, 'Le créateur ne se change pas');
select throws_ok($$ update public.dossiers set section_id = tests.section('bureau') where nom = 'D1' $$, '42501', null, 'Un dossier ne change pas de section');
select throws_ok($$ insert into public.dossiers (section_id, nom, debut, fin, couleur) values (tests.section('bureau'), 'X', '2026-01-01', '2026-01-02', '#000000') $$,
  '23514', null, 'Pas de dossier dans un calendrier');
select throws_ok($$ insert into public.taches (section_id, titre, debut) values (tests.section('dossiers'), 'X', now()) $$, '23514', null, 'Pas de tâche dans Dossiers');
select throws_ok($$ update public.taches set section_id = tests.section('dossiers') where titre = 'O4 sans assigné' $$, '23514', null, 'Une tâche ne se déplace pas vers Dossiers');
select tests.sortir();
select throws_ok($$ insert into public.sections (slug, nom, couleur, genre) values ('dossiers-2', 'Dossiers 2', '#112233', 'dossiers') $$, '23505', null, 'Une seule section Dossiers par entreprise');

-- -----------------------------------------------------------------------------
-- Deux entreprises : aucun mélange
-- -----------------------------------------------------------------------------
create temp table e as select id as a, null::uuid as b from public.entreprises;
update e set b = public.creer_entreprise('Entreprise B', (select a from e));
create temp table cible as select tests.dossier('D1') as dossier_a,
  (select id from public.sections where genre = 'dossiers' and entreprise_id = (select a from e)) as section_a,
  (select id from public.sections where genre = 'dossiers' and entreprise_id = (select b from e)) as section_b;
grant select on cible to authenticated;
select isnt((select section_b from cible), null, 'La nouvelle entreprise a sa propre section Dossiers');

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', 'admin.b@rls.test', '', now(), '{}', '{}', now(), now());
update public.profils set entreprise_id = (select b from e), est_admin = true where email = 'admin.b@rls.test';

create temp table avant as select md5(string_agg(d::text, '|' order by d.id)) as empreinte from public.dossiers d;
select tests.se_connecter('admin.b@rls.test');
select is((select count(*)::int from public.dossiers), 0, 'L''admin de B ne voit aucun dossier de A');
select is(tests.touchees($$ update public.dossiers set nom = 'piraté' where id = (select dossier_a from cible) $$), 0, '… n''en modifie aucun');
select is(tests.touchees($$ delete from public.dossiers where id = (select dossier_a from cible) $$), 0, '… n''en supprime aucun');
select throws_ok($$ insert into public.dossiers (section_id, nom, debut, fin, couleur) select section_a, 'X', '2026-01-01', '2026-01-02', '#000000' from cible $$, '42501', null, '… n''en crée pas chez A');
select throws_ok($$ insert into public.dossiers (section_id, entreprise_id, nom, debut, fin, couleur) select section_b, (select entreprise_id from public.sections limit 1), 'X', '2026-01-01', '2026-01-02', '#000000' from cible $$,
  '42501', null, '… et ne choisit pas l''entreprise');
select lives_ok($$ insert into public.dossiers (section_id, nom, debut, fin, couleur) select section_b, 'Chez B', '2026-01-01', '2026-01-02', '#000000' from cible $$, '… mais crée les siens');
select tests.sortir();
select is((select md5(string_agg(d::text, '|' order by d.id)) from public.dossiers d where nom <> 'Chez B'), (select empreinte from avant), 'Les dossiers de A n''ont pas bougé d''un caractère');
select tests.se_connecter('admin@rls.test');
select is((select count(*)::int from public.dossiers where nom = 'Chez B'), 0, 'L''admin de A ne voit pas le dossier de B');
select tests.sortir();

-- Suppression : seule l'entreprise concernée est prévenue.
update public.entreprises set derniere_suppression = null;
select tests.se_connecter('admin.b@rls.test');
delete from public.dossiers where nom = 'Chez B';
select tests.sortir();
select results_eq($$ select nom from public.entreprises where derniere_suppression is not null $$, array['Entreprise B'], 'Dossier supprimé : seule son entreprise est prévenue');

select * from finish();
rollback;
