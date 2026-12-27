-- =============================================================================
-- TESTS — NOS GARS ET LEURS JOURS TRAVAILLÉS : qui voit, qui coche, ce que la base refuse
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

create function tests.sortir() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end; $$;
create function tests.dossier(p_nom text) returns uuid
language sql stable security definer as $$ select id from public.dossiers where nom = p_nom $$;
create function tests.gars(p_nom text) returns uuid
language sql stable security definer as $$ select id from public.equipiers where nom = p_nom $$;
create function tests.auj() returns date language sql stable as $$ select (now() at time zone 'Europe/Paris')::date $$;
create function tests.touchees(p_sql text) returns integer language plpgsql as $$
declare n integer; begin execute p_sql; get diagnostics n = row_count; return n; end; $$;
create function tests.prevoir(p_dossier text, p_gars text) returns text language sql as $$
  select format('insert into public.dossiers_equipe (dossier_id, equipier_id) values (%L, %L)', tests.dossier(p_dossier), tests.gars(p_gars)) $$;
grant execute on all functions in schema tests to authenticated, anon;

insert into public.acces_sections (profil_id, section_id, role) values
  (tests.id('emp.op1@rls.test'),    tests.section('dossiers'), 'responsable'),
  (tests.id('emp.bureau@rls.test'), tests.section('dossiers'), 'employe'),
  (tests.id('inactif@rls.test'),    tests.section('dossiers'), 'responsable');

-- -----------------------------------------------------------------------------
-- Le responsable des dossiers : la liste, le chef, les jours
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.op1@rls.test');
insert into public.dossiers (section_id, nom, debut, fin, couleur) values
  (tests.section('dossiers'), 'D1', tests.auj() - 10, tests.auj() + 10, '#8052ff'),
  (tests.section('dossiers'), 'D2', tests.auj() - 10, tests.auj() + 10, '#4c9dff');
select lives_ok($$ insert into public.equipiers (nom) values ('  Karim   Benali '), ('Lucas'), ('Ali') $$, 'Le responsable ajoute des gars, sans créer de compte');
select is((select count(*)::int from public.equipiers where nom = 'Karim Benali'), 1, 'Les espaces en trop sont retirés');
select throws_ok($$ insert into public.equipiers (nom) values ('karim benali') $$, '23505', null, 'Le même nom, même en minuscules, n''est pas créé deux fois');
select throws_ok($$ insert into public.equipiers (nom) values ('   ') $$, '23514', null, 'Un gars a un nom');

select is(tests.touchees($$ update public.dossiers set chef_id = tests.gars('Karim Benali') where nom = 'D1' $$), 1, 'Choisir le chef d''équipe dans la liste');
select is(tests.touchees($$ update public.dossiers set chef_id = null where nom = 'D1' $$) + tests.touchees($$ update public.dossiers set chef_id = tests.gars('Lucas') where nom = 'D1' $$), 2, 'Retirer le chef, en choisir un autre');
select throws_ok($$ update public.dossiers set chef_id = gen_random_uuid() where nom = 'D1' $$, '23503', null, 'Le chef est forcément dans la liste');

select lives_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour)
  select tests.dossier('D1'), g, tests.auj() - n from unnest(array[tests.gars('Karim Benali'), tests.gars('Lucas')]) g, generate_series(0, 4) n $$, 'Cocher 5 jours pour 2 personnes');
select is((select count(*)::int from public.jours_travailles where coche_par = tests.id('emp.op1@rls.test') and entreprise_id is not null), 10, 'Qui a coché et l''entreprise sont remplis par la base');
select lives_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour) values (tests.dossier('D1'), tests.gars('Lucas'), tests.auj()) on conflict do nothing $$, 'Cocher deux fois le même jour ne compte qu''une fois');
select is((select count(*)::int from public.jours_travailles), 10, '… toujours 10 jours');
select throws_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour) values (tests.dossier('D2'), tests.gars('Lucas'), tests.auj()) $$, '23505', null, 'Déjà coché ce jour-là : impossible sur un autre dossier');
select throws_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour) values (tests.dossier('D2'), tests.gars('Ali'), tests.auj()), (tests.dossier('D2'), tests.gars('Lucas'), tests.auj()) on conflict (dossier_id, equipier_id, jour) do nothing $$, '23505', null, '… même dans un lot');
select is((select count(*)::int from public.jours_travailles), 10, '… et le lot entier est refusé');
select lives_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour) values (tests.dossier('D2'), tests.gars('Lucas'), tests.auj() - 6) $$, 'Un autre jour, il peut être sur un autre dossier');
select is(tests.touchees($$ delete from public.jours_travailles where dossier_id = tests.dossier('D2') $$), 1, 'Décocher');

-- -----------------------------------------------------------------------------
-- L'équipe prévue, avant le début du chantier
-- -----------------------------------------------------------------------------
insert into public.dossiers (section_id, nom, debut, fin, couleur) values
  (tests.section('dossiers'), 'P1', tests.auj() + 5, tests.auj() + 20, '#8052ff'),
  (tests.section('dossiers'), 'P2', tests.auj() + 20, tests.auj() + 30, '#4c9dff'),
  (tests.section('dossiers'), 'P3', tests.auj() + 21, tests.auj() + 30, '#2fcf9b');
select lives_ok(tests.prevoir('P1', 'Lucas'), 'Prévoir un gars avant le début, même s''il est encore sur un dossier en cours');
select lives_ok(tests.prevoir('P1', 'Ali'), '… et un autre');
select is((select count(*)::int from public.jours_travailles), 10, 'Prévoir ne compte aucun jour travaillé');
select throws_ok(tests.prevoir('P2', 'Lucas'), '23514', 'Lucas est déjà prévu sur « P1 » à ces dates.', 'Un seul jour en commun suffit : refusé, et on dit où il est');
select lives_ok(tests.prevoir('P3', 'Lucas'), 'Il peut enchaîner sur un dossier qui commence après');
select throws_ok($$ update public.dossiers set debut = tests.auj() + 19 where nom = 'P3' $$, '23514', 'Lucas est déjà prévu sur « P1 » à ces dates.', 'Déplacer un dossier ne crée pas de doublon');
select lives_ok($$ update public.dossiers set fin = tests.auj() + 25 where nom = 'D1' $$, 'Prolonger un dossier en cours reste possible');
select is(tests.touchees($$ update public.dossiers set fin = tests.auj() + 10 where nom = 'D1' $$), 1, '… et le raccourcir');
select is(tests.touchees($$ delete from public.dossiers_equipe where dossier_id = tests.dossier('P1') and equipier_id = tests.gars('Lucas') $$), 1, 'Le retirer de l''équipe prévue');
select lives_ok(tests.prevoir('P2', 'Karim Benali'), 'Un gars libre se prévoit');
select lives_ok($$ delete from public.dossiers where nom in ('P2', 'P3') $$, 'Supprimer un dossier à venir emporte son équipe prévue');
select results_eq($$ select tests.dossier('P1'), tests.gars('Ali') $$, $$ select dossier_id, equipier_id from public.dossiers_equipe $$, '… et seulement la sienne');

-- -----------------------------------------------------------------------------
-- Ce que la base refuse, même à l'admin
-- -----------------------------------------------------------------------------
select tests.se_connecter('admin@rls.test');
select is((select count(*)::int from public.jours_travailles), 10, 'L''admin voit tous les jours');
select throws_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour) values (tests.dossier('D1'), tests.gars('Lucas'), tests.auj() + 1) $$, '23514', null, 'Un jour à venir ne se coche pas');
select throws_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour) values (tests.dossier('D1'), tests.gars('Lucas'), tests.auj() - 11) $$, '23514', null, 'Un jour hors du dossier ne se coche pas');
select throws_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour) values (tests.dossier('D1'), gen_random_uuid(), tests.auj()) $$, '23503', null, 'On ne coche que quelqu''un de la liste');
select throws_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour, coche_par) values (tests.dossier('D1'), tests.gars('Lucas'), tests.auj() - 6, tests.id('emp.op2@rls.test')) $$, '42501', null, 'On ne coche pas au nom d''un autre');
select throws_ok($$ update public.jours_travailles set jour = jour - 1 $$, '42501', null, 'Un jour coché ne se modifie pas : il se décoche');
select throws_ok($$ delete from public.equipiers where nom = 'Lucas' $$, '42501', null, 'Un gars ne se supprime pas : ses jours seraient perdus');
select throws_ok($$ update public.dossiers set debut = tests.auj() - 3 where nom = 'D1' $$, '23514', null, 'Raccourcir un dossier ne perd aucun jour travaillé (début)');
select throws_ok($$ update public.dossiers set debut = tests.auj() - 10, fin = tests.auj() - 1 where nom = 'D1' $$, '23514', null, '… ni par la fin');
select lives_ok($$ update public.dossiers set debut = tests.auj() - 4, fin = tests.auj() where nom = 'D1' $$, '… mais on ajuste aux jours travaillés');
select is(tests.touchees($$ update public.equipiers set actif = false where nom = 'Ali' $$), 1, 'Retirer un gars de la liste');
select is(tests.touchees($$ update public.equipiers set nom = 'Karim B.' where nom = 'Karim Benali' $$), 1, 'Corriger un nom');
select is((select count(*)::int from public.jours_travailles where equipier_id = tests.gars('Karim B.')), 5, '… garde ses jours');

-- -----------------------------------------------------------------------------
-- Employé des dossiers : le nom des chefs, jamais les jours ni le reste de la liste
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.bureau@rls.test');
select results_eq($$ select d.nom, e.nom from public.dossiers d left join public.equipiers e on e.id = d.chef_id order by d.nom $$, $$ values ('D1', 'Lucas'), ('D2', null::text), ('P1', null) $$, 'L''employé voit le chef de chaque dossier');
select is((select count(*)::int from public.equipiers), 1, '… mais pas le reste de la liste');
select is((select count(*)::int from public.jours_travailles), 0, 'L''employé ne voit aucun jour travaillé');
select is((select count(*)::int from public.dossiers_equipe), 0, '… ni les équipes prévues');
select tests.sortir();

create table tests.empreinte as select (select md5(string_agg(j::text, '|' order by j)) from public.jours_travailles j) as jours,
  (select md5(string_agg(d::text, '|' order by d.id)) from public.dossiers d) as dossiers, (select md5(string_agg(g::text, '|' order by g)) from public.equipiers g) as gars, (select md5(string_agg(m::text, '|' order by m)) from public.dossiers_equipe m) as equipes;

-- Employé, ou personne sans accès : aucune écriture, même en appelant l'API directement.
create function tests.sans_droit(p_email text) returns setof text language plpgsql as $$
begin
  perform tests.se_connecter(p_email);
  return next is((select count(*)::int from public.jours_travailles), 0, p_email || ' ne lit aucun jour');
  return next throws_ok($q$ insert into public.equipiers (nom) values ('Intrus') $q$, null, null, p_email || ' n''ajoute personne');
  return next is(tests.touchees($q$ update public.equipiers set nom = 'x' || nom $q$), 0, p_email || ' ne renomme personne');
  return next is(tests.touchees($q$ update public.dossiers set chef_id = null $q$), 0, p_email || ' ne change pas le chef');
  return next throws_ok($q$ insert into public.jours_travailles (dossier_id, equipier_id, jour) values (tests.dossier('D1'), tests.gars('Lucas'), tests.auj() - 2) $q$, null, null, p_email || ' ne coche rien');
  return next is(tests.touchees($q$ delete from public.jours_travailles $q$), 0, p_email || ' ne décoche rien');
  return next is((select count(*)::int from public.dossiers_equipe), 0, p_email || ' ne voit aucune équipe prévue');
  return next throws_ok($q$ insert into public.dossiers_equipe (dossier_id, equipier_id) values (tests.dossier('P1'), tests.gars('Lucas')) $q$, null, null, p_email || ' ne prévoit personne');
  return next is(tests.touchees($q$ delete from public.dossiers_equipe $q$), 0, p_email || ' ne retire personne d''une équipe');
  perform tests.sortir();
end; $$;
grant execute on all functions in schema tests to authenticated;
select tests.sans_droit(x) from unnest(array['emp.bureau@rls.test', 'resp.op@rls.test', 'sans.acces@rls.test', 'inactif@rls.test']) x;
create function tests.rien_vu(p_email text) returns setof text language plpgsql as $$
begin
  perform tests.se_connecter(p_email);
  return next is((select count(*)::int from public.equipiers), 0, p_email || ' ne voit aucun nom');
  perform tests.sortir();
end; $$;
grant execute on all functions in schema tests to authenticated;
select tests.rien_vu(x) from unnest(array['resp.op@rls.test', 'sans.acces@rls.test', 'inactif@rls.test']) x;
select tests.anonyme();
select throws_ok(format('select 1 from public.%I', t), '42501', null, 'Un visiteur n''a aucun droit sur ' || t) from unnest(array['equipiers', 'dossiers_equipe', 'jours_travailles']) t;
select tests.sortir();

-- -----------------------------------------------------------------------------
-- Deux entreprises : aucun mélange
-- -----------------------------------------------------------------------------
create temp table e as select id as a, null::uuid as b from public.entreprises;
update e set b = public.creer_entreprise('Entreprise B', (select a from e));
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', 'admin.b@rls.test', '', now(), '{}', '{}', now(), now());
update public.profils set entreprise_id = (select b from e), est_admin = true where email = 'admin.b@rls.test';
create temp table cible as select tests.dossier('D1') as dossier_a, tests.dossier('P1') as prevu_a, tests.gars('Lucas') as gars_a,
  (select id from public.sections where genre = 'dossiers' and entreprise_id = (select b from e)) as section_b;
grant select on cible to authenticated;
create table tests.prevus_a as select equipier_id from public.dossiers_equipe;
grant select on tests.prevus_a to authenticated;

select tests.se_connecter('admin.b@rls.test');
insert into public.dossiers (section_id, nom, debut, fin, couleur) select section_b, n, tests.auj() + d, tests.auj() + f, '#000000' from cible, (values ('Chez B', -5, 0), ('Bientôt chez B', 6, 9)) x(n, d, f);
select lives_ok($$ insert into public.equipiers (nom) values ('Lucas') $$, 'B peut avoir son propre Lucas');
select is((select count(*)::int from public.equipiers), 1, 'L''admin de B ne voit que ses gars');
select is((select count(*)::int from public.jours_travailles), 0, '… et aucun jour de A');
select throws_ok($$ update public.dossiers set chef_id = (select gars_a from cible) where nom = 'Chez B' $$, '23503', null, 'Un gars de A ne devient pas chef chez B');
select throws_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour) select tests.dossier('Chez B'), gars_a, tests.auj() from cible $$, '23503', null, 'Un gars de A ne se coche pas chez B');
select throws_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour) select dossier_a, e.id, tests.auj() from cible, public.equipiers e $$, '42501', null, 'Un gars de B ne se coche pas chez A');
select is((select count(*)::int from public.dossiers_equipe), 0, 'B ne voit aucune équipe prévue de A');
select throws_ok($$ insert into public.dossiers_equipe (dossier_id, equipier_id) select tests.dossier('Bientôt chez B'), (select equipier_id from tests.prevus_a) from cible $$, '23503', null, 'Un gars de A n''est pas prévu chez B, et B n''apprend pas qu''il est déjà pris');
select throws_ok($$ insert into public.dossiers_equipe (dossier_id, equipier_id) select prevu_a, gars_a from cible $$, '42501', null, 'B ne prévoit personne chez A');
select is(tests.touchees($$ delete from public.dossiers_equipe where dossier_id = (select prevu_a from cible) $$), 0, 'B ne retire personne chez A');
select throws_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour) select dossier_a, gars_a, tests.auj() - 2 from cible $$, '42501', null, 'B ne coche rien chez A');
select throws_ok($$ insert into public.jours_travailles (dossier_id, equipier_id, jour) select dossier_a, gars_a, '1999-01-01' from cible $$, '42501', null, '… et n''apprend rien sur les dates du dossier de A');
select is(tests.touchees($$ delete from public.jours_travailles where dossier_id = (select dossier_a from cible) $$) + tests.touchees($$ update public.dossiers set chef_id = null where id = (select dossier_a from cible) $$)
  + tests.touchees($$ update public.equipiers set nom = 'piraté' where id = (select gars_a from cible) $$), 0, 'B n''efface et ne renomme rien chez A');
select tests.sortir();
delete from public.dossiers where nom in ('Chez B', 'Bientôt chez B');
delete from public.equipiers where entreprise_id = (select b from e);
select results_eq($$ select (select md5(string_agg(j::text, '|' order by j)) from public.jours_travailles j), (select md5(string_agg(d::text, '|' order by d.id)) from public.dossiers d), (select md5(string_agg(g::text, '|' order by g)) from public.equipiers g), (select md5(string_agg(m::text, '|' order by m)) from public.dossiers_equipe m) $$,
  $$ select jours, dossiers, gars, equipes from tests.empreinte $$, 'Après toutes ces tentatives, rien n''a bougé chez A');

-- -----------------------------------------------------------------------------
-- Effacements : l'entreprise est prévenue, et seuls les jours concernés partent
-- -----------------------------------------------------------------------------
update public.entreprises set derniere_suppression = null;
select tests.se_connecter('emp.op1@rls.test');
select is(tests.touchees($$ delete from public.jours_travailles where equipier_id = tests.gars('Lucas') and jour = tests.auj() $$), 1, 'Le responsable décoche un jour');
select tests.sortir();
select results_eq($$ select id from public.entreprises where derniere_suppression is not null $$, $$ select a from e $$, 'Seule l''entreprise A est prévenue');
select tests.se_connecter('emp.op1@rls.test');
select is(tests.touchees($$ delete from public.dossiers where nom = 'D1' $$), 1, 'Supprimer le dossier');
select is((select count(*)::int from public.jours_travailles), 0, '… efface ses jours');
select is((select count(*)::int from public.equipiers), 3, '… mais les gars restent dans la liste');
select tests.sortir();

select * from finish();
rollback;
