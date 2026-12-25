-- =============================================================================
-- ENTREPRISES : plusieurs entreprises dans la même base, sans aucun mélange
-- =============================================================================
-- Chaque compte et chaque section appartient à UNE entreprise. L'admin devient
-- l'admin de SON entreprise : personne, dans l'application, ne voit les autres.
--
-- Trois verrous indépendants :
--   1. une règle RLS « restrictive » sur chaque table. Elle s'ajoute à toutes les
--      autres règles et ne peut pas être contournée par l'une d'elles ;
--   2. la structure : les liens entre tables portent l'entreprise. La base refuse
--      une tâche ou un accès à cheval sur deux entreprises, même
--      écrits par le serveur avec la clé secrète ;
--   3. par défaut, rien : un compte sans entreprise, ou dont l'entreprise est
--      désactivée, ne voit rien.
--
-- Les données existantes sont rattachées à une première entreprise. Rien ne
-- change à l'écran.
-- =============================================================================

create table public.entreprises (
  id       uuid primary key default gen_random_uuid(),
  nom      text not null constraint entreprises_nom_non_vide check (length(btrim(nom)) between 1 and 80),
  actif    boolean not null default true,
  cree_le  timestamptz not null default now(),
  derniere_suppression timestamptz
);

create unique index entreprises_nom_unique on public.entreprises (lower(btrim(nom)));

comment on table public.entreprises is 'Une ligne par entreprise cliente. Créée et désactivée par le serveur seulement (npm run entreprises).';
comment on column public.entreprises.actif is 'Faux = toute l''entreprise est coupée : ses comptes ne voient plus rien. Les données restent.';
comment on column public.entreprises.derniere_suppression is 'Signal pour la mise à jour en direct : change quand une tâche de cette entreprise est supprimée.';

alter table public.entreprises enable row level security;
revoke all on public.entreprises from anon, authenticated, service_role;
grant select on public.entreprises to authenticated;
grant select on public.entreprises to service_role;
grant update (nom, actif) on public.entreprises to service_role;


-- -----------------------------------------------------------------------------
-- Rattacher l'existant à la première entreprise.
-- (La valeur est donnée en « default » le temps de l'ajout : aucun déclencheur ne
-- part, les dates de modification des tâches ne bougent pas.)
-- -----------------------------------------------------------------------------
do $$
declare
  v_premiere uuid;
  v_table text;
begin
  insert into public.entreprises (nom) values ('MDCORP') returning id into v_premiere;
  foreach v_table in array array['profils', 'sections', 'acces_sections', 'taches'] loop
    execute format('alter table public.%I add column entreprise_id uuid default %L', v_table, v_premiere);
    execute format('alter table public.%I alter column entreprise_id drop default', v_table);
  end loop;
end;
$$;

-- Sur « profils », la colonne peut être vide : c'est un compte pas encore rattaché,
-- qui ne voit rien. Partout ailleurs, elle est obligatoire.
alter table public.sections       alter column entreprise_id set not null;
alter table public.acces_sections alter column entreprise_id set not null;
alter table public.taches        alter column entreprise_id set not null;

comment on column public.profils.entreprise_id is 'Vide = compte pas encore rattaché : il ne voit rien. Une fois rempli, ne change plus.';
comment on column public.taches.entreprise_id is 'Recopiée de la section par la base. Jamais envoyée par l''application.';


-- -----------------------------------------------------------------------------
-- Verrou 2 : la structure. Chaque lien porte l'entreprise des deux côtés.
-- (Mêmes noms qu'avant : l'application s'en sert pour ses requêtes.)
-- -----------------------------------------------------------------------------
alter table public.profils
  add constraint profils_entreprise_id_fkey foreign key (entreprise_id) references public.entreprises (id) on delete restrict,
  add constraint profils_id_entreprise_unique unique (id, entreprise_id);

alter table public.sections
  add constraint sections_entreprise_id_fkey foreign key (entreprise_id) references public.entreprises (id) on delete restrict,
  add constraint sections_id_entreprise_unique unique (id, entreprise_id),
  -- Deux entreprises peuvent avoir chacune leur section « sport ».
  drop constraint sections_slug_key,
  add constraint sections_slug_par_entreprise unique (entreprise_id, slug);

alter table public.acces_sections
  drop constraint acces_sections_profil_id_fkey,
  drop constraint acces_sections_section_id_fkey,
  add constraint acces_sections_profil_id_fkey foreign key (profil_id, entreprise_id)
    references public.profils (id, entreprise_id) on delete cascade,
  add constraint acces_sections_section_id_fkey foreign key (section_id, entreprise_id)
    references public.sections (id, entreprise_id) on delete cascade;

alter table public.taches
  drop constraint taches_section_id_fkey,
  drop constraint taches_assignee_id_fkey,
  drop constraint taches_cree_par_fkey,
  add constraint taches_section_id_fkey foreign key (section_id, entreprise_id)
    references public.sections (id, entreprise_id) on delete restrict,
  add constraint taches_assignee_id_fkey foreign key (assignee_id, entreprise_id)
    references public.profils (id, entreprise_id) on delete set null (assignee_id),
  add constraint taches_cree_par_fkey foreign key (cree_par, entreprise_id)
    references public.profils (id, entreprise_id) on delete restrict;

create index profils_entreprise_idx on public.profils (entreprise_id);
create index taches_entreprise_debut_idx on public.taches (entreprise_id, debut);


-- -----------------------------------------------------------------------------
-- Fonctions « quelle est mon entreprise ? »
-- -----------------------------------------------------------------------------

-- L'entreprise de la personne connectée. Vide si son compte ou son entreprise est
-- désactivé, ou si elle n'est rattachée à aucune : elle ne voit alors rien.
create function prive.mon_entreprise()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select e.id
  from public.profils p
  join public.entreprises e on e.id = p.entreprise_id
  where p.id = (select auth.uid()) and p.actif and e.actif;
$$;

-- Les comptes de mon entreprise (pour les tables liées à une personne).
create function prive.comptes_de_mon_entreprise()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select p.id from public.profils p where p.entreprise_id = (select prive.mon_entreprise());
$$;

-- Valeur par défaut des nouvelles lignes (les déclencheurs plus bas ont le dernier mot).
alter table public.sections       alter column entreprise_id set default prive.mon_entreprise();
alter table public.acces_sections alter column entreprise_id set default prive.mon_entreprise();
alter table public.taches        alter column entreprise_id set default prive.mon_entreprise();

-- S'il n'existe qu'une entreprise, c'est forcément elle. Sinon : vide.
create function prive.entreprise_unique()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select case when count(*) = 1 then (array_agg(e.id))[1] end from public.entreprises e;
$$;

-- « Admin » et « actif » dépendent désormais aussi de l'entreprise.
create or replace function prive.est_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select p.est_admin and prive.mon_entreprise() is not null from public.profils p where p.id = (select auth.uid())),
    false
  );
$$;

create or replace function prive.est_actif()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select prive.mon_entreprise() is not null;
$$;

-- Un admin n'encadre, et ne peut recevoir, que les tâches de SON entreprise.
create or replace function prive.est_encadrement(p_profil uuid, p_section uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.profils p
    join public.sections s on s.id = p_section and s.entreprise_id = p.entreprise_id
    where p.id = p_profil
      and (
        p.est_admin
        or exists (
          select 1 from public.acces_sections a
          where a.profil_id = p_profil and a.section_id = p_section and a.role = 'responsable'
        )
      )
  );
$$;

create or replace function prive.peut_etre_assigne(p_profil uuid, p_section uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.profils p
    join public.sections s on s.id = p_section and s.entreprise_id = p.entreprise_id
    where p.id = p_profil
      and p.actif
      and (
        p.est_admin
        or exists (
          select 1 from public.acces_sections a
          where a.profil_id = p_profil and a.section_id = p_section
        )
      )
  );
$$;


-- -----------------------------------------------------------------------------
-- Déclencheurs : c'est la base qui remplit l'entreprise, jamais l'application.
-- -----------------------------------------------------------------------------

-- Tâches et accès : l'entreprise est celle de la section.
create function prive.entreprise_de_la_section()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.entreprise_id := (select s.entreprise_id from public.sections s where s.id = new.section_id);
  return new;
end;
$$;

-- (« a_ » : avant les autres déclencheurs, exécutés par ordre alphabétique.)
create trigger a_taches_entreprise
  before insert on public.taches
  for each row execute function prive.entreprise_de_la_section();

create trigger a_acces_entreprise
  before insert or update on public.acces_sections
  for each row execute function prive.entreprise_de_la_section();

-- Sections : l'unique entreprise si elle est seule. Sinon, il faut la préciser.
create function prive.sections_entreprise()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.entreprise_id is null then
    new.entreprise_id := prive.entreprise_unique();
  end if;
  if new.entreprise_id is null then
    raise exception 'Il y a plusieurs entreprises : précisez entreprise_id pour cette section.' using errcode = '23502';
  end if;
  return new;
end;
$$;

create trigger a_sections_entreprise
  before insert on public.sections
  for each row execute function prive.sections_entreprise();

-- L'entreprise d'une ligne ne change jamais (un compte pas encore rattaché peut l'être une fois).
create function prive.entreprise_figee()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.entreprise_id is not null and new.entreprise_id is distinct from old.entreprise_id then
    raise exception 'L''entreprise ne peut pas être changée.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profils_entreprise_figee before update on public.profils
  for each row execute function prive.entreprise_figee();
create trigger sections_entreprise_figee before update on public.sections
  for each row execute function prive.entreprise_figee();
create trigger taches_entreprise_figee before update on public.taches
  for each row execute function prive.entreprise_figee();

-- Nouveau compte : rattaché d'office s'il n'y a qu'une entreprise. Sinon il reste
-- sans entreprise (il ne voit rien) jusqu'à ce que le serveur le rattache.
-- On ne lit JAMAIS l'entreprise dans les métadonnées du compte : la personne peut les modifier.
create or replace function prive.creer_profil()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profils (id, email, nom, entreprise_id)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'nom', '')), ''),
    prive.entreprise_unique()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;


-- -----------------------------------------------------------------------------
-- Verrou 1 : les règles « restrictives ». Une règle normale AJOUTE un droit ;
-- une règle restrictive est une condition obligatoire, en plus de toutes les autres.
-- -----------------------------------------------------------------------------
create policy "entreprises : la mienne"
  on public.entreprises for select to authenticated
  using (id = (select prive.mon_entreprise()));

create policy "entreprise : cloison"
  on public.sections as restrictive for all to authenticated
  using (entreprise_id = (select prive.mon_entreprise()))
  with check (entreprise_id = (select prive.mon_entreprise()));

create policy "entreprise : cloison"
  on public.profils as restrictive for all to authenticated
  using (entreprise_id = (select prive.mon_entreprise()))
  with check (entreprise_id = (select prive.mon_entreprise()));

create policy "entreprise : cloison"
  on public.acces_sections as restrictive for all to authenticated
  using (entreprise_id = (select prive.mon_entreprise()))
  with check (entreprise_id = (select prive.mon_entreprise()));

create policy "entreprise : cloison"
  on public.taches as restrictive for all to authenticated
  using (entreprise_id = (select prive.mon_entreprise()))
  with check (entreprise_id = (select prive.mon_entreprise()));

create policy "entreprise : cloison"
  on public.abonnements_push as restrictive for all to authenticated
  using (profil_id in (select prive.comptes_de_mon_entreprise()))
  with check (profil_id in (select prive.comptes_de_mon_entreprise()));

create policy "entreprise : cloison"
  on public.coordonnees as restrictive for all to authenticated
  using (profil_id in (select prive.comptes_de_mon_entreprise()))
  with check (profil_id in (select prive.comptes_de_mon_entreprise()));


-- -----------------------------------------------------------------------------
-- Mise à jour en direct : les suppressions
-- -----------------------------------------------------------------------------
-- Supabase filtre par les règles RLS les ajouts et les modifications, mais PAS
-- les suppressions : leur numéro est envoyé à tout le monde, toutes entreprises
-- confondues. On ne les diffuse donc plus. À la place, supprimer une tâche
-- modifie la ligne de SON entreprise, que seuls ses comptes ont le droit de lire.
create function prive.signaler_suppression()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.entreprises set derniere_suppression = clock_timestamp()
  where id in (select x.entreprise_id from supprimees x);
  return null;
end;
$$;

create trigger taches_signaler_suppression
  after delete on public.taches
  referencing old table as supprimees
  for each statement execute function prive.signaler_suppression();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.entreprises;
    alter publication supabase_realtime set (publish = 'insert, update');
  end if;
end;
$$;


-- -----------------------------------------------------------------------------
-- Créer une entreprise (serveur seulement : npm run entreprises -- creer « Nom »).
-- p_modele : entreprise dont on recopie les sections (noms, couleurs),
-- jamais les comptes ni les tâches.
-- -----------------------------------------------------------------------------
create function public.creer_entreprise(p_nom text, p_modele uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.entreprises (nom) values (btrim(p_nom)) returning id into v_id;

  insert into public.sections (entreprise_id, slug, nom, couleur, ordre)
  select v_id, s.slug, s.nom, s.couleur, s.ordre
  from public.sections s
  where s.entreprise_id = p_modele;

  return v_id;
end;
$$;

revoke execute on function public.creer_entreprise(text, uuid) from public, anon, authenticated;
grant execute on function public.creer_entreprise(text, uuid) to service_role;


-- -----------------------------------------------------------------------------
-- Rappels : rien pour une entreprise désactivée. (Même fonction qu'avant, avec
-- la seule ligne « join public.entreprises » en plus.)
-- -----------------------------------------------------------------------------
create or replace function public.rappels_a_envoyer(p_maintenant timestamptz default now())
returns table (
  tache_id      uuid,
  profil_id     uuid,
  rappel        public.rappel_sms,
  debut         timestamptz,
  telephone     text,
  notifications boolean,
  titre         text,
  section       text
)
language sql stable set search_path = ''
as $$
  with cibles as (
    select
      t.id, t.titre, t.debut, t.section_id, t.assignee_id,
      s.nom as section_nom,
      case when t.debut - p_maintenant <= interval '1 hour'
           then 'heure'::public.rappel_sms else 'veille'::public.rappel_sms end as type_rappel
    from public.taches t
    join public.sections s on s.id = t.section_id
    join public.entreprises e on e.id = t.entreprise_id and e.actif
    where t.urgente
      and t.statut in ('a_faire', 'en_cours')
      and t.debut > p_maintenant
      and t.debut <= p_maintenant + interval '24 hours'
  ),
  destinataires as (
    -- La personne assignée…
    select c.id, c.titre, c.debut, c.section_nom, c.type_rappel, c.assignee_id as destinataire
    from cibles c
    where c.assignee_id is not null
    union
    -- … ou, si personne n'est assigné, les responsables de la section.
    select c.id, c.titre, c.debut, c.section_nom, c.type_rappel, a.profil_id
    from cibles c
    join public.acces_sections a on a.section_id = c.section_id and a.role = 'responsable'
    where c.assignee_id is null
  )
  select
    d.id, d.destinataire, d.type_rappel, d.debut,
    case when co.sms_actifs then co.telephone end,
    exists (select 1 from public.abonnements_push a where a.profil_id = d.destinataire),
    d.titre, d.section_nom
  from destinataires d
  join public.profils p on p.id = d.destinataire and p.actif
  left join public.coordonnees co on co.profil_id = d.destinataire
  where ((co.sms_actifs and co.telephone is not null)
         or exists (select 1 from public.abonnements_push a where a.profil_id = d.destinataire))
    and not exists (
      select 1 from public.rappels_envoyes r
      where r.tache_id = d.id and r.profil_id = d.destinataire and r.rappel = d.type_rappel and r.debut = d.debut
        and (r.reussi or r.tentatives >= 3)
    )
  order by d.debut, d.id;
$$;

revoke execute on all functions in schema prive from public, anon;
grant execute on all functions in schema prive to authenticated, service_role;
