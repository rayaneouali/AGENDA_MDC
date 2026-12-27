-- =============================================================================
-- DONNÉES DE TEST (développement local uniquement)
-- =============================================================================
-- Chargé automatiquement par « supabase db reset ».
-- Mot de passe de tous les comptes : Rayonnage2026!
--
--   patron@rayonnage.test   Admin (toutes les sections)
--   sophie@rayonnage.test   Responsable Opérationnel
--   lucas@rayonnage.test    Employé Opérationnel
--   nadia@rayonnage.test    Employée Bureau
--   thomas@rayonnage.test   Employé Projets parallèles
--   karim@rayonnage.test    Employé Bureau + Projets parallèles (calendrier Global à 2 sections)
--
-- Sections : Opérationnel, Bureau, Projets parallèles, et Dossiers (la frise).
-- Dans chaque section : des tâches urgentes, manquées, créées par un employé,
-- et d'autres avec seulement le titre et l'heure.
--
-- Les dates des tâches sont calculées par rapport à AUJOURD'HUI (heure de
-- Paris) : il y a donc toujours des tâches manquées, du jour et à venir.
-- =============================================================================

-- Petite fonction temporaire : « dans N jours à HH:MM, heure de Paris ».
create function pg_temp.a(jours integer, heure text)
returns timestamptz
language sql
as $$
  select (date_trunc('day', now() at time zone 'Europe/Paris')
          + make_interval(days => jours)
          + heure::time) at time zone 'Europe/Paris';
$$;

-- -----------------------------------------------------------------------------
-- Comptes (le profil est créé automatiquement par le déclencheur)
-- -----------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('Rayonnage2026!', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('nom', u.nom), now(), now(),
  '', '', '', ''
from (values
  ('b0000000-0000-4000-8000-000000000001'::uuid, 'patron@rayonnage.test', 'Rayane Moreau'),
  ('b0000000-0000-4000-8000-000000000002'::uuid, 'sophie@rayonnage.test', 'Sophie Martin'),
  ('b0000000-0000-4000-8000-000000000003'::uuid, 'lucas@rayonnage.test',  'Lucas Bernard'),
  ('b0000000-0000-4000-8000-000000000004'::uuid, 'nadia@rayonnage.test',  'Nadia Haddad'),
  ('b0000000-0000-4000-8000-000000000005'::uuid, 'thomas@rayonnage.test', 'Thomas Petit'),
  ('b0000000-0000-4000-8000-000000000006'::uuid, 'karim@rayonnage.test',  'Karim Benali')
) as u(id, email, nom);

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u
where u.email like '%@rayonnage.test';

-- -----------------------------------------------------------------------------
-- Rôles (un rôle par personne et par section)
-- -----------------------------------------------------------------------------
update public.profils set est_admin = true where email = 'patron@rayonnage.test';

insert into public.acces_sections (profil_id, section_id, role)
select p.id, s.id, r.role::public.role_section
from (values
  ('sophie@rayonnage.test', 'operationnel',       'responsable'),
  ('lucas@rayonnage.test',  'operationnel',       'employe'),
  ('nadia@rayonnage.test',  'bureau',             'employe'),
  ('thomas@rayonnage.test', 'projets-paralleles', 'employe'),
  ('karim@rayonnage.test',  'bureau',             'employe'),
  ('karim@rayonnage.test',  'projets-paralleles', 'employe'),
  ('sophie@rayonnage.test', 'dossiers',           'responsable'),
  ('nadia@rayonnage.test',  'dossiers',           'employe')
) as r(email, section, role)
join public.profils p on p.email = r.email
join public.sections s on s.slug = r.section;

-- -----------------------------------------------------------------------------
-- Tâches (l'origine — encadrement ou employé — est calculée par la base
-- selon le créateur)
-- -----------------------------------------------------------------------------
insert into public.taches
  (section_id, titre, debut, fin, vehicule, client, adresse, statut, urgente, assignee_id, cree_par)
select
  (select id from public.sections where slug = t.section),
  t.titre, t.debut, t.fin, t.vehicule, t.client, t.adresse,
  t.statut::public.statut_tache, t.urgente,
  (select id from public.profils where email = t.assignee),
  (select id from public.profils where email = t.createur)
from (values
  -- OPÉRATIONNEL : chantiers, montages, maintenance (Sophie, Lucas) ------------
  ('operationnel', 'Montage racks allée C', pg_temp.a(0, '08:00'), pg_temp.a(0, '12:00'),
   'Camion grue — FG-482-KL', 'Leroy Merlin Bonneuil', 'Rue de l''Échat, 94380 Bonneuil-sur-Marne',
   'a_faire', true, 'lucas@rayonnage.test', 'sophie@rayonnage.test'),

  ('operationnel', 'Inspection annuelle des rayonnages', pg_temp.a(-1, '14:00'), pg_temp.a(-1, '17:00'),
   null, 'Carrefour Logistique Vitry', '45 quai Jules Guesde, 94400 Vitry-sur-Seine',
   'a_faire', false, 'lucas@rayonnage.test', 'sophie@rayonnage.test'),

  ('operationnel', 'Remplacement d''une lisse endommagée', pg_temp.a(1, '09:30'), null,
   'Utilitaire atelier', 'Brico Dépôt Vitry', null,
   'a_faire', true, 'lucas@rayonnage.test', 'lucas@rayonnage.test'),

  ('operationnel', 'Livraison échelles et lisses', pg_temp.a(2, '07:30'), pg_temp.a(2, '09:00'),
   'Porteur 12 t — GH-114-PA', 'Fournisseur Mecalux', null,
   'a_faire', false, null, 'sophie@rayonnage.test'),

  ('operationnel', 'Démontage ancien rayonnage', pg_temp.a(-2, '08:00'), pg_temp.a(-2, '12:00'),
   null, 'Imprimerie Lenoir', '27 rue de Paris, 94800 Villejuif',
   'terminee', false, 'lucas@rayonnage.test', 'sophie@rayonnage.test'),

  ('operationnel', 'Pose des protections d''échelles', pg_temp.a(3, '13:30'), null,
   null, null, null,
   'a_faire', false, 'lucas@rayonnage.test', 'lucas@rayonnage.test'),

  ('operationnel', 'Réglage des hauteurs de niveaux', pg_temp.a(5, '10:00'), pg_temp.a(5, '12:00'),
   null, 'Pharmacie du Marché', '3 place du Marché, 94300 Vincennes',
   'a_faire', false, 'lucas@rayonnage.test', 'patron@rayonnage.test'),

  ('operationnel', 'Contrôle de charge maximale', pg_temp.a(0, '14:00'), pg_temp.a(0, '16:00'),
   null, 'Garage Duval', '8 rue des Artisans, 94000 Créteil',
   'en_cours', false, 'lucas@rayonnage.test', 'sophie@rayonnage.test'),

  ('operationnel', 'Visite technique avant pose', pg_temp.a(1, '08:00'), null,
   null, 'Boulangerie Ange', null,
   'a_faire', false, 'sophie@rayonnage.test', 'sophie@rayonnage.test'),

  -- BUREAU : devis, commandes, administratif (Nadia, Karim) --------------------
  ('bureau', 'Devis rayonnage cave', pg_temp.a(0, '10:00'), null,
   null, 'Pharmacie du Marché', null,
   'a_faire', false, 'nadia@rayonnage.test', 'patron@rayonnage.test'),

  ('bureau', 'Relance facture impayée', pg_temp.a(-1, '09:00'), null,
   null, 'Imprimerie Lenoir', null,
   'a_faire', true, 'nadia@rayonnage.test', 'patron@rayonnage.test'),

  ('bureau', 'Commande fournisseur : 40 échelles', pg_temp.a(1, '11:00'), null,
   null, 'Fournisseur Mecalux', null,
   'a_faire', false, 'nadia@rayonnage.test', 'nadia@rayonnage.test'),

  ('bureau', 'Planning des poses de janvier', pg_temp.a(4, '15:00'), null,
   null, null, null,
   'a_faire', false, null, 'nadia@rayonnage.test'),

  ('bureau', 'Appel client : extension mezzanine', pg_temp.a(2, '14:00'), pg_temp.a(2, '14:30'),
   null, 'Boulangerie Ange', null,
   'a_faire', false, 'karim@rayonnage.test', 'patron@rayonnage.test'),

  ('bureau', 'Préparation du dossier assurance', pg_temp.a(-3, '10:00'), null,
   null, null, null,
   'annulee', false, null, 'patron@rayonnage.test'),

  ('bureau', 'Saisie des bons de livraison', pg_temp.a(0, '17:00'), null,
   null, null, null,
   'en_cours', false, 'karim@rayonnage.test', 'karim@rayonnage.test'),

  ('bureau', 'Réponse appel d''offres entrepôt', pg_temp.a(-2, '18:00'), null,
   null, 'Conseil départemental 94', null,
   'a_faire', true, null, 'patron@rayonnage.test'),

  -- PROJETS PARALLÈLES : showroom, site, formation (Thomas, Karim) ------------
  ('projets-paralleles', 'Étude du showroom rayonnage', pg_temp.a(1, '09:00'), pg_temp.a(1, '12:00'),
   null, null, 'ZI Mi-Plaine, 69800 Saint-Priest',
   'a_faire', true, 'thomas@rayonnage.test', 'patron@rayonnage.test'),

  ('projets-paralleles', 'Shooting photos des réalisations', pg_temp.a(6, '10:00'), null,
   null, null, null,
   'a_faire', false, 'thomas@rayonnage.test', 'thomas@rayonnage.test'),

  ('projets-paralleles', 'Prototype de rayonnage mobile', pg_temp.a(-1, '14:00'), pg_temp.a(-1, '18:00'),
   null, null, null,
   'a_faire', false, 'thomas@rayonnage.test', 'patron@rayonnage.test'),

  ('projets-paralleles', 'Formation cariste (CACES)', pg_temp.a(8, '08:30'), pg_temp.a(8, '17:00'),
   null, 'Centre de formation AFTRAL', '2 rue de Rungis, 94150 Rungis',
   'a_faire', false, 'karim@rayonnage.test', 'patron@rayonnage.test'),

  ('projets-paralleles', 'Site web : page des réalisations', pg_temp.a(3, '16:00'), null,
   null, null, null,
   'a_faire', true, 'karim@rayonnage.test', 'karim@rayonnage.test'),

  ('projets-paralleles', 'Salon SITL : préparation du stand', pg_temp.a(10, '09:00'), null,
   null, 'Paris Expo', null,
   'a_faire', false, null, 'patron@rayonnage.test')
) as t(section, titre, debut, fin, vehicule, client, adresse, statut, urgente, assignee, createur);

-- Chef d'équipe sur quelques tâches de la section Opérationnel.
update public.taches set chef_equipe = 'Karim Benali'
  where titre = 'Montage racks allée C';

-- Observations sur une tâche de démonstration.
update public.taches set observations = E'Accès par le quai 2.\nPrévoir des gants et le transpalette.'
  where titre = 'Montage racks allée C';

-- -----------------------------------------------------------------------------
-- Dossiers : plusieurs se chevauchent, un est fini, d'autres sont à venir
-- -----------------------------------------------------------------------------
insert into public.dossiers (section_id, nom, client, debut, fin, couleur, observations, cree_par)
select s.id, d.nom, d.client, (now() at time zone 'Europe/Paris')::date + d.debut, (now() at time zone 'Europe/Paris')::date + d.fin,
       d.couleur, d.observations, p.id
from (values
  ('Entrepôt de Corbas, 1 200 palettes',  'Logis Sud',            -34,  12, '#8052ff', E'Livraison en deux fois.\nContact sur place : le chef de quai.'),
  ('Extension mezzanine',                 'Atelier Nord',         -12,  25, '#4c9dff', null),
  ('Mise en conformité des lisses',       'Pharma Distribution',   -5,   4, '#2fcf9b', null),
  ('Cantilever extérieur',                'Bois & Dérivés',         9,  48, '#e07adf', 'Attendre la dalle.'),
  ('Magasin de Vénissieux',               'Bricolage du Rhône',    16,  30, '#46c8e8', null),
  ('Rayonnage dynamique, phase 2',        'Logis Sud',             40,  96, '#b6d94c', null),
  ('Démontage du site de Givors',         'Ferro Stock',          -60, -20, '#f08a5d', null),
  ('Contrat de contrôle annuel',          null,                     0, 200, '#9aa7ff', null)
) as d(nom, client, debut, fin, couleur, observations)
cross join (select id from public.sections where genre = 'dossiers') s
cross join (select id from public.profils where email = 'patron@rayonnage.test') p;

-- -----------------------------------------------------------------------------
-- « Nos gars », les chefs d'équipe et les jours travaillés (lundi à vendredi,
-- avec quelques absences ; aujourd'hui n'est pas encore coché)
-- -----------------------------------------------------------------------------
insert into public.equipiers (entreprise_id, nom)
select e.id, g.nom from public.entreprises e, unnest(array['Ali Haddad', 'Bruno Costa', 'Karim Benali', 'Lucas Bernard', 'Mehdi Slimani', 'Yanis Morel']) as g(nom);

create temp table equipes_demo as
select d.id as dossier_id, d.nom as dossier, d.debut, d.fin, g.id as equipier_id, g.nom as gars, x.chef
from (values
  ('Entrepôt de Corbas%', 'Karim Benali', true), ('Entrepôt de Corbas%', 'Ali Haddad', false), ('Entrepôt de Corbas%', 'Yanis Morel', false),
  ('Extension mezzanine', 'Bruno Costa', true), ('Extension mezzanine', 'Yanis Morel', false),
  ('Mise en conformité%', 'Lucas Bernard', true), ('Mise en conformité%', 'Mehdi Slimani', false),
  ('Démontage du site%',  'Karim Benali', true), ('Démontage du site%',  'Mehdi Slimani', false)
) as x(dossier, gars, chef)
join public.dossiers d on d.nom like x.dossier
join public.equipiers g on g.nom = x.gars;

update public.dossiers d set chef_id = x.equipier_id from equipes_demo x where x.dossier_id = d.id and x.chef;

-- Karim passe de Givors à Corbas ; Yanis alterne d'une semaine à l'autre.
insert into public.jours_travailles (dossier_id, equipier_id, jour)
select x.dossier_id, x.equipier_id, j::date
from equipes_demo x
cross join lateral generate_series(x.debut, least(x.fin, (now() at time zone 'Europe/Paris')::date - 1), interval '1 day') j
where extract(isodow from j) < 6
  and (extract(doy from j)::int + ascii(x.gars)) % 9 <> 0
  and not (x.gars = 'Yanis Morel' and (extract(week from j)::int % 2 = 0) = (x.dossier like 'Entrepôt%'))
order by x.debut desc
on conflict do nothing;
drop table equipes_demo;

-- Une équipe déjà prévue sur un dossier qui n'a pas commencé.
insert into public.dossiers_equipe (dossier_id, equipier_id)
select d.id, g.id from public.dossiers d, public.equipiers g where d.nom = 'Cantilever extérieur' and g.nom in ('Ali Haddad', 'Yanis Morel');
update public.dossiers set chef_id = (select id from public.equipiers where nom = 'Ali Haddad') where nom = 'Cantilever extérieur';
