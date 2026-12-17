-- =============================================================================
-- 1. SCHÉMA : les tables de l'agenda du rayonnage
-- =============================================================================
-- Vocabulaire :
--   section        = une partie de l'activité (Opérationnel, Bureau, Projets parallèles)
--   profil         = une personne qui peut se connecter
--   acces_sections = qui a accès à quelle section, avec quel rôle
--   tache          = un événement du calendrier
-- Les règles de sécurité (RLS) sont dans la migration « regles_rls ».
-- =============================================================================

-- Rôle d'une personne dans une section. « Aucun accès » = pas de ligne.
create type public.role_section as enum ('employe', 'responsable');

-- Statut d'une tâche.
create type public.statut_tache as enum ('a_faire', 'en_cours', 'terminee', 'annulee');

-- Qui a créé la tâche : un employé, ou l'encadrement (admin / responsable).
-- Dans l'interface, une tâche créée par un employé a une bordure en pointillés
-- et une petite icône : la couleur, elle, désigne la section.
create type public.origine_tache as enum ('employe', 'encadrement');


-- -----------------------------------------------------------------------------
-- Sections (une ligne = une section). Ajouter une section = ajouter une ligne.
-- -----------------------------------------------------------------------------
create table public.sections (
  id       uuid primary key default gen_random_uuid(),
  slug     text not null unique
           constraint sections_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nom      text not null
           constraint sections_nom_non_vide check (length(btrim(nom)) between 1 and 60),
  couleur  text not null
           constraint sections_couleur_format check (couleur ~ '^#[0-9a-f]{6}$'),
  ordre    integer not null default 0,
  cree_le  timestamptz not null default now()
);

comment on table public.sections is 'Une ligne par section ; chaque section a son calendrier et sa couleur.';
comment on column public.sections.slug is 'Identifiant court utilisé dans l''adresse web : /section/<slug>.';
comment on column public.sections.couleur is 'Couleur de la section (#rrggbb, minuscules) : elle colore ses tâches partout.';


-- -----------------------------------------------------------------------------
-- Profils (une ligne par compte, créée automatiquement à la création du compte).
-- -----------------------------------------------------------------------------
create table public.profils (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  nom        text
             constraint profils_nom_longueur check (nom is null or length(btrim(nom)) between 1 and 80),
  est_admin  boolean not null default false,
  actif      boolean not null default true,
  cree_le    timestamptz not null default now()
);

comment on column public.profils.est_admin is 'L''admin : voit et gère tout. Ne se change que par script/SQL, jamais depuis l''application.';
comment on column public.profils.actif is 'Faux = compte désactivé : la personne ne voit plus rien.';


-- -----------------------------------------------------------------------------
-- Accès aux sections : un seul rôle par personne et par section.
-- -----------------------------------------------------------------------------
create table public.acces_sections (
  profil_id   uuid not null references public.profils (id) on delete cascade,
  section_id  uuid not null references public.sections (id) on delete cascade,
  role        public.role_section not null default 'employe',
  cree_le     timestamptz not null default now(),
  primary key (profil_id, section_id)
);

create index acces_sections_section_idx on public.acces_sections (section_id);


-- -----------------------------------------------------------------------------
-- Tâches.
-- Seuls le titre et la date/heure de début sont obligatoires.
-- -----------------------------------------------------------------------------
create table public.taches (
  id           uuid primary key default gen_random_uuid(),
  section_id   uuid not null references public.sections (id) on delete restrict,
  titre        text not null
               constraint taches_titre_non_vide check (length(btrim(titre)) between 1 and 200),
  debut        timestamptz not null,
  fin          timestamptz,
  vehicule     text constraint taches_vehicule_longueur check (vehicule is null or length(vehicule) <= 120),
  client       text constraint taches_client_longueur check (client is null or length(client) <= 160),
  adresse      text constraint taches_adresse_longueur check (adresse is null or length(adresse) <= 300),
  statut       public.statut_tache not null default 'a_faire',
  urgente      boolean not null default false,
  assignee_id  uuid references public.profils (id) on delete set null,
  -- Rempli par la base (déclencheur) : impossible de se faire passer pour un autre.
  cree_par     uuid not null default auth.uid() references public.profils (id) on delete restrict,
  -- Calculé par la base à la création, puis figé.
  origine      public.origine_tache not null default 'employe',
  cree_le      timestamptz not null default now(),
  modifie_le   timestamptz not null default now(),
  constraint taches_fin_apres_debut check (fin is null or fin >= debut)
);

comment on column public.taches.origine is 'employe = créée par un employé (bordure en pointillés + icône) ; encadrement = créée par l''admin ou un responsable. Figée à la création.';

create index taches_section_debut_idx on public.taches (section_id, debut);
create index taches_assignee_idx on public.taches (assignee_id);
create index taches_cree_par_idx on public.taches (cree_par);
create index taches_ouvertes_debut_idx on public.taches (debut) where statut in ('a_faire', 'en_cours');
