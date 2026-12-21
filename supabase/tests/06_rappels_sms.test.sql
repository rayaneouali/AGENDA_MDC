-- =============================================================================
-- TESTS — RAPPELS SMS DES TÂCHES URGENTES
-- =============================================================================
-- 1. Qui reçoit quel rappel, et quand (rappels_a_envoyer).
-- 2. Le numéro de téléphone n'est lisible que par la personne et l'admin.
-- 3. Le journal et les fonctions d'envoi sont fermés à tout navigateur.
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- Numéros (emp.t2 a coupé les SMS ; emp.bureau n'a pas de numéro).
insert into public.coordonnees (profil_id, telephone, sms_actifs) values
  (tests.id('emp.op1@rls.test'),         '+33611111111', true),
  (tests.id('resp.op@rls.test'), '+33622222222', true),
  (tests.id('resp.bureau@rls.test'),     '+33633333333', true),
  (tests.id('emp.op2@rls.test'),         '+33644444444', false),
  (tests.id('inactif@rls.test'),        '+33655555555', true);

insert into public.taches (section_id, titre, debut, urgente, statut, assignee_id, cree_par) values
  (tests.section('operationnel'), 'U1 urgente dans 10 h',    now() + interval '10 hours',   true,  'a_faire',  tests.id('emp.op1@rls.test'), tests.id('resp.op@rls.test')),
  (tests.section('operationnel'), 'U2 urgente dans 30 min',  now() + interval '30 minutes', true,  'en_cours', tests.id('emp.op1@rls.test'), tests.id('resp.op@rls.test')),
  (tests.section('operationnel'), 'U3 urgente sans assigné', now() + interval '5 hours',    true,  'a_faire',  null,                        tests.id('resp.op@rls.test')),
  (tests.section('operationnel'), 'U4 urgente dans 3 jours', now() + interval '3 days',     true,  'a_faire',  tests.id('emp.op1@rls.test'), tests.id('resp.op@rls.test')),
  (tests.section('operationnel'), 'U5 urgente terminée',     now() + interval '2 hours',    true,  'terminee', tests.id('emp.op1@rls.test'), tests.id('resp.op@rls.test')),
  (tests.section('operationnel'), 'N1 pas urgente',          now() + interval '2 hours',    false, 'a_faire',  tests.id('emp.op1@rls.test'), tests.id('resp.op@rls.test')),
  (tests.section('operationnel'), 'U6 SMS coupés',           now() + interval '2 hours',    true,  'a_faire',  tests.id('emp.op2@rls.test'), tests.id('resp.op@rls.test')),
  (tests.section('operationnel'), 'U7 déjà commencée',       now() - interval '1 hour',     true,  'a_faire',  tests.id('emp.op1@rls.test'), tests.id('resp.op@rls.test'));

create temp view rappels_tests as
  select titre, rappel::text as rappel, telephone, section
  from public.rappels_a_envoyer()
  where titre ~ '^(U|N)[0-9]';

-- -----------------------------------------------------------------------------
-- 1. Qui reçoit quel rappel
-- -----------------------------------------------------------------------------
select results_eq(
  $$ select titre, rappel, telephone from rappels_tests order by titre, telephone $$,
  $$ values
       ('U1 urgente dans 10 h',    'veille', '+33611111111'),
       ('U2 urgente dans 30 min',  'heure',  '+33611111111'),
       ('U3 urgente sans assigné', 'veille', '+33622222222') $$,
  'Rappel « veille » sous 24 h, « heure » sous 1 h ; sans assigné : les responsables de la section'
);

select is(
  (select section from rappels_tests where titre = 'U1 urgente dans 10 h'),
  'Opérationnel',
  'Le nom de la section accompagne le rappel'
);

select is_empty(
  $$ select 1 from rappels_tests where titre in ('U4 urgente dans 3 jours', 'U5 urgente terminée', 'N1 pas urgente', 'U6 SMS coupés', 'U7 déjà commencée') $$,
  'Rien pour une tâche à plus de 24 h, terminée, non urgente, déjà commencée, ni pour qui a coupé les SMS'
);

select results_eq(
  $$ select rappel::text from public.rappels_a_envoyer(now() + interval '9 hours 30 minutes')
     where titre = 'U1 urgente dans 10 h' $$,
  $$ values ('heure') $$,
  'Une heure avant le début, c''est le rappel « heure »'
);

-- Un rappel réussi n'est pas renvoyé…
select public.noter_rappel(tests.tache('U1 urgente dans 10 h'), tests.id('emp.op1@rls.test'), 'veille',
                           (select debut from public.taches where titre = 'U1 urgente dans 10 h'), true, 'ok');
select is_empty($$ select 1 from rappels_tests where titre = 'U1 urgente dans 10 h' $$,
  'Un rappel déjà envoyé n''est pas renvoyé');

-- … sauf si la tâche est déplacée (nouvelle heure de début).
update public.taches set debut = debut + interval '2 hours' where titre = 'U1 urgente dans 10 h';
select isnt_empty($$ select 1 from rappels_tests where titre = 'U1 urgente dans 10 h' $$,
  'Une tâche déplacée déclenche de nouveau ses rappels');

-- Un échec est retenté, au plus 3 fois.
select public.noter_rappel(tests.tache('U2 urgente dans 30 min'), tests.id('emp.op1@rls.test'), 'heure',
                           (select debut from public.taches where titre = 'U2 urgente dans 30 min'), false, 'erreur 1');
select isnt_empty($$ select 1 from rappels_tests where titre = 'U2 urgente dans 30 min' $$,
  'Après un échec, le rappel est retenté');
select public.noter_rappel(tests.tache('U2 urgente dans 30 min'), tests.id('emp.op1@rls.test'), 'heure',
                           (select debut from public.taches where titre = 'U2 urgente dans 30 min'), false, 'erreur 2');
select public.noter_rappel(tests.tache('U2 urgente dans 30 min'), tests.id('emp.op1@rls.test'), 'heure',
                           (select debut from public.taches where titre = 'U2 urgente dans 30 min'), false, 'erreur 3');
select is_empty($$ select 1 from rappels_tests where titre = 'U2 urgente dans 30 min' $$,
  'Après 3 échecs, on n''insiste plus');
select is((select tentatives::int from public.rappels_envoyes where tache_id = tests.tache('U2 urgente dans 30 min')), 3,
  'Les tentatives sont comptées');

-- Une tâche assignée à un compte désactivé (qui a pourtant un numéro) ne déclenche rien.
update public.taches set urgente = true, debut = now() + interval '3 hours' where titre = 'O5 assignée au désactivé';
select is_empty($$ select 1 from public.rappels_a_envoyer() where titre = 'O5 assignée au désactivé' $$,
  'Aucun SMS vers un compte désactivé');

-- Le numéro doit être au format international.
select throws_ok(
  $$ update public.coordonnees set telephone = '06 12 34 56 78' where profil_id = tests.id('emp.op1@rls.test') $$,
  '23514', null,
  'Le numéro est enregistré au format international (+33…)'
);

-- -----------------------------------------------------------------------------
-- 2. Le numéro : la personne elle-même et l'admin seulement
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.op1@rls.test');

select results_eq(
  $$ select telephone from public.coordonnees $$,
  $$ values ('+33611111111'::text) $$,
  'Un employé ne voit que son propre numéro'
);

select lives_ok(
  $$ update public.coordonnees set telephone = '+33699999999', sms_actifs = false where profil_id = tests.id('emp.op1@rls.test') $$,
  'Chacun peut changer son numéro et couper ses SMS'
);

select lives_ok(
  $$ update public.coordonnees set telephone = '+33600000000' where profil_id = tests.id('resp.bureau@rls.test') $$,
  '(tentative sur le numéro d''un autre : aucune ligne touchée)'
);

select throws_ok(
  $$ insert into public.coordonnees (profil_id, telephone) values (tests.id('emp.bureau@rls.test'), '+33600000000') $$,
  '42501', null,
  'Un employé ne peut pas enregistrer le numéro de quelqu''un d''autre'
);

select tests.se_connecter('resp.op@rls.test');
select is_empty(
  $$ select 1 from public.coordonnees where profil_id <> tests.id('resp.op@rls.test') $$,
  'Un responsable ne voit pas les numéros de son équipe'
);

-- -----------------------------------------------------------------------------
-- 3. Journal et fonctions d'envoi : fermés aux navigateurs
-- -----------------------------------------------------------------------------
select throws_ok($$ select * from public.rappels_envoyes $$, '42501', null,
  'Le journal des SMS est inaccessible depuis l''application');
select throws_ok($$ select * from public.rappels_a_envoyer() $$, '42501', null,
  'La liste des rappels (avec les numéros) est inaccessible depuis l''application');
select throws_ok(
  $$ select public.noter_rappel(tests.tache('U1 urgente dans 10 h'), tests.id('emp.op1@rls.test'), 'veille', now(), true, null) $$,
  '42501', null,
  'Impossible de marquer un rappel comme envoyé depuis l''application'
);

select tests.anonyme();
select throws_ok($$ select * from public.coordonnees $$, '42501', null,
  'Un visiteur non connecté ne voit aucun numéro');

-- -----------------------------------------------------------------------------
-- L'admin voit et modifie tous les numéros
-- -----------------------------------------------------------------------------
select tests.se_connecter('admin@rls.test');

select is((select telephone from public.coordonnees where profil_id = tests.id('resp.bureau@rls.test')), '+33633333333',
  'Le numéro d''un autre n''a pas été modifié par l''employé');

select lives_ok(
  $$ insert into public.coordonnees (profil_id, telephone) values (tests.id('emp.bureau@rls.test'), '+33677777777') $$,
  'L''admin peut enregistrer le numéro de n''importe qui'
);

select is((select count(*)::int from public.coordonnees), 6, 'L''admin voit tous les numéros');

select * from finish();
rollback;
