-- =============================================================================
-- TESTS — NOTIFICATIONS DE RAPPEL (abonnements Web Push)
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- -----------------------------------------------------------------------------
-- 1. On n'abonne que soi-même, et seulement vers un vrai service de notification
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.op1@rls.test');
select lives_ok(
  $$ select public.enregistrer_abonnement_push('https://fcm.googleapis.com/fcm/send/abc', 'cle', 'auth', 'Pixel') $$,
  'Un employé active les notifications sur son téléphone'
);
select is((select profil_id from public.abonnements_push), tests.id('emp.op1@rls.test'),
  'L''abonnement est à la personne connectée, quoi qu''elle envoie');
select throws_ok(
  $$ select public.enregistrer_abonnement_push('https://pirate.example.com/x', 'cle', 'auth') $$,
  '23514', null,
  'Adresse qui n''est pas un service de notification : refusée'
);
select throws_ok(
  $$ insert into public.abonnements_push (profil_id, endpoint, p256dh, auth)
     values (tests.id('emp.op2@rls.test'), 'https://web.push.apple.com/zz', 'c', 'a') $$,
  '42501', null,
  'Impossible d''écrire directement dans la table (et donc d''abonner quelqu''un d''autre)'
);

-- Téléphone partagé : l'appareil passe à la personne qui l'active.
select tests.se_connecter('emp.op2@rls.test');
select lives_ok(
  $$ select public.enregistrer_abonnement_push('https://fcm.googleapis.com/fcm/send/abc', 'cle2', 'auth2') $$,
  'Un appareil déjà abonné passe à la personne qui l''active'
);
select results_eq($$ select count(*)::int from public.abonnements_push $$, $$ values (1) $$,
  'emp.op2 ne voit que son propre abonnement');

select tests.se_connecter('emp.op1@rls.test');
select is_empty($$ select 1 from public.abonnements_push $$,
  'emp.op1 ne voit plus l''appareil passé à emp.op2, ni ceux des autres');
select lives_ok(
  $$ select public.enregistrer_abonnement_push('https://web.push.apple.com/iphone-op1', 'k', 'a') $$,
  'Abonnement iPhone'
);

select tests.anonyme();
select throws_ok(
  $$ select public.enregistrer_abonnement_push('https://fcm.googleapis.com/fcm/send/zz', 'k', 'a') $$,
  '42501', null,
  'Pas d''abonnement sans être connecté'
);

-- Suppression : seulement le sien.
select tests.se_connecter('emp.op1@rls.test');
delete from public.abonnements_push where endpoint = 'https://fcm.googleapis.com/fcm/send/abc';
reset role;
select set_config('request.jwt.claims', '', true);
select is((select count(*)::int from public.abonnements_push), 2,
  'Un employé ne peut pas supprimer l''abonnement d''un autre');

-- -----------------------------------------------------------------------------
-- 2. Les rappels : notifications d'abord, même sans numéro
-- -----------------------------------------------------------------------------
-- emp.op1 : notifications, pas de numéro. emp.op2 : notifications + numéro.
-- emp.bureau : numéro mais SMS coupés, pas de notifications.
insert into public.coordonnees (profil_id, telephone, sms_actifs) values
  (tests.id('emp.op2@rls.test'),    '+33622222222', true),
  (tests.id('emp.bureau@rls.test'), '+33633333333', false);

insert into public.taches (section_id, titre, debut, urgente, assignee_id, cree_par) values
  (tests.section('operationnel'), 'N-op1 urgente', now() + interval '3 hours', true, tests.id('emp.op1@rls.test'),    tests.id('resp.op@rls.test')),
  (tests.section('operationnel'), 'N-op2 urgente', now() + interval '3 hours', true, tests.id('emp.op2@rls.test'),    tests.id('resp.op@rls.test')),
  (tests.section('bureau'),       'N-bureau urgente', now() + interval '3 hours', true, tests.id('emp.bureau@rls.test'), tests.id('resp.bureau@rls.test'));

select results_eq(
  $$ select titre, telephone, notifications from public.rappels_a_envoyer() where titre like 'N-%' order by titre $$,
  $$ values ('N-op1 urgente', null::text, true), ('N-op2 urgente', '+33622222222'::text, true) $$,
  'Notification sans numéro : prévenu ; avec numéro : SMS en secours possible ; SMS coupés sans notification : rien'
);

-- Un compte désactivé ne reçoit rien, même avec des notifications.
update public.profils set actif = false where id = tests.id('emp.op1@rls.test');
select is_empty($$ select 1 from public.rappels_a_envoyer() where titre = 'N-op1 urgente' $$,
  'Aucune notification vers un compte désactivé');

-- -----------------------------------------------------------------------------
-- 3. L'admin voit qui a activé les notifications
-- -----------------------------------------------------------------------------
select tests.se_connecter('admin@rls.test');
select is((select count(*)::int from public.abonnements_push), 2, 'L''admin voit tous les abonnements');

select tests.se_connecter('emp.bureau@rls.test');
select throws_ok($$ select * from public.rappels_a_envoyer() $$, '42501', null,
  'La liste des rappels reste réservée au serveur');

select * from finish();
rollback;
