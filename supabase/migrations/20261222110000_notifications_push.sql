-- =============================================================================
-- 8. NOTIFICATIONS (rappels gratuits, avant les SMS)
-- =============================================================================
-- Chaque téléphone (ou ordinateur) où la personne a activé les notifications
-- donne une « adresse de notification » (abonnement Web Push). Le script des
-- rappels envoie d'abord une notification ; il n'envoie un SMS (payant) que si
-- la personne n'en a reçu aucune.
--
-- Les abonnements ne sont lisibles que par la personne et l'admin. On ne les
-- crée qu'avec la fonction enregistrer_abonnement_push(), pour soi-même.
-- Seuls les services de notification connus sont acceptés : le serveur
-- n'envoie jamais de requête vers une adresse choisie par quelqu'un.
-- =============================================================================

create table public.abonnements_push (
  id          uuid primary key default gen_random_uuid(),
  profil_id   uuid not null references public.profils (id) on delete cascade,
  endpoint    text not null unique
              constraint abonnements_push_service_connu check (
                length(endpoint) <= 1000
                and endpoint ~ '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)/'
              ),
  p256dh      text not null constraint abonnements_push_p256dh check (length(p256dh) between 1 and 200),
  auth        text not null constraint abonnements_push_auth check (length(auth) between 1 and 100),
  appareil    text constraint abonnements_push_appareil check (appareil is null or length(appareil) <= 200),
  cree_le     timestamptz not null default now()
);

create index abonnements_push_profil_idx on public.abonnements_push (profil_id);

comment on table public.abonnements_push is 'Appareils où la personne reçoit les notifications de rappel. Lisible par la personne et l''admin ; envoi par le serveur seulement.';

alter table public.abonnements_push enable row level security;
revoke all on public.abonnements_push from anon, authenticated;
grant select, delete on public.abonnements_push to authenticated;

create policy "abonnements_push : lecture (soi-même ou admin)"
  on public.abonnements_push for select to authenticated
  using ((select prive.est_admin()) or (profil_id = (select auth.uid()) and (select prive.est_actif())));

create policy "abonnements_push : suppression (soi-même ou admin)"
  on public.abonnements_push for delete to authenticated
  using ((select prive.est_admin()) or (profil_id = (select auth.uid()) and (select prive.est_actif())));

-- Activer les notifications sur cet appareil, pour soi-même. Si l'appareil
-- était à quelqu'un d'autre (téléphone partagé), il passe à la personne connectée.
create or replace function public.enregistrer_abonnement_push(
  p_endpoint text, p_p256dh text, p_auth text, p_appareil text default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not prive.est_actif() then
    raise exception 'Connectez-vous pour activer les notifications.' using errcode = '42501';
  end if;
  delete from public.abonnements_push where endpoint = p_endpoint;
  insert into public.abonnements_push (profil_id, endpoint, p256dh, auth, appareil)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_appareil, 200));
end;
$$;

revoke execute on function public.enregistrer_abonnement_push(text, text, text, text) from public, anon;
grant execute on function public.enregistrer_abonnement_push(text, text, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Les rappels à envoyer : on prévient aussi les personnes qui n'ont que les
-- notifications (sans numéro). « telephone » n'est donné que si les SMS sont
-- activés ; « notifications » dit si la personne a au moins un appareil abonné.
-- -----------------------------------------------------------------------------
drop function public.rappels_a_envoyer(timestamptz);

create function public.rappels_a_envoyer(p_maintenant timestamptz default now())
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

revoke execute on function public.rappels_a_envoyer(timestamptz) from public, anon, authenticated;
grant execute on function public.rappels_a_envoyer(timestamptz) to service_role;
