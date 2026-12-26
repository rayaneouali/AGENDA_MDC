-- =============================================================================
-- Section « Dossiers » : quel dossier commence quand, et jusqu'à quand
-- =============================================================================
-- Un dossier a une date de début et une date de fin (des jours, pas des heures).
-- Plusieurs dossiers peuvent se chevaucher : aucune règle ne l'empêche.
--
-- « Dossiers » est une section comme les autres : l'accès se donne dans Équipe.
--   admin        voit et gère tous les dossiers
--   responsable  voit et gère tous les dossiers
--   employé      voit tous les dossiers, sans rien pouvoir changer
--   sans accès   ne voit rien (c'est le cas de tout le monde au départ)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Deux genres de sections : un calendrier de tâches, ou la frise des dossiers
-- -----------------------------------------------------------------------------
alter table public.sections
  add column genre text not null default 'calendrier'
  constraint sections_genre_connu check (genre in ('calendrier', 'dossiers'));

comment on column public.sections.genre is 'calendrier = des tâches ; dossiers = la frise des dossiers (table dossiers).';

-- Une seule section « dossiers » par entreprise.
create unique index sections_une_seule_dossiers on public.sections (entreprise_id) where genre = 'dossiers';

insert into public.sections (entreprise_id, slug, nom, couleur, ordre, genre)
select e.id, 'dossiers', 'Dossiers', '#e07adf', 4, 'dossiers'
from public.entreprises e;

-- -----------------------------------------------------------------------------
-- La table
-- -----------------------------------------------------------------------------
create table public.dossiers (
  id             uuid primary key default gen_random_uuid(),
  entreprise_id  uuid not null default prive.mon_entreprise(),
  section_id     uuid not null,
  nom            text not null
                 constraint dossiers_nom_non_vide check (length(btrim(nom)) between 1 and 160),
  client         text constraint dossiers_client_longueur check (client is null or length(client) <= 160),
  debut          date not null,
  fin            date not null,
  couleur        text not null
                 constraint dossiers_couleur_format check (couleur ~ '^#[0-9a-f]{6}$'),
  observations   text constraint dossiers_observations_longueur check (observations is null or length(observations) <= 4000),
  cree_par       uuid not null default auth.uid(),
  cree_le        timestamptz not null default now(),
  modifie_le     timestamptz not null default now(),
  constraint dossiers_fin_apres_debut check (fin >= debut),
  -- Une année tapée trop vite (« 0026 ») rendrait la frise illisible.
  constraint dossiers_dates_plausibles check (debut >= date '2000-01-01' and fin < date '2100-01-01'),
  constraint dossiers_section_id_fkey foreign key (section_id, entreprise_id)
    references public.sections (id, entreprise_id) on delete restrict,
  constraint dossiers_cree_par_fkey foreign key (cree_par, entreprise_id)
    references public.profils (id, entreprise_id) on delete restrict
);

comment on table public.dossiers is 'Un dossier = une barre sur la frise, du premier au dernier jour inclus.';
comment on column public.dossiers.fin is 'Dernier jour du dossier, inclus.';
comment on column public.dossiers.entreprise_id is 'Recopiée de la section par la base. Jamais envoyée par l''application.';

create index dossiers_section_debut_idx on public.dossiers (section_id, debut);
create index dossiers_cree_par_idx on public.dossiers (cree_par);

-- -----------------------------------------------------------------------------
-- Déclencheurs
-- -----------------------------------------------------------------------------
create function prive.dossiers_avant_ecriture()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- Appel depuis l'application : le créateur est forcément la personne connectée.
    new.cree_par := coalesce(auth.uid(), new.cree_par);
    new.cree_le := now();
  end if;
  new.nom := btrim(new.nom);
  new.client := prive.texte_ou_null(new.client);
  new.observations := prive.texte_ou_null(new.observations);
  new.modifie_le := now();
  return new;
end;
$$;

create trigger a_dossiers_entreprise
  before insert on public.dossiers
  for each row execute function prive.entreprise_de_la_section();

create trigger dossiers_avant_ecriture
  before insert or update on public.dossiers
  for each row execute function prive.dossiers_avant_ecriture();

create trigger dossiers_entreprise_figee
  before update on public.dossiers
  for each row execute function prive.entreprise_figee();

-- Chaque chose à sa place : pas de tâche dans « Dossiers », pas de dossier dans un calendrier.
create function prive.verifier_genre_de_section()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_genre text := (select s.genre from public.sections s where s.id = new.section_id);
begin
  if v_genre is not null and v_genre <> tg_argv[0] then
    raise exception 'Cette section n''est pas prévue pour ça.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger taches_genre_de_section
  before insert or update of section_id on public.taches
  for each row execute function prive.verifier_genre_de_section('calendrier');

create trigger dossiers_genre_de_section
  before insert or update of section_id on public.dossiers
  for each row execute function prive.verifier_genre_de_section('dossiers');

revoke execute on function prive.dossiers_avant_ecriture() from public, anon;
revoke execute on function prive.verifier_genre_de_section() from public, anon;

-- -----------------------------------------------------------------------------
-- Droits et règles d'accès (RLS)
-- -----------------------------------------------------------------------------
alter table public.dossiers enable row level security;

revoke all on public.dossiers from anon, authenticated;
grant select, delete on public.dossiers to authenticated;
grant insert (section_id, nom, client, debut, fin, couleur, observations) on public.dossiers to authenticated;
grant update (nom, client, debut, fin, couleur, observations) on public.dossiers to authenticated;

create policy "entreprise : cloison"
  on public.dossiers as restrictive for all to authenticated
  using (entreprise_id = (select prive.mon_entreprise()))
  with check (entreprise_id = (select prive.mon_entreprise()));

create policy "dossiers : lecture"
  on public.dossiers for select to authenticated
  using ((select prive.est_admin()) or section_id in (select prive.mes_sections()));

create policy "dossiers : creation"
  on public.dossiers for insert to authenticated
  with check ((select prive.est_admin()) or section_id in (select prive.sections_responsable()));

create policy "dossiers : modification"
  on public.dossiers for update to authenticated
  using ((select prive.est_admin()) or section_id in (select prive.sections_responsable()))
  with check ((select prive.est_admin()) or section_id in (select prive.sections_responsable()));

create policy "dossiers : suppression"
  on public.dossiers for delete to authenticated
  using ((select prive.est_admin()) or section_id in (select prive.sections_responsable()));

-- -----------------------------------------------------------------------------
-- Mise à jour en direct (les suppressions passent par la ligne de l'entreprise)
-- -----------------------------------------------------------------------------
create trigger dossiers_signaler_suppression
  after delete on public.dossiers
  referencing old table as supprimees
  for each statement execute function prive.signaler_suppression();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.dossiers;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Une nouvelle entreprise recopie aussi le genre de chaque section
-- -----------------------------------------------------------------------------
create or replace function public.creer_entreprise(p_nom text, p_modele uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.entreprises (nom) values (btrim(p_nom)) returning id into v_id;

  insert into public.sections (entreprise_id, slug, nom, couleur, ordre, genre)
  select v_id, s.slug, s.nom, s.couleur, s.ordre, s.genre
  from public.sections s
  where s.entreprise_id = p_modele;

  return v_id;
end;
$$;
