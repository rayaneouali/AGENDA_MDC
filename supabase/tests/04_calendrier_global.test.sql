-- =============================================================================
-- TESTS RLS — CALENDRIER GLOBAL ET ISOLEMENT DES SECTIONS
-- =============================================================================
-- Le calendrier Global demande les tâches des 3 sections à la fois.
-- Ces tests vérifient que la base ne lui renvoie, pour chacun, que ce qu'il a
-- le droit de voir, avec la couleur de chaque section pour la légende.
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- La requête du calendrier Global : toutes les sections, sur une période.
create function tests.global() returns setof text
language sql as $$
  select t.titre from public.taches t
  where t.section_id in (tests.section('operationnel'), tests.section('bureau'), tests.section('projets-paralleles'))
    and t.debut between now() - interval '1 day' and now() + interval '30 day'
  order by t.titre
$$;
grant execute on function tests.global() to authenticated;

-- -----------------------------------------------------------------------------
-- Ce que chacun reçoit dans le calendrier Global
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.bureau@rls.test');
select results_eq($$ select * from tests.global() $$,
  array['B1 assignée à emp.bureau', 'B3 créée par emp.bureau'],
  'Global, employée Bureau : seulement ses tâches de Bureau, rien d''Opérationnel ni de Projets');

reset role;
select tests.se_connecter('emp.multi@rls.test');
select results_eq($$ select * from tests.global() $$,
  array['B2 assignée à emp.multi', 'P2 créée par emp.multi'],
  'Global, employé de deux sections : ses tâches de Bureau et de Projets parallèles');

reset role;
select tests.se_connecter('resp.op@rls.test');
select results_eq($$ select * from tests.global() $$,
  array['O1 assignée à emp.op1', 'O2 assignée à emp.op2', 'O3 créée par emp.op1',
        'O4 sans assigné', 'O5 assignée au désactivé'],
  'Global, responsable Opérationnel : toute sa section, rien des deux autres');

reset role;
select tests.se_connecter('admin@rls.test');
select is((select count(*)::int from tests.global()), 11, 'Global, admin : toutes les tâches des 3 sections');

reset role;
select tests.se_connecter('sans.acces@rls.test');
select is_empty($$ select * from tests.global() $$, 'Global, compte sans section : rien');

-- -----------------------------------------------------------------------------
-- La légende : chacun ne reçoit que ses sections, avec leur couleur
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('emp.multi@rls.test');
select results_eq(
  $$ select nom, couleur from public.sections order by ordre $$,
  $$ values ('Bureau'::text, '#4c9dff'::text), ('Projets parallèles', '#2fcf9b') $$,
  'Légende, employé de deux sections : Bureau et Projets parallèles, avec leur couleur'
);

reset role;
select tests.se_connecter('admin@rls.test');
select is((select count(distinct couleur)::int from public.sections), 3, 'Les 3 sections ont 3 couleurs différentes');
select is_empty(
  $$ select 1 from public.sections where couleur in ('#ff4d5e', '#ffb829') $$,
  'Aucune section n''utilise le rouge de l''urgence ni l''ambre'
);

-- -----------------------------------------------------------------------------
-- Isolement : aucune requête ne fait fuiter une autre section
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('emp.projets@rls.test');
select is_empty(
  $$ select 1 from public.taches t join public.sections s on s.id = t.section_id
     where s.slug <> 'projets-paralleles' $$,
  'Un employé Projets parallèles ne voit aucune tâche, même par jointure, des autres sections'
);
select is_empty(
  $$ select 1 from public.taches where id = (select tests.tache('O1 assignée à emp.op1')) $$,
  'Un employé ne peut pas lire une tâche d''une autre section même en connaissant son identifiant'
);

reset role;
select * from finish();
rollback;
