import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { bornesAccueil, maintenant } from "./dates";
import { SELECTION_DOSSIER, SELECTION_TACHE, type Dossier, type Equipier, type JourTravaille, type MembrePrevu, type Tache } from "./types";

type Client = SupabaseClient<Database>;

/**
 * Requêtes de lecture partagées entre le serveur et le navigateur.
 * Les règles RLS filtrent automatiquement : chacun ne reçoit que son périmètre.
 */

export type FiltresCalendrier = {
  /** « mes » = assignées à moi ou créées par moi. */
  portee: "toutes" | "mes";
  /** id d'une personne, « aucun » (non assignées) ou null (tout le monde). */
  assignee: string | null;
  masquerTerminees: boolean;
};

export async function tachesPeriode(
  supabase: Client,
  /** Une section, ou plusieurs pour le calendrier Global. */
  sectionIds: string[],
  debut: Date,
  fin: Date,
  filtres: FiltresCalendrier,
  moiId: string,
): Promise<Tache[]> {
  // On remonte 14 jours avant le début pour attraper les tâches sur plusieurs jours.
  const depuis = new Date(debut.getTime() - 14 * 86_400_000).toISOString();
  let requete = supabase
    .from("taches")
    .select(SELECTION_TACHE)
    .in("section_id", sectionIds)
    .gte("debut", depuis)
    .lt("debut", fin.toISOString())
    .order("debut");

  if (filtres.portee === "mes") requete = requete.or(`assignee_id.eq.${moiId},cree_par.eq.${moiId}`);
  if (filtres.assignee === "aucun") requete = requete.is("assignee_id", null);
  else if (filtres.assignee) requete = requete.eq("assignee_id", filtres.assignee);
  if (filtres.masquerTerminees) requete = requete.not("statut", "in", "(terminee,annulee)");

  const { data, error } = await requete.limit(1000);
  if (error) throw error;
  return (data ?? []) as unknown as Tache[];
}

export type Accueil = {
  urgentes: Tache[];
  manquees: Tache[];
  prochaines: Tache[];
  calculeLe: string;
};

/**
 * Les trois listes de la page d'accueil, sans doublon :
 *  1. urgentes non terminées (statut « à faire » ou « en cours ») ;
 *  2. manquées : début passé et toujours « à faire » ;
 *  3. prochaines : aujourd'hui et les 7 jours suivants, encore à faire ou en cours.
 * Une tâche n'apparaît que dans la première liste qui la concerne.
 */
export async function tachesAccueil(supabase: Client): Promise<Accueil> {
  const b = bornesAccueil(maintenant());

  const [urgentes, manquees, prochaines] = await Promise.all([
    supabase
      .from("taches")
      .select(SELECTION_TACHE)
      .eq("urgente", true)
      .in("statut", ["a_faire", "en_cours"])
      .order("debut")
      .limit(100),
    supabase
      .from("taches")
      .select(SELECTION_TACHE)
      .eq("statut", "a_faire")
      .lt("debut", b.maintenant)
      .order("debut", { ascending: false })
      .limit(100),
    supabase
      .from("taches")
      .select(SELECTION_TACHE)
      .in("statut", ["a_faire", "en_cours"])
      .gte("debut", b.debutAujourdhui)
      .lte("debut", b.finFenetre)
      .order("debut")
      .limit(300),
  ]);

  const erreur = urgentes.error ?? manquees.error ?? prochaines.error;
  if (erreur) throw erreur;

  const vus = new Set<string>();
  const garder = (liste: unknown[] | null) =>
    ((liste ?? []) as Tache[]).filter((t) => {
      if (vus.has(t.id)) return false;
      vus.add(t.id);
      return true;
    });

  return {
    urgentes: garder(urgentes.data),
    manquees: garder(manquees.data),
    prochaines: garder(prochaines.data),
    calculeLe: b.maintenant,
  };
}

/** Une tâche « manquée » : début passé et toujours « à faire ». */
export function estManquee(t: Pick<Tache, "debut" | "statut">, ref: Date = new Date()) {
  return t.statut === "a_faire" && new Date(t.debut) < ref;
}

/** Tous les dossiers visibles, du premier qui commence au dernier. */
export async function tousLesDossiers(supabase: Client): Promise<Dossier[]> {
  const { data, error } = await supabase.from("dossiers").select(SELECTION_DOSSIER).order("debut", { ascending: false }).limit(1000);
  if (error) throw error;
  return ((data ?? []) as unknown as Dossier[]).reverse();
}

/** « Nos gars », y compris ceux qu'on ne propose plus. */
export async function tousLesEquipiers(supabase: Client): Promise<Equipier[]> {
  const { data, error } = await supabase.from("equipiers").select("id, nom, actif").order("nom").limit(1000);
  if (error) throw error;
  return data ?? [];
}

const PAGE = 1000;

/** Les jours travaillés entre deux dates, sur tous les dossiers. Lus par paquets : Supabase s'arrête à 1000 lignes. */
export async function joursTravailles(supabase: Client, debut: string, fin: string): Promise<JourTravaille[]> {
  const jours: JourTravaille[] = [];
  for (;;) {
    const { data, error } = await supabase
      .from("jours_travailles")
      .select("dossier_id, equipier_id, jour")
      .gte("jour", debut)
      .lte("jour", fin)
      .order("jour")
      .order("equipier_id")
      .order("dossier_id")
      .range(jours.length, jours.length + PAGE - 1);
    if (error) throw error;
    jours.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return jours;
  }
}

/** Les équipes prévues des dossiers qui se terminent à partir de ce jour. */
export async function equipesPrevues(supabase: Client, depuis: string): Promise<MembrePrevu[]> {
  const { data, error } = await supabase.from("dossiers_equipe").select("dossier_id, equipier_id, dossiers!inner(fin)").gte("dossiers.fin", depuis).order("ajoute_le", { ascending: false }).limit(1000);
  if (error) throw error;
  return (data ?? []).map(({ dossier_id, equipier_id }) => ({ dossier_id, equipier_id }));
}

/** Combien de jours sont cochés sur ce dossier (à annoncer avant de le supprimer). */
export async function nombreDeJours(supabase: Client, dossierId: string) {
  const { count, error } = await supabase.from("jours_travailles").select("jour", { count: "exact", head: true }).eq("dossier_id", dossierId);
  if (error) throw error;
  return count ?? 0;
}
