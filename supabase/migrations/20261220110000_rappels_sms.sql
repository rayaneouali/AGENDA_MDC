-- =============================================================================
-- 7. RAPPELS SMS DES TÂCHES URGENTES
-- =============================================================================
-- Pour chaque tâche urgente non terminée, deux SMS :
--   « veille » : quand le début est dans moins de 24 h (et plus d'1 h) ;
--   « heure »  : quand le début est dans moins d'1 h.
-- Une tâche qui devient urgente moins d'1 h avant ne reçoit que le second.
-- Destinataires : la personne assignée ; s'il n'y en a pas, les responsables
-- de la section. Seulement les comptes actifs qui ont un numéro et n'ont pas
-- coupé les SMS.
--
-- L'envoi lui-même est fait par un script du serveur (scripts/envoyer-rappels.mjs),
-- avec la clé secrète : il demande la liste à rappels_a_envoyer(), envoie, puis
-- note chaque envoi avec noter_rappel(). Aucun navigateur n'a accès à ces deux
-- fonctions ni au journal.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Numéro de téléphone de chaque personne : une table à part, car le profil est
-- lisible par les collègues alors que le numéro ne doit l'être que par la
-- personne elle-même et par l'admin.
-- -----------------------------------------------------------------------------
create table public.coordonnees (
  profil_id   uuid primary key references public.profils (id) on delete cascade,
  -- Format international (E.164) : +33612345678. L'interface convertit « 06 12 34 56 78 ».
  telephone   text constraint coordonnees_telephone_format check (telephone is null or telephone ~ '^\+[1-9][0-9]{7,14}$'),
  -- La personne peut couper les SMS à tout moment.
  sms_actifs  boolean not null default true,
  modifie_le  timestamptz not null default now()
);

comment on table public.coordonnees is 'Numéro de téléphone pour les rappels SMS. Lisible et modifiable par la personne elle-même et par l''admin seulement.';

create or replace function prive.coordonnees_horodatage()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.modifie_le := now();
  return new;
end;
$$;

create trigger coordonnees_horodatage
  before update on public.coordonnees
  for each row execute function prive.coordonnees_horodatage();

alter table public.coordonnees enable row level security;
revoke all on public.coordonnees from anon, authenticated;
-- Pas de suppression : effacer son numéro = le mettre à vide.
grant select, insert, update on public.coordonnees to authenticated;

create policy "coordonnees : lecture (soi-même ou admin)"
  on public.coordonnees for select to authenticated
  using ((select prive.est_admin()) or (profil_id = (select auth.uid()) and (select prive.est_actif())));

create policy "coordonnees : création (soi-même ou admin)"
  on public.coordonnees for insert to authenticated
  with check ((select prive.est_admin()) or (profil_id = (select auth.uid()) and (select prive.est_actif())));

create policy "coordonnees : modification (soi-même ou admin)"
  on public.coordonnees for update to authenticated
  using ((select prive.est_admin()) or (profil_id = (select auth.uid()) and (select prive.est_actif())))
  with check ((select prive.est_admin()) or profil_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Journal des rappels : un rappel par tâche, personne, type et heure de début.
-- Si la tâche est déplacée, son heure de début change : les rappels repartent.
-- Un échec est retenté au plus 3 fois.
-- -----------------------------------------------------------------------------
create type public.rappel_sms as enum ('veille', 'heure');

create table public.rappels_envoyes (
  tache_id    uuid not null references public.taches (id) on delete cascade,
  profil_id   uuid not null references public.profils (id) on delete cascade,
  rappel      public.rappel_sms not null,
  debut       timestamptz not null,
  reussi      boolean not null,
  tentatives  smallint not null default 1,
  detail      text,
  envoye_le   timestamptz not null default now(),
  primary key (tache_id, profil_id, rappel, debut)
);

comment on table public.rappels_envoyes is 'Journal des SMS de rappel. Lu et écrit uniquement par le script du serveur (clé secrète).';

alter table public.rappels_envoyes enable row level security;
revoke all on public.rappels_envoyes from anon, authenticated;
-- Aucune règle RLS : personne d'autre que le serveur n'y accède.

-- -----------------------------------------------------------------------------
-- Les rappels à envoyer maintenant.
-- -----------------------------------------------------------------------------
create or replace function public.rappels_a_envoyer(p_maintenant timestamptz default now())
returns table (
  tache_id  uuid,
  profil_id uuid,
  rappel    public.rappel_sms,
  debut     timestamptz,
  telephone text,
  titre     text,
  section   text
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
  select d.id, d.destinataire, d.type_rappel, d.debut, co.telephone, d.titre, d.section_nom
  from destinataires d
  join public.profils p on p.id = d.destinataire and p.actif
  join public.coordonnees co on co.profil_id = d.destinataire and co.sms_actifs and co.telephone is not null
  where not exists (
    select 1 from public.rappels_envoyes r
    where r.tache_id = d.id and r.profil_id = d.destinataire and r.rappel = d.type_rappel and r.debut = d.debut
      and (r.reussi or r.tentatives >= 3)
  )
  order by d.debut, d.id;
$$;

-- -----------------------------------------------------------------------------
-- Noter un envoi (réussi ou non). Un nouvel essai après un échec incrémente
-- le nombre de tentatives.
-- -----------------------------------------------------------------------------
create or replace function public.noter_rappel(
  p_tache uuid, p_profil uuid, p_rappel public.rappel_sms, p_debut timestamptz, p_reussi boolean, p_detail text default null
)
returns void
language sql volatile set search_path = ''
as $$
  insert into public.rappels_envoyes (tache_id, profil_id, rappel, debut, reussi, detail)
  values (p_tache, p_profil, p_rappel, p_debut, p_reussi, left(p_detail, 500))
  on conflict (tache_id, profil_id, rappel, debut) do update
    set reussi = public.rappels_envoyes.reussi or excluded.reussi,
        tentatives = public.rappels_envoyes.tentatives + 1,
        detail = excluded.detail,
        envoye_le = now();
$$;

-- Seul le serveur (clé secrète) peut appeler ces deux fonctions.
revoke execute on function public.rappels_a_envoyer(timestamptz) from public, anon, authenticated;
revoke execute on function public.noter_rappel(uuid, uuid, public.rappel_sms, timestamptz, boolean, text) from public, anon, authenticated;
grant execute on function public.rappels_a_envoyer(timestamptz) to service_role;
grant execute on function public.noter_rappel(uuid, uuid, public.rappel_sms, timestamptz, boolean, text) to service_role;
