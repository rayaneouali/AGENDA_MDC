-- =============================================================================
-- TESTS RLS — FONCTIONS ADMIN : rôles, accès aux sections, profils
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- -----------------------------------------------------------------------------
-- Un employé ne peut pas toucher aux rôles ni aux accès
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.op1@rls.test');

select throws_ok(
  $$ insert into public.acces_sections (profil_id, section_id, role)
     values (tests.id('emp.op1@rls.test'), tests.section('bureau'), 'employe') $$,
  '42501', null,
  'Un employé ne peut pas s''ajouter à une section'
);

update public.acces_sections set role = 'responsable' where profil_id = tests.id('emp.op1@rls.test');
delete from public.acces_sections where profil_id = tests.id('emp.op2@rls.test');

select throws_ok(
  $$ update public.profils set est_admin = true where id = tests.id('emp.op1@rls.test') $$,
  '42501', null,
  'Un employé ne peut pas se nommer admin'
);

select throws_ok(
  $$ update public.profils set actif = false where id = tests.id('emp.op2@rls.test') $$,
  '42501', null,
  'Un employé ne peut pas désactiver un compte'
);

select lives_ok(
  $$ update public.profils set nom = 'Lucas B.' where id = tests.id('emp.op1@rls.test') $$,
  'Un employé peut modifier son propre nom'
);

update public.profils set nom = 'Renommé par emp.op1' where id = tests.id('emp.op2@rls.test');

reset role;
select is((select role::text from public.acces_sections where profil_id = tests.id('emp.op1@rls.test')), 'employe',
  'Un employé ne peut pas modifier son propre rôle');
select is((select count(*)::int from public.acces_sections where profil_id = tests.id('emp.op2@rls.test')), 1,
  'Un employé ne peut pas retirer l''accès d''un collègue');
select isnt((select nom from public.profils where id = tests.id('emp.op2@rls.test')), 'Renommé par emp.op1',
  'Un employé ne peut pas modifier le nom d''un autre');

-- -----------------------------------------------------------------------------
-- Un responsable n'a pas accès aux fonctions admin
-- -----------------------------------------------------------------------------
select tests.se_connecter('resp.op@rls.test');

select throws_ok(
  $$ insert into public.acces_sections (profil_id, section_id, role)
     values (tests.id('emp.bureau@rls.test'), tests.section('operationnel'), 'employe') $$,
  '42501', null,
  'Un responsable ne peut pas ajouter quelqu''un à sa section'
);

update public.acces_sections set role = 'responsable' where profil_id = tests.id('emp.op1@rls.test');
delete from public.acces_sections where profil_id = tests.id('emp.op2@rls.test');

select throws_ok(
  $$ update public.profils set est_admin = true where id = tests.id('resp.op@rls.test') $$,
  '42501', null,
  'Un responsable ne peut pas se nommer admin'
);

reset role;
select is((select role::text from public.acces_sections where profil_id = tests.id('emp.op1@rls.test')), 'employe',
  'Un responsable ne peut pas changer le rôle d''un employé');
select is((select count(*)::int from public.acces_sections where profil_id = tests.id('emp.op2@rls.test')), 1,
  'Un responsable ne peut pas retirer l''accès d''un employé');

-- -----------------------------------------------------------------------------
-- L'admin gère les accès, section par section
-- -----------------------------------------------------------------------------
select tests.se_connecter('admin@rls.test');

select lives_ok(
  $$ update public.acces_sections set role = 'responsable'
     where profil_id = tests.id('emp.op1@rls.test') and section_id = tests.section('operationnel') $$,
  'L''admin peut changer un rôle en un clic'
);

select lives_ok(
  $$ insert into public.acces_sections (profil_id, section_id, role)
     values (tests.id('emp.projets@rls.test'), tests.section('bureau'), 'employe') $$,
  'L''admin peut donner accès à une section'
);

select lives_ok(
  $$ delete from public.acces_sections
     where profil_id = tests.id('emp.op2@rls.test') and section_id = tests.section('operationnel') $$,
  'L''admin peut retirer l''accès à une section'
);

select throws_ok(
  $$ update public.profils set est_admin = true where id = tests.id('emp.projets@rls.test') $$,
  '42501', null,
  'Même l''admin ne peut pas nommer un autre admin via l''API (uniquement par script)'
);

select throws_ok(
  $$ insert into public.sections (slug, nom, couleur) values ('pirate', 'Pirate', '#000000') $$,
  '42501', null,
  'Même l''admin ne crée pas de section depuis l''application (uniquement par migration)'
);

-- -----------------------------------------------------------------------------
-- Conséquences des changements de droits
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('emp.op1@rls.test');
select is((select count(*)::int from public.taches where section_id = tests.section('operationnel')), 5,
  'Passé responsable, emp.op1 voit maintenant tout Opérationnel');
select is((select origine::text from public.taches where titre = 'O3 créée par emp.op1'), 'employe',
  'Ses anciennes tâches gardent le marqueur « créée par un employé » (origine figée)');

reset role;
select tests.se_connecter('emp.op2@rls.test');
select is_empty($$ select 1 from public.taches $$,
  'Accès retiré : emp.op2 ne voit plus aucune tâche d''Opérationnel');

reset role;
select tests.se_connecter('emp.projets@rls.test');
select results_eq(
  $$ select slug from public.sections order by ordre $$,
  array['bureau', 'projets-paralleles'],
  'Accès ajouté : emp.projets voit maintenant Bureau en plus de Projets parallèles'
);

reset role;
update public.profils set actif = false where id = tests.id('emp.bureau@rls.test');
select tests.se_connecter('emp.bureau@rls.test');
select is_empty($$ select 1 from public.taches $$,
  'Compte désactivé : plus aucune tâche visible, même avec une connexion encore ouverte');

reset role;
select * from finish();
rollback;
