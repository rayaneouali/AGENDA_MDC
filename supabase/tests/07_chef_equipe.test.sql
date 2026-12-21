-- =============================================================================
-- TESTS — CASE « CHEF D'ÉQUIPE » (section Opérationnel)
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- Le responsable renseigne la case ; les espaces sont nettoyés.
select tests.se_connecter('resp.op@rls.test');
select lives_ok(
  $$ update public.taches set chef_equipe = '  Karim  ' where titre = 'O1 assignée à emp.op1' $$,
  'Un responsable renseigne le chef d''équipe'
);
select is((select chef_equipe from public.taches where titre = 'O1 assignée à emp.op1'), 'Karim',
  'Le texte est nettoyé');
select lives_ok(
  $$ update public.taches set chef_equipe = '   ' where titre = 'O4 sans assigné' $$,
  'Une case vide est acceptée'
);
select is((select chef_equipe from public.taches where titre = 'O4 sans assigné'), null,
  'Une case remplie d''espaces devient vide');

-- L'employé assigné ne peut changer que le statut.
select tests.se_connecter('emp.op1@rls.test');
select throws_ok(
  $$ update public.taches set chef_equipe = 'Moi' where titre = 'O1 assignée à emp.op1' $$,
  '42501', null,
  'Sur une tâche assignée, un employé ne change pas le chef d''équipe'
);
select lives_ok(
  $$ update public.taches set statut = 'en_cours' where titre = 'O1 assignée à emp.op1' $$,
  '… mais peut toujours changer le statut'
);

-- Un employé d'une autre section ne touche à rien.
select tests.se_connecter('emp.bureau@rls.test');
update public.taches set chef_equipe = 'Intrus' where titre = 'O1 assignée à emp.op1';
reset role;
select set_config('request.jwt.claims', '', true);
select is((select chef_equipe from public.taches where titre = 'O1 assignée à emp.op1'), 'Karim',
  'Un employé d''une autre section ne peut pas modifier la case');

-- Longueur limitée.
select throws_ok(
  $$ update public.taches set chef_equipe = repeat('x', 121) where titre = 'O1 assignée à emp.op1' $$,
  '23514', null,
  '120 caractères au plus'
);

select * from finish();
rollback;
