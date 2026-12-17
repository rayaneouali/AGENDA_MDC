-- =============================================================================
-- TESTS RLS — ÉCRITURE : qui peut créer / modifier / supprimer quoi ?
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- -----------------------------------------------------------------------------
-- Employé Opérationnel (emp.op1)
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.op1@rls.test');

select lives_ok(
  $$ insert into public.taches (section_id, titre, debut, assignee_id)
     values (tests.section('operationnel'), 'Créée par emp.op1 pour lui-même', now(), tests.id('emp.op1@rls.test')) $$,
  'Un employé peut créer une tâche pour lui-même'
);

select lives_ok(
  $$ insert into public.taches (section_id, titre, debut)
     values (tests.section('operationnel'), 'Créée par emp.op1 sans assigné', now()) $$,
  'Un employé peut créer une tâche avec seulement titre + date de début'
);

select results_eq(
  $$ select cree_par, origine::text from public.taches where titre = 'Créée par emp.op1 pour lui-même' $$,
  $$ values (tests.id('emp.op1@rls.test'), 'employe') $$,
  '« Créée par » est rempli automatiquement et l''origine vaut « employé »'
);

select throws_ok(
  $$ insert into public.taches (section_id, titre, debut, cree_par)
     values (tests.section('operationnel'), 'Usurpation', now(), tests.id('resp.op@rls.test')) $$,
  '42501', null,
  'Un employé ne peut pas choisir le champ « créée par »'
);

select throws_ok(
  $$ insert into public.taches (section_id, titre, debut, origine)
     values (tests.section('operationnel'), 'Fausse origine', now(), 'encadrement') $$,
  '42501', null,
  'Un employé ne peut pas choisir l''origine (le marqueur « créée par un employé »)'
);

select throws_ok(
  $$ insert into public.taches (section_id, titre, debut)
     values (tests.section('bureau'), 'Intrusion Bureau', now()) $$,
  '42501', null,
  'Un employé Opérationnel ne peut pas créer de tâche dans Bureau'
);

select throws_ok(
  $$ insert into public.taches (section_id, titre, debut, assignee_id)
     values (tests.section('operationnel'), 'Pour un collègue', now(), tests.id('emp.op2@rls.test')) $$,
  '42501', null,
  'Un employé ne peut pas assigner une tâche à un autre employé'
);

select lives_ok(
  $$ update public.taches set statut = 'en_cours' where titre = 'O1 assignée à emp.op1' $$,
  'Un employé peut changer le statut d''une tâche qui lui est assignée'
);

select throws_ok(
  $$ update public.taches set titre = 'Titre modifié' where titre = 'O1 assignée à emp.op1' $$,
  '42501', 'Sur une tâche qui vous a été assignée, vous ne pouvez changer que le statut.',
  'Un employé ne peut changer QUE le statut d''une tâche assignée par le responsable'
);

select throws_ok(
  $$ update public.taches set debut = now() + interval '5 day' where titre = 'O1 assignée à emp.op1' $$,
  '42501', 'Sur une tâche qui vous a été assignée, vous ne pouvez changer que le statut.',
  'Un employé ne peut pas déplacer dans le calendrier (glisser-déposer) une tâche assignée par le responsable'
);

select throws_ok(
  $$ update public.taches set assignee_id = null where titre = 'O1 assignée à emp.op1' $$,
  '42501', null,
  'Un employé ne peut pas se retirer une tâche assignée par le responsable'
);

select lives_ok(
  $$ update public.taches set titre = 'O3 renommée', client = 'Client ajouté', urgente = true,
                              debut = now() + interval '4 day'
     where titre = 'O3 créée par emp.op1' $$,
  'Un employé peut modifier entièrement (et déplacer) une tâche qu''il a créée'
);

select throws_ok(
  $$ update public.taches set assignee_id = tests.id('emp.op2@rls.test') where titre = 'O3 renommée' $$,
  '42501', null,
  'Un employé ne peut pas réassigner sa tâche à un collègue'
);

select throws_ok(
  $$ update public.taches set cree_par = tests.id('emp.op2@rls.test') where titre = 'O3 renommée' $$,
  '42501', null,
  'Personne ne peut modifier « créée par » via l''API'
);

select throws_ok(
  $$ update public.taches set section_id = tests.section('bureau') where titre = 'O3 renommée' $$,
  '42501', null,
  'Un employé ne peut pas déplacer une tâche vers une autre section'
);

-- Tentatives sur des tâches hors de son périmètre : aucune ligne touchée.
update public.taches set titre = 'piraté' where titre in ('O2 assignée à emp.op2', 'B1 assignée à emp.bureau', 'O4 sans assigné');
delete from public.taches where titre in ('O3 renommée', 'O1 assignée à emp.op1', 'O2 assignée à emp.op2');

reset role;
select is((select count(*)::int from public.taches where titre = 'piraté'), 0,
  'Un employé ne peut pas modifier les tâches d''un autre employé ni d''une autre section');
select is((select count(*)::int from public.taches where titre in ('O3 renommée', 'O1 assignée à emp.op1', 'O2 assignée à emp.op2')), 3,
  'Un employé ne peut supprimer aucune tâche (il passe la tâche en « annulée »)');
select is((select statut::text from public.taches where titre = 'O1 assignée à emp.op1'), 'en_cours',
  'Le changement de statut de l''employé a bien été enregistré');

-- -----------------------------------------------------------------------------
-- Responsable Opérationnel
-- -----------------------------------------------------------------------------
select tests.se_connecter('resp.op@rls.test');

select lives_ok(
  $$ insert into public.taches (section_id, titre, debut, assignee_id, urgente)
     values (tests.section('operationnel'), 'Créée par le responsable', now(), tests.id('emp.op2@rls.test'), true) $$,
  'Un responsable peut créer une tâche et l''assigner à un employé de sa section'
);

select is((select origine::text from public.taches where titre = 'Créée par le responsable'), 'encadrement',
  'Une tâche créée par un responsable a l''origine « encadrement »');

select throws_ok(
  $$ insert into public.taches (section_id, titre, debut, assignee_id)
     values (tests.section('operationnel'), 'Pour quelqu''un du Bureau', now(), tests.id('emp.bureau@rls.test')) $$,
  '23514', 'La personne assignée n''a pas accès à cette section.',
  'Un responsable ne peut pas assigner une tâche à quelqu''un qui n''a pas accès à la section'
);

select throws_ok(
  $$ insert into public.taches (section_id, titre, debut)
     values (tests.section('bureau'), 'Intrusion Bureau', now()) $$,
  '42501', null,
  'Un responsable Opérationnel ne peut pas créer de tâche dans Bureau'
);

select lives_ok(
  $$ update public.taches set titre = 'O3 modifiée par le responsable', assignee_id = tests.id('emp.op2@rls.test'),
                              debut = now() + interval '6 day'
     where titre = 'O3 renommée' $$,
  'Un responsable peut modifier, déplacer et réassigner une tâche créée par un employé'
);

select is((select origine::text from public.taches where titre = 'O3 modifiée par le responsable'), 'employe',
  'Le marqueur « créée par un employé » reste figé même après modification par le responsable');

select throws_ok(
  $$ update public.taches set section_id = tests.section('bureau') where titre = 'O4 sans assigné' $$,
  '42501', null,
  'Un responsable d''une seule section ne peut pas envoyer une tâche dans une autre section'
);

select lives_ok(
  $$ delete from public.taches where titre = 'O4 sans assigné' $$,
  'Un responsable peut supprimer une tâche de sa section'
);

update public.taches set titre = 'piraté' where titre = 'B1 assignée à emp.bureau';
delete from public.taches where titre = 'P1 assignée à emp.projets';

reset role;
select is((select count(*)::int from public.taches where titre = 'piraté' or titre = 'P1 assignée à emp.projets'), 1,
  'Un responsable ne peut ni modifier ni supprimer les tâches des autres sections');
select is((select count(*)::int from public.taches where titre = 'O4 sans assigné'), 0,
  'La suppression du responsable a bien été appliquée');

-- -----------------------------------------------------------------------------
-- Employé de deux sections (Bureau + Projets parallèles)
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.multi@rls.test');

select lives_ok(
  $$ insert into public.taches (section_id, titre, debut)
     values (tests.section('projets-paralleles'), 'Créée par emp.multi dans Projets', now()) $$,
  'Un employé de deux sections peut créer dans chacune'
);

select throws_ok(
  $$ insert into public.taches (section_id, titre, debut)
     values (tests.section('operationnel'), 'Intrusion Opérationnel', now()) $$,
  '42501', null,
  'Un employé de deux sections ne peut pas créer dans la troisième'
);

reset role;

-- -----------------------------------------------------------------------------
-- Admin et compte désactivé
-- -----------------------------------------------------------------------------
select tests.se_connecter('admin@rls.test');

select lives_ok(
  $$ insert into public.taches (section_id, titre, debut, assignee_id)
     values (tests.section('projets-paralleles'), 'Créée par l''admin', now(), tests.id('emp.projets@rls.test')) $$,
  'L''admin peut créer une tâche dans n''importe quelle section'
);

select lives_ok(
  $$ update public.taches set section_id = tests.section('bureau'), assignee_id = null
     where titre = 'O2 assignée à emp.op2' $$,
  'L''admin peut déplacer une tâche vers une autre section'
);

select lives_ok(
  $$ delete from public.taches where titre = 'P2 créée par emp.multi' $$,
  'L''admin peut supprimer n''importe quelle tâche'
);

reset role;
select tests.se_connecter('inactif@rls.test');

select throws_ok(
  $$ insert into public.taches (section_id, titre, debut)
     values (tests.section('operationnel'), 'Depuis un compte désactivé', now()) $$,
  '42501', null,
  'Un compte désactivé ne peut plus créer de tâche'
);

update public.taches set statut = 'terminee' where titre = 'O5 assignée au désactivé';

reset role;
select is((select statut::text from public.taches where titre = 'O5 assignée au désactivé'), 'a_faire',
  'Un compte désactivé ne peut plus modifier ses tâches');

select * from finish();
rollback;
