-- =============================================================================
-- Préparer l'équipe avant le chantier, et jamais deux dossiers pour un même gars
-- =============================================================================
--   dossiers_equipe   l'équipe PRÉVUE d'un dossier, choisie avant son début. Elle ne
--                     compte aucun jour : le premier jour, un clic la coche.
--   Un gars, un dossier :
--     - par jour, il ne peut être coché que sur un seul dossier ;
--     - avant le début, il ne peut être prévu que sur un seul dossier aux mêmes dates.
-- Mêmes accès que les jours travaillés : admin et responsable des dossiers seulement.
-- =============================================================================

-- S'il existait déjà un jour coché sur deux dossiers, cette ligne s'arrêterait en
-- disant lequel : rien n'est effacé sans que quelqu'un choisisse. (L'entreprise en fait
-- partie pour qu'une autre entreprise n'apprenne jamais, par un refus, qui est coché.)
alter table public.jours_travailles
  add constraint jours_travailles_un_dossier_par_jour unique (equipier_id, jour, entreprise_id);

create table public.dossiers_equipe (
  dossier_id     uuid not null,
  equipier_id    uuid not null,
  entreprise_id  uuid not null default prive.mon_entreprise(),
  ajoute_le      timestamptz not null default now(),
  primary key (dossier_id, equipier_id),
  constraint dossiers_equipe_dossier_fkey foreign key (dossier_id, entreprise_id)
    references public.dossiers (id, entreprise_id) on delete cascade,
  constraint dossiers_equipe_equipier_fkey foreign key (equipier_id, entreprise_id)
    references public.equipiers (id, entreprise_id) on delete restrict
);
create index dossiers_equipe_equipier_idx on public.dossiers_equipe (equipier_id);

comment on table public.dossiers_equipe is 'L''équipe prévue d''un dossier, choisie avant son début. Ne compte aucun jour travaillé.';

-- L'entreprise est toujours celle du dossier.
create function prive.equipe_avant_creation()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.entreprise_id := (select d.entreprise_id from public.dossiers d where d.id = new.dossier_id);
  return new;
end;
$$;

create trigger dossiers_equipe_avant_creation
  before insert on public.dossiers_equipe
  for each row execute function prive.equipe_avant_creation();

-- Refuse qu'un gars soit prévu sur deux dossiers à venir qui se chevauchent. Un dossier
-- déjà commencé n'est plus concerné : on y coche jour par jour, et on peut le prolonger.
create function prive.refuser_equipe_en_double(p_dossier uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_dossier public.dossiers;
  v_auj     date := (now() at time zone 'Europe/Paris')::date;
  v_gars    text;
  v_autre   text;
begin
  select * into v_dossier from public.dossiers d where d.id = p_dossier for share;
  if not found or v_dossier.debut <= v_auj then
    return;
  end if;
  -- Deux personnes qui préparent deux dossiers en même temps passent l'une après l'autre.
  perform 1 from public.equipiers g
   where g.id in (select m.equipier_id from public.dossiers_equipe m where m.dossier_id = p_dossier)
   order by g.id for no key update;

  select g.nom, d.nom into v_gars, v_autre
    from public.dossiers_equipe ici
    join public.dossiers_equipe la on la.equipier_id = ici.equipier_id and la.dossier_id <> ici.dossier_id
    join public.dossiers d on d.id = la.dossier_id
    join public.equipiers g on g.id = ici.equipier_id
   where ici.dossier_id = p_dossier
     and d.debut > v_auj and d.debut <= v_dossier.fin and d.fin >= v_dossier.debut
   order by g.nom, d.debut limit 1;
  if found then
    raise exception '% est déjà prévu sur « % » à ces dates.', v_gars, v_autre using errcode = '23514';
  end if;
end;
$$;

-- (APRÈS l'écriture : les règles d'accès ont déjà refusé les autres.)
create function prive.verifier_equipe_prevue()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform prive.refuser_equipe_en_double(new.dossier_id);
  return null;
end;
$$;

create trigger dossiers_equipe_verifier
  after insert on public.dossiers_equipe
  for each row execute function prive.verifier_equipe_prevue();

create function prive.verifier_equipe_apres_dates()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform prive.refuser_equipe_en_double(new.id);
  return null;
end;
$$;

create trigger dossiers_verifier_equipe
  after update of debut, fin on public.dossiers
  for each row execute function prive.verifier_equipe_apres_dates();

revoke execute on function prive.equipe_avant_creation() from public, anon;
revoke execute on function prive.refuser_equipe_en_double(uuid) from public, anon;
revoke execute on function prive.verifier_equipe_prevue() from public, anon;
revoke execute on function prive.verifier_equipe_apres_dates() from public, anon;

-- -----------------------------------------------------------------------------
-- Droits et règles d'accès (RLS)
-- -----------------------------------------------------------------------------
alter table public.dossiers_equipe enable row level security;
revoke all on public.dossiers_equipe from anon, authenticated;
grant select, delete on public.dossiers_equipe to authenticated;
grant insert (dossier_id, equipier_id) on public.dossiers_equipe to authenticated;

create policy "entreprise : cloison" on public.dossiers_equipe as restrictive for all to authenticated
  using (entreprise_id = (select prive.mon_entreprise()))
  with check (entreprise_id = (select prive.mon_entreprise()));
create policy "equipe : lecture" on public.dossiers_equipe for select to authenticated using ((select prive.gere_dossiers()));
create policy "equipe : ajouter" on public.dossiers_equipe for insert to authenticated with check ((select prive.gere_dossiers()));
create policy "equipe : retirer" on public.dossiers_equipe for delete to authenticated using ((select prive.gere_dossiers()));

-- -----------------------------------------------------------------------------
-- Mise à jour en direct (les suppressions passent par la ligne de l'entreprise)
-- -----------------------------------------------------------------------------
create trigger dossiers_equipe_signaler_suppression
  after delete on public.dossiers_equipe referencing old table as supprimees
  for each statement execute function prive.signaler_suppression();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.dossiers_equipe;
  end if;
end;
$$;
