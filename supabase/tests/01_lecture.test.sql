-- =============================================================================
-- TESTS RLS — LECTURE : qui voit quoi ?
-- Lancer : npx supabase test db
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- -----------------------------------------------------------------------------
-- Employée Bureau (emp.bureau)
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.bureau@rls.test');

select is_empty(
  $$ select 1 from public.taches where section_id = tests.section('operationnel') $$,
  'Un employé Bureau ne voit AUCUNE tâche d''Opérationnel'
);

select is_empty(
  $$ select 1 from public.taches where section_id = tests.section('projets-paralleles') $$,
  'Un employé Bureau ne voit AUCUNE tâche de Projets parallèles'
);

select results_eq(
  $$ select slug from public.sections order by slug $$,
  array['bureau'],
  'Un employé Bureau ne voit que la section Bureau'
);

select results_eq(
  $$ select titre from public.taches order by titre $$,
  array['B1 assignée à emp.bureau', 'B3 créée par emp.bureau'],
  'Un employé voit uniquement ses tâches assignées et celles qu''il a créées'
);

select is_empty(
  $$ select 1 from public.taches where titre = 'B2 assignée à emp.multi' $$,
  'Un employé ne voit PAS les tâches d''un autre employé de sa section'
);

select results_eq(
  $$ select profil_id from public.acces_sections $$,
  array[tests.id('emp.bureau@rls.test')],
  'Un employé ne voit que sa propre ligne d''accès'
);

select set_eq(
  $$ select email from public.profils $$,
  array['emp.bureau@rls.test', 'resp.bureau@rls.test', 'emp.multi@rls.test', 'admin@rls.test'],
  'Un employé voit les profils de sa section + l''admin, et personne d''autre'
);

-- -----------------------------------------------------------------------------
-- Employé Opérationnel (emp.op1)
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('emp.op1@rls.test');

select is_empty(
  $$ select 1 from public.taches where section_id in (tests.section('bureau'), tests.section('projets-paralleles')) $$,
  'Un employé Opérationnel ne voit AUCUNE tâche de Bureau ni de Projets parallèles'
);

select results_eq(
  $$ select slug from public.sections $$,
  array['operationnel'],
  'Un employé Opérationnel ne voit que la section Opérationnel'
);

select results_eq(
  $$ select titre from public.taches order by titre $$,
  array['O1 assignée à emp.op1', 'O3 créée par emp.op1'],
  'Un employé Opérationnel voit ses deux tâches'
);

select is_empty(
  $$ select 1 from public.taches where titre in ('O2 assignée à emp.op2', 'O4 sans assigné') $$,
  'Un employé ne voit ni la tâche d''un collègue ni une tâche non assignée du responsable'
);

select is_empty(
  $$ select 1 from public.profils where email = 'emp.bureau@rls.test' $$,
  'Un employé Opérationnel ne voit pas le profil d''une employée Bureau'
);

-- -----------------------------------------------------------------------------
-- Employé présent dans deux sections (Bureau + Projets parallèles)
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('emp.multi@rls.test');

select results_eq(
  $$ select slug from public.sections order by ordre $$,
  array['bureau', 'projets-paralleles'],
  'Un employé de deux sections voit ces deux sections, pas Opérationnel'
);

select results_eq(
  $$ select titre from public.taches order by titre $$,
  array['B2 assignée à emp.multi', 'P2 créée par emp.multi'],
  'Un employé de deux sections voit ses tâches dans chacune'
);

-- -----------------------------------------------------------------------------
-- Responsable Opérationnel
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('resp.op@rls.test');

select results_eq(
  $$ select titre from public.taches order by titre $$,
  array['O1 assignée à emp.op1', 'O2 assignée à emp.op2', 'O3 créée par emp.op1',
        'O4 sans assigné', 'O5 assignée au désactivé'],
  'Un responsable voit TOUTES les tâches de sa section'
);

select is_empty(
  $$ select 1 from public.taches where section_id in (tests.section('bureau'), tests.section('projets-paralleles')) $$,
  'Un responsable Opérationnel ne voit RIEN de Bureau ni de Projets parallèles'
);

select results_eq(
  $$ select slug from public.sections $$,
  array['operationnel'],
  'Un responsable Opérationnel ne voit que sa section'
);

select is(
  (select count(*)::int from public.acces_sections where section_id = tests.section('operationnel')),
  4,
  'Un responsable voit tous les accès de sa section (pour pouvoir assigner)'
);

select is_empty(
  $$ select 1 from public.acces_sections where section_id <> tests.section('operationnel') $$,
  'Un responsable ne voit pas les accès des autres sections'
);

select is_empty(
  $$ select 1 from public.profils where email in ('emp.bureau@rls.test', 'emp.projets@rls.test') $$,
  'Un responsable Opérationnel ne voit pas les profils des autres sections'
);

-- -----------------------------------------------------------------------------
-- Responsable Bureau
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('resp.bureau@rls.test');

select results_eq(
  $$ select titre from public.taches order by titre $$,
  array['B1 assignée à emp.bureau', 'B2 assignée à emp.multi', 'B3 créée par emp.bureau'],
  'Un responsable Bureau voit toutes les tâches de Bureau'
);

select is_empty(
  $$ select 1 from public.taches where section_id = tests.section('operationnel') $$,
  'Un responsable Bureau ne voit RIEN d''Opérationnel'
);

-- -----------------------------------------------------------------------------
-- Admin
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('admin@rls.test');

select is((select count(*)::int from public.taches), 11, 'L''admin voit toutes les tâches de toutes les sections');
select results_eq(
  $$ select slug from public.sections order by ordre $$,
  array['operationnel', 'bureau', 'projets-paralleles', 'dossiers'],
  'L''admin voit les 4 sections, dans l''ordre'
);
select is((select count(*)::int from public.profils where email like '%@rls.test'), 10, 'L''admin voit tous les profils');

-- -----------------------------------------------------------------------------
-- Compte désactivé, compte sans accès, visiteur non connecté
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('inactif@rls.test');

select is_empty($$ select 1 from public.taches $$, 'Un compte désactivé ne voit aucune tâche (même celles qui lui sont assignées)');
select is_empty($$ select 1 from public.sections $$, 'Un compte désactivé ne voit aucune section');
select is_empty($$ select 1 from public.profils $$, 'Un compte désactivé ne voit aucun profil');
select is_empty($$ select 1 from public.acces_sections $$, 'Un compte désactivé ne voit aucun accès');

reset role;
select tests.se_connecter('sans.acces@rls.test');

select is_empty($$ select 1 from public.taches $$, 'Un compte sans section ne voit aucune tâche');
select is_empty($$ select 1 from public.sections $$, 'Un compte sans section ne voit aucune section');

reset role;
select tests.anonyme();

select throws_ok($$ select * from public.taches $$, '42501', null, 'Un visiteur non connecté ne peut pas lire les tâches');
select throws_ok($$ select * from public.profils $$, '42501', null, 'Un visiteur non connecté ne peut pas lire les profils');
select throws_ok($$ select * from public.sections $$, '42501', null, 'Un visiteur non connecté ne peut pas lire les sections');
select throws_ok($$ select prive.est_admin() $$, '42501', null, 'Un visiteur non connecté ne peut pas appeler les fonctions internes');

reset role;
select * from finish();
rollback;
