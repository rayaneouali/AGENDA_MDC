-- =============================================================================
-- 4. DONNÉES DE DÉPART : les 3 sections du rayonnage + temps réel
-- =============================================================================
-- Chaque section a sa couleur ; elle colore ses tâches dans tous les
-- calendriers (le rouge et l'ambre restent réservés à l'urgence).
-- Pour ajouter une section plus tard, créer une NOUVELLE migration avec une
-- seule ligne (voir le README), par exemple :
--   insert into public.sections (slug, nom, couleur, ordre) values ('sav', 'SAV', '#ff5fd2', 4);
-- =============================================================================

insert into public.sections (slug, nom, couleur, ordre) values
  ('operationnel',       'Opérationnel',       '#8052ff', 1),
  ('bureau',             'Bureau',             '#4c9dff', 2),
  ('projets-paralleles', 'Projets parallèles', '#2fcf9b', 3)
on conflict (slug) do nothing;

-- Temps réel : le calendrier se met à jour tout seul quand une tâche change.
-- (Les règles RLS s'appliquent aussi au temps réel.)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.taches;
  end if;
end;
$$;
