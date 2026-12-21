-- =============================================================================
-- 6. CASE « CHEF D'ÉQUIPE » (section Opérationnel)
-- =============================================================================
-- Nouvelle case de tâche, affichée dans la section Opérationnel. Mêmes
-- protections que les autres cases : droits par colonne, texte nettoyé, et
-- un employé ne la modifie pas sur une tâche qu'on lui a assignée.
-- =============================================================================

alter table public.taches
  add column chef_equipe text constraint taches_chef_equipe_longueur check (chef_equipe is null or length(chef_equipe) <= 120);

comment on column public.taches.chef_equipe is 'Chef d''équipe de la tâche (section Opérationnel).';

grant insert (chef_equipe), update (chef_equipe) on public.taches to authenticated;

-- Les deux déclencheurs, repris avec la nouvelle case.
create or replace function prive.taches_avant_creation()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  -- Appel depuis l'application : le créateur est forcément la personne connectée.
  -- (Sans utilisateur connecté, c'est un script d'administration ou le seed.)
  if v_uid is not null then
    new.cree_par := v_uid;
  end if;

  if new.cree_par is null then
    raise exception 'Le créateur de la tâche est inconnu.' using errcode = '23502';
  end if;

  new.origine := case
    when prive.est_encadrement(new.cree_par, new.section_id) then 'encadrement'::public.origine_tache
    else 'employe'::public.origine_tache
  end;

  new.titre := btrim(new.titre);
  new.vehicule := prive.texte_ou_null(new.vehicule);
  new.client := prive.texte_ou_null(new.client);
  new.adresse := prive.texte_ou_null(new.adresse);
  new.chef_equipe := prive.texte_ou_null(new.chef_equipe);
  new.cree_le := now();
  new.modifie_le := now();

  if new.assignee_id is not null and not prive.peut_etre_assigne(new.assignee_id, new.section_id) then
    raise exception 'La personne assignée n''a pas accès à cette section.' using errcode = '23514';
  end if;

  return new;
end;
$$;

create or replace function prive.taches_avant_modification()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if new.cree_par is distinct from old.cree_par
     or new.origine is distinct from old.origine
     or new.cree_le is distinct from old.cree_le then
    raise exception 'Le créateur, l''origine et la date de création d''une tâche ne peuvent pas être modifiés.'
      using errcode = '42501';
  end if;

  if v_uid is not null and not prive.est_admin() then
    if new.section_id is distinct from old.section_id
       and not (
         old.section_id in (select prive.sections_responsable())
         and new.section_id in (select prive.sections_responsable())
       ) then
      raise exception 'Seul un responsable des deux sections peut déplacer une tâche vers une autre section.'
        using errcode = '42501';
    end if;

    if old.section_id not in (select prive.sections_responsable())
       and old.cree_par <> v_uid
       and (new.titre, new.debut, new.fin, new.vehicule, new.client, new.adresse, new.chef_equipe,
            new.urgente, new.assignee_id, new.section_id)
           is distinct from
           (old.titre, old.debut, old.fin, old.vehicule, old.client, old.adresse, old.chef_equipe,
            old.urgente, old.assignee_id, old.section_id) then
      raise exception 'Sur une tâche qui vous a été assignée, vous ne pouvez changer que le statut.'
        using errcode = '42501';
    end if;
  end if;

  if new.assignee_id is not null
     and (new.assignee_id is distinct from old.assignee_id or new.section_id is distinct from old.section_id)
     and not prive.peut_etre_assigne(new.assignee_id, new.section_id) then
    raise exception 'La personne assignée n''a pas accès à cette section.' using errcode = '23514';
  end if;

  new.titre := btrim(new.titre);
  new.vehicule := prive.texte_ou_null(new.vehicule);
  new.client := prive.texte_ou_null(new.client);
  new.adresse := prive.texte_ou_null(new.adresse);
  new.chef_equipe := prive.texte_ou_null(new.chef_equipe);
  new.modifie_le := now();
  return new;
end;
$$;
