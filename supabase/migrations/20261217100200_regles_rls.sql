-- =============================================================================
-- 3. RÈGLES D'ACCÈS (RLS = Row Level Security)
-- =============================================================================
-- Chaque table est verrouillée : une ligne n'est visible / modifiable que si
-- une règle ci-dessous l'autorise. Ces règles s'appliquent à TOUT appel, y
-- compris quelqu'un qui appellerait l'API directement sans passer par l'appli.
-- Le calendrier « Global » ne fait qu'interroger les tâches de plusieurs
-- sections : ces mêmes règles ne lui renvoient que ce que la personne a le
-- droit de voir.
--
-- Règle générale : un compte désactivé ne voit rien et ne modifie rien
-- (les fonctions prive.* renvoient « faux » / « rien » pour un compte inactif).
-- =============================================================================

-- On repart de zéro : aucun droit pour les visiteurs non connectés (anon),
-- puis on donne aux utilisateurs connectés uniquement ce dont ils ont besoin.
revoke all on public.sections, public.profils, public.acces_sections, public.taches from anon, authenticated;

grant select on public.sections to authenticated;

grant select on public.profils to authenticated;
grant update (nom) on public.profils to authenticated;          -- seule colonne modifiable : le nom

grant select, insert, update, delete on public.acces_sections to authenticated;  -- filtré par RLS : admin seulement

grant select, delete on public.taches to authenticated;
-- Colonnes que l'application a le droit d'envoyer. cree_par, origine, cree_le,
-- modifie_le sont gérées uniquement par la base.
grant insert (section_id, titre, debut, fin, vehicule, client, adresse, statut, urgente, assignee_id)
  on public.taches to authenticated;
grant update (section_id, titre, debut, fin, vehicule, client, adresse, statut, urgente, assignee_id)
  on public.taches to authenticated;

alter table public.sections enable row level security;
alter table public.profils enable row level security;
alter table public.acces_sections enable row level security;
alter table public.taches enable row level security;


-- -----------------------------------------------------------------------------
-- SECTIONS
--   Lire : l'admin voit toutes les sections ; les autres seulement les leurs.
--   Écrire : personne via l'application (uniquement par migration SQL).
-- -----------------------------------------------------------------------------
create policy "sections : lecture"
  on public.sections for select to authenticated
  using (
    (select prive.est_admin())
    or id in (select prive.mes_sections())
  );


-- -----------------------------------------------------------------------------
-- PROFILS
--   Lire : l'admin voit tout le monde. Les autres voient : eux-mêmes, l'admin
--          (pour afficher « créée par »), et les personnes avec qui ils
--          partagent une section.
--   Modifier : chacun uniquement son propre nom (droit limité à la colonne nom).
--   est_admin / actif : jamais modifiables via l'API.
-- -----------------------------------------------------------------------------
create policy "profils : lecture"
  on public.profils for select to authenticated
  using (
    (select prive.est_admin())
    or (
      (select prive.est_actif())
      and (
        id = (select auth.uid())
        or est_admin
        or id in (select prive.collegues())
      )
    )
  );

create policy "profils : chacun modifie son nom"
  on public.profils for update to authenticated
  using (id = (select auth.uid()) and (select prive.est_actif()))
  with check (id = (select auth.uid()));


-- -----------------------------------------------------------------------------
-- ACCÈS AUX SECTIONS
--   Lire : ses propres accès ; un responsable voit les accès de sa section
--          (pour pouvoir assigner) ; l'admin voit tout.
--   Créer / modifier / supprimer : ADMIN UNIQUEMENT.
--   → un employé ne peut ni changer son rôle, ni s'ajouter à une section.
-- -----------------------------------------------------------------------------
create policy "acces : lecture"
  on public.acces_sections for select to authenticated
  using (
    (select prive.est_admin())
    or (profil_id = (select auth.uid()) and (select prive.est_actif()))
    or section_id in (select prive.sections_responsable())
  );

create policy "acces : ajout par l'admin"
  on public.acces_sections for insert to authenticated
  with check ((select prive.est_admin()));

create policy "acces : modification par l'admin"
  on public.acces_sections for update to authenticated
  using ((select prive.est_admin()))
  with check ((select prive.est_admin()));

create policy "acces : suppression par l'admin"
  on public.acces_sections for delete to authenticated
  using ((select prive.est_admin()));


-- -----------------------------------------------------------------------------
-- TÂCHES
-- -----------------------------------------------------------------------------

-- Lire :
--   admin             → tout
--   responsable de X  → toutes les tâches de X
--   employé de X      → les tâches de X qui lui sont assignées ou qu'il a créées
create policy "taches : lecture"
  on public.taches for select to authenticated
  using (
    (select prive.est_admin())
    or section_id in (select prive.sections_responsable())
    or (
      section_id in (select prive.mes_sections())
      and (assignee_id = (select auth.uid()) or cree_par = (select auth.uid()))
    )
  );

-- Créer :
--   admin             → partout
--   responsable de X  → dans X (assignée à un membre de X ou à personne)
--   employé de X      → dans X, assignée à lui-même ou à personne
-- (« créée par » est forcé par le déclencheur, la validité de l'assigné aussi.)
create policy "taches : creation"
  on public.taches for insert to authenticated
  with check (
    (select prive.est_admin())
    or section_id in (select prive.sections_responsable())
    or (
      section_id in (select prive.mes_sections())
      and (assignee_id is null or assignee_id = (select auth.uid()))
    )
  );

-- Modifier :
--   admin             → tout
--   responsable de X  → toutes les tâches de X
--   employé           → les tâches qui lui sont assignées (statut seulement si
--                       un autre les a créées : contrôlé par le déclencheur),
--                       et celles qu'il a créées tant qu'elles restent à lui
--                       ou sans assigné. Il ne peut pas les assigner à un autre.
create policy "taches : modification"
  on public.taches for update to authenticated
  using (
    (select prive.est_admin())
    or section_id in (select prive.sections_responsable())
    or (
      section_id in (select prive.mes_sections())
      and (
        assignee_id = (select auth.uid())
        or (cree_par = (select auth.uid()) and assignee_id is null)
      )
    )
  )
  with check (
    (select prive.est_admin())
    or section_id in (select prive.sections_responsable())
    or (
      section_id in (select prive.mes_sections())
      and (assignee_id is null or assignee_id = (select auth.uid()))
    )
  );

-- Supprimer : admin, ou responsable de la section.
-- Un employé ne supprime jamais : il passe la tâche en « annulée »
-- (l'encadrement garde ainsi la trace de ce qui a été ajouté).
create policy "taches : suppression"
  on public.taches for delete to authenticated
  using (
    (select prive.est_admin())
    or section_id in (select prive.sections_responsable())
  );
