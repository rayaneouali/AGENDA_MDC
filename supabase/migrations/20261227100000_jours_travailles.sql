-- =============================================================================
-- Nos gars et leurs jours travaillés : qui a travaillé quel jour, sur quel dossier
-- =============================================================================
--   equipiers         « Nos gars » : la liste, remplie une fois. Ce ne sont PAS des
--                     comptes, un nom suffit.
--   dossiers.chef_id  le chef d'équipe d'un dossier, choisi dans cette liste
--   jours_travailles  une ligne = cette personne a travaillé ce jour-là sur ce dossier
--
-- Qui a accès (l'accès se donne dans Équipe, section « Dossiers ») :
--   admin, responsable  tout
--   employé             le nom des chefs d'équipe, mais PAS la liste ni les jours
--   sans accès          rien
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Qui voit et qui gère les dossiers de son entreprise
-- -----------------------------------------------------------------------------
create function prive.voit_dossiers()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select prive.est_admin() or exists (
    select 1 from public.sections s where s.genre = 'dossiers' and s.id in (select prive.mes_sections()));
$$;

create function prive.gere_dossiers()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select prive.est_admin() or exists (
    select 1 from public.sections s where s.genre = 'dossiers' and s.id in (select prive.sections_responsable()));
$$;

revoke execute on function prive.voit_dossiers() from public, anon;
revoke execute on function prive.gere_dossiers() from public, anon;
grant execute on function prive.voit_dossiers() to authenticated;
grant execute on function prive.gere_dossiers() to authenticated;

-- -----------------------------------------------------------------------------
-- Les tables. Chaque lien porte l'entreprise des deux côtés : aucun mélange possible.
-- -----------------------------------------------------------------------------
create table public.equipiers (
  id             uuid primary key default gen_random_uuid(),
  entreprise_id  uuid not null default prive.mon_entreprise()
                 references public.entreprises (id) on delete restrict,
  nom            text not null
                 constraint equipiers_nom_non_vide check (length(nom) between 1 and 80),
  actif          boolean not null default true,
  cree_le        timestamptz not null default now(),
  constraint equipiers_id_entreprise_unique unique (id, entreprise_id)
);
-- « Karim » et « karim » sont la même personne : sinon ses jours seraient coupés en deux.
create unique index equipiers_nom_unique on public.equipiers (entreprise_id, lower(nom));

comment on table public.equipiers is '« Nos gars » : les personnes des chantiers (un nom, pas un compte).';
comment on column public.equipiers.actif is 'Faux = n''est plus proposé. Ses jours passés restent comptés.';

alter table public.dossiers
  add constraint dossiers_id_entreprise_unique unique (id, entreprise_id),
  add column chef_id uuid,
  add constraint dossiers_chef_fkey foreign key (chef_id, entreprise_id)
    references public.equipiers (id, entreprise_id) on delete restrict;
create index dossiers_chef_idx on public.dossiers (chef_id);
comment on column public.dossiers.chef_id is 'Le chef d''équipe du dossier (facultatif).';

create table public.jours_travailles (
  dossier_id     uuid not null,
  equipier_id    uuid not null,
  jour           date not null,
  entreprise_id  uuid not null default prive.mon_entreprise(),
  coche_par      uuid,
  coche_le       timestamptz not null default now(),
  primary key (dossier_id, equipier_id, jour),
  constraint jours_travailles_dossier_fkey foreign key (dossier_id, entreprise_id)
    references public.dossiers (id, entreprise_id) on delete cascade,
  constraint jours_travailles_equipier_fkey foreign key (equipier_id, entreprise_id)
    references public.equipiers (id, entreprise_id) on delete restrict,
  constraint jours_travailles_coche_par_fkey foreign key (coche_par, entreprise_id)
    references public.profils (id, entreprise_id) on delete restrict
);
create index jours_travailles_jour_idx on public.jours_travailles (entreprise_id, jour);
create index jours_travailles_equipier_idx on public.jours_travailles (equipier_id, jour);

comment on table public.jours_travailles is 'Une ligne = cette personne a travaillé ce jour-là sur ce dossier.';
comment on column public.jours_travailles.coche_par is 'Le compte qui a coché le jour (rempli par la base).';

-- -----------------------------------------------------------------------------
-- Déclencheurs
-- -----------------------------------------------------------------------------
create function prive.equipiers_avant_ecriture()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Espaces en trop retirés : « Karim  Benali » et « Karim Benali » sont la même personne.
  new.nom := btrim(regexp_replace(coalesce(new.nom, ''), '\s+', ' ', 'g'));
  return new;
end;
$$;

create trigger equipiers_avant_ecriture
  before insert or update on public.equipiers
  for each row execute function prive.equipiers_avant_ecriture();
create trigger equipiers_entreprise_figee
  before update on public.equipiers
  for each row execute function prive.entreprise_figee();

-- L'entreprise est toujours celle du dossier, et l'auteur la personne connectée.
create function prive.jours_avant_creation()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.entreprise_id := (select d.entreprise_id from public.dossiers d where d.id = new.dossier_id);
  new.coche_par := coalesce(auth.uid(), new.coche_par);
  return new;
end;
$$;

create trigger jours_travailles_avant_creation
  before insert on public.jours_travailles
  for each row execute function prive.jours_avant_creation();

-- Un jour travaillé est un jour du dossier, et il a déjà eu lieu.
-- (APRÈS l'écriture : les règles d'accès ont déjà refusé les autres, qui n'apprennent
-- donc rien sur les dates d'un dossier.)
create function prive.verifier_jour_travaille()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_dossier public.dossiers;
begin
  -- « for share » : personne ne raccourcit le dossier pendant qu'on coche.
  select * into v_dossier from public.dossiers d where d.id = new.dossier_id for share;
  if new.jour < v_dossier.debut or new.jour > v_dossier.fin then
    raise exception 'Ce jour est en dehors des dates du dossier : prolongez-le d''abord.' using errcode = '23514';
  end if;
  if new.jour > (now() at time zone 'Europe/Paris')::date then
    raise exception 'Ce jour n''est pas encore passé : il se cochera à partir de sa date.' using errcode = '23514';
  end if;
  return null;
end;
$$;

create trigger jours_travailles_verifier
  after insert on public.jours_travailles
  for each row execute function prive.verifier_jour_travaille();

-- Changer les dates d'un dossier ne doit jamais perdre ni masquer un jour travaillé.
create function prive.garder_les_jours_travailles()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.jours_travailles j
             where j.dossier_id = new.id and (j.jour < new.debut or j.jour > new.fin)) then
    raise exception 'Des jours travaillés sont déjà cochés en dehors de ces dates.' using errcode = '23514';
  end if;
  return null;
end;
$$;

create trigger dossiers_garder_les_jours
  after update of debut, fin on public.dossiers
  for each row execute function prive.garder_les_jours_travailles();

revoke execute on function prive.equipiers_avant_ecriture() from public, anon;
revoke execute on function prive.jours_avant_creation() from public, anon;
revoke execute on function prive.verifier_jour_travaille() from public, anon;
revoke execute on function prive.garder_les_jours_travailles() from public, anon;

-- -----------------------------------------------------------------------------
-- Droits et règles d'accès (RLS)
-- -----------------------------------------------------------------------------
alter table public.equipiers enable row level security;
alter table public.jours_travailles enable row level security;

revoke all on public.equipiers, public.jours_travailles from anon, authenticated;

grant insert (chef_id), update (chef_id) on public.dossiers to authenticated;
grant select on public.equipiers to authenticated;
grant insert (nom), update (nom, actif) on public.equipiers to authenticated;
grant select, delete on public.jours_travailles to authenticated;
grant insert (dossier_id, equipier_id, jour) on public.jours_travailles to authenticated;

create policy "entreprise : cloison" on public.equipiers as restrictive for all to authenticated
  using (entreprise_id = (select prive.mon_entreprise()))
  with check (entreprise_id = (select prive.mon_entreprise()));
create policy "entreprise : cloison" on public.jours_travailles as restrictive for all to authenticated
  using (entreprise_id = (select prive.mon_entreprise()))
  with check (entreprise_id = (select prive.mon_entreprise()));

-- Un employé voit seulement le nom des chefs d'équipe, affiché sur les dossiers.
create policy "equipiers : lecture" on public.equipiers for select to authenticated
  using ((select prive.gere_dossiers())
    or ((select prive.voit_dossiers()) and exists (select 1 from public.dossiers d where d.chef_id = equipiers.id)));
create policy "equipiers : creation" on public.equipiers for insert to authenticated with check ((select prive.gere_dossiers()));
create policy "equipiers : modification" on public.equipiers for update to authenticated
  using ((select prive.gere_dossiers())) with check ((select prive.gere_dossiers()));

-- Les jours travaillés servent à la paie : seuls ceux qui gèrent les dossiers les voient.
create policy "jours : lecture" on public.jours_travailles for select to authenticated using ((select prive.gere_dossiers()));
create policy "jours : cocher" on public.jours_travailles for insert to authenticated with check ((select prive.gere_dossiers()));
create policy "jours : decocher" on public.jours_travailles for delete to authenticated using ((select prive.gere_dossiers()));

-- -----------------------------------------------------------------------------
-- Mise à jour en direct (les suppressions passent par la ligne de l'entreprise)
-- -----------------------------------------------------------------------------
create trigger jours_travailles_signaler_suppression
  after delete on public.jours_travailles referencing old table as supprimees
  for each statement execute function prive.signaler_suppression();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.jours_travailles;
  end if;
end;
$$;
