-- =============================================================================
-- TESTS — CASE « OBSERVATIONS » (toutes les sections)
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- Disponible dans chaque section, retours à la ligne conservés.
select tests.se_connecter('admin@rls.test');
select lives_ok(
  $$ update public.taches set observations = E'  Accès par le quai 2.\nPrévoir des gants.  '
     where titre in ('O1 assignée à emp.op1', 'B1 assignée à emp.bureau', 'P1 assignée à emp.projets') $$,
  'Observations possibles dans les trois sections'
);
select is((select observations from public.taches where titre = 'B1 assignée à emp.bureau'), E'Accès par le quai 2.\nPrévoir des gants.',
  'Le texte est nettoyé aux extrémités, les retours à la ligne restent');
select is((select count(*)::int from public.taches where observations is not null and titre ~ '^(O1|B1|P1) '), 3,
  'Les trois tâches ont leurs observations');

-- Un employé crée une tâche avec des observations.
select tests.se_connecter('emp.projets@rls.test');
select lives_ok(
  $$ insert into public.taches (section_id, titre, debut, observations, assignee_id)
     values (tests.section('projets-paralleles'), 'Tâche avec observations', now() + interval '1 day', 'Note de l''employé', tests.id('emp.projets@rls.test')) $$,
  'Un employé peut écrire des observations sur sa propre tâche'
);

-- L'employé assigné ne peut changer que le statut.
select tests.se_connecter('emp.op1@rls.test');
select throws_ok(
  $$ update public.taches set observations = 'Changé' where titre = 'O1 assignée à emp.op1' $$,
  '42501', null,
  'Sur une tâche assignée, un employé ne change pas les observations'
);

-- Longueur limitée.
reset role;
select set_config('request.jwt.claims', '', true);
select throws_ok(
  $$ update public.taches set observations = repeat('x', 2001) where titre = 'O1 assignée à emp.op1' $$,
  '23514', null,
  '2000 caractères au plus'
);

select * from finish();
rollback;
