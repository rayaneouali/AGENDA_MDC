import { DateTime } from "luxon";
import { FUSEAU } from "@/lib/domaine/dates";

/**
 * Ce que l'assistant peut demander, table par table. Les droits sont ceux de son
 * compte (responsable de chaque section), appliqués par la base. Ici, on évite
 * seulement les accidents : une heure mal comprise, ou un effacement en masse.
 */

type Methode = "GET" | "POST" | "PATCH" | "DELETE";
type Table = { methodes: Methode[]; role: string; /** Filtres exigés pour modifier ou supprimer. */ cible?: string[] };

export const TABLES: Record<string, Table> = {
  taches: { methodes: ["GET", "POST", "PATCH", "DELETE"], cible: ["id"], role: "Les tâches. À remplir : section_id, titre, debut. Facultatif : fin, client, adresse, vehicule, chef_equipe (section operationnel seulement), observations, urgente, statut (a_faire, en_cours, terminee, annulee), assignee_id (un profil qui a accès à la section)." },
  dossiers: { methodes: ["GET", "POST", "PATCH", "DELETE"], cible: ["id"], role: "Les chantiers. À remplir : section_id (celle de genre dossiers), nom, debut et fin (AAAA-MM-JJ), couleur (#rrggbb). Facultatif : client, observations, chef_id (un equipier)." },
  equipiers: { methodes: ["GET", "POST", "PATCH"], cible: ["id"], role: "« Nos gars ». À remplir : nom. actif=false : ne plus le proposer." },
  dossiers_equipe: { methodes: ["GET", "POST", "DELETE"], cible: ["dossier_id", "equipier_id"], role: "L'équipe prévue avant le début d'un dossier : dossier_id, equipier_id." },
  jours_travailles: { methodes: ["GET", "POST", "DELETE"], cible: ["dossier_id", "jour"], role: "Qui a travaillé : dossier_id, equipier_id, jour (AAAA-MM-JJ, jamais à venir). Un seul dossier par gars et par jour." },
  sections: { methodes: ["GET"], role: "Les sections de l'agenda (lecture)." },
  profils: { methodes: ["GET"], role: "Les personnes de l'équipe (lecture)." },
};

export const MODE_D_EMPLOI = {
  adresse: "/api/assistant/<table>. Filtres, tri et choix des colonnes comme PostgREST : ?debut=gte.2027-01-01&order=debut&select=id,titre,debut",
  heures: "debut et fin d'une tâche sont en heure de Paris. Sans fuseau (2027-01-05T08:30), l'heure est comprise comme celle de Paris.",
  ajouter: "POST avec un objet ou une liste d'objets de mêmes champs (50 au maximum) : tout passe, ou rien.",
  modifier_supprimer: "PATCH et DELETE désignent les lignes : ?id=eq.<id> ou ?id=in.(<id>,<id>), 50 au maximum.",
  attention: "Une suppression est définitive. Supprimer un dossier efface aussi ses jours travaillés : s'il en a, la demande est refusée tant qu'elle ne porte pas &confirmer=oui.",
  tables: Object.fromEntries(Object.entries(TABLES).map(([nom, t]) => [nom, `${t.methodes.join(", ")}. ${t.role}`])),
};

export const MAX_LIGNES = 50;
const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const PRECIS = new RegExp(`^(?:eq\\.${UUID}|in\\.\\(${UUID}(?:,${UUID}){0,${MAX_LIGNES - 1}}\\))$`, "i");
const JOUR = /^eq\.\d{4}-\d{2}-\d{2}$/;

/** Null si la demande est recevable, sinon la raison du refus. */
export function refusDemande(table: string, methode: Methode, params: URLSearchParams): string | null {
  const t = Object.hasOwn(TABLES, table) ? TABLES[table] : null;
  if (!t) return `Table inconnue. Au choix : ${Object.keys(TABLES).join(", ")}.`;
  if (!t.methodes.includes(methode)) return `${methode} n'existe pas pour ${table}. Au choix : ${t.methodes.join(", ")}.`;
  if (methode === "PATCH" || methode === "DELETE") {
    for (const champ of t.cible ?? []) {
      const valeurs = params.getAll(champ);
      if (!valeurs.length || !valeurs.every((v) => (champ === "jour" ? JOUR : PRECIS).test(v))) {
        return `Désignez les lignes avec ${(t.cible ?? []).map((c) => `${c}=eq.…`).join("&")} (ou in.(…), ${MAX_LIGNES} au maximum) : pas de changement en masse.`;
      }
    }
  }
  return null;
}

const SANS_FUSEAU = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;
const AVEC_FUSEAU = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)$/i;

type Corps = { ok: true; corps: unknown } | { ok: false; erreur: string };

/** Le corps d'un ajout ou d'une modification : une forme claire, et des heures sans ambiguïté pour les tâches. */
export function lireCorps(table: string, methode: Methode, brut: unknown): Corps {
  const liste = Array.isArray(brut) ? brut : [brut];
  if (methode === "PATCH" && Array.isArray(brut)) return { ok: false, erreur: "PATCH attend un seul objet : les champs à changer." };
  if (!liste.length || liste.length > MAX_LIGNES) return { ok: false, erreur: `Entre 1 et ${MAX_LIGNES} lignes par envoi.` };
  if (!liste.every((l) => l && typeof l === "object" && !Array.isArray(l) && Object.keys(l).length)) return { ok: false, erreur: "Chaque ligne est un objet JSON non vide." };
  if (table !== "taches") return { ok: true, corps: brut };

  const lignes: Record<string, unknown>[] = [];
  for (const [i, l] of (liste as Record<string, unknown>[]).entries()) {
    const ligne = { ...l };
    for (const champ of ["debut", "fin"]) {
      const v = ligne[champ];
      if (v == null) continue;
      const d = typeof v === "string" && (SANS_FUSEAU.test(v) || AVEC_FUSEAU.test(v)) ? DateTime.fromISO(v.replace(" ", "T"), { zone: FUSEAU }) : null;
      if (!d?.isValid || d.year < 2000 || d.year > 2099) return { ok: false, erreur: `Ligne ${i + 1}, ${champ} : forme attendue 2027-01-05T08:30 (heure de Paris).` };
      ligne[champ] = d.toUTC().toISO();
    }
    lignes.push(ligne);
  }
  return { ok: true, corps: Array.isArray(brut) ? lignes : lignes[0] };
}

/** Les filtres d'heure sans fuseau (debut=gte.2027-01-05T08:00, ou un jour seul) sont eux aussi à l'heure de Paris. */
export function filtresParis(table: string, params: URLSearchParams) {
  if (table !== "taches") return params;
  const sortie = new URLSearchParams();
  for (const [nom, v] of params) {
    const m = (nom === "debut" || nom === "fin") && /^((?:not\.)?(?:eq|neq|gt|gte|lt|lte)\.)(\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?)$/.exec(v);
    const d = m && DateTime.fromISO(m[2], { zone: FUSEAU });
    sortie.append(nom, m && d && d.isValid ? m[1] + d.toUTC().toISO() : v);
  }
  return sortie;
}

/** Les heures renvoyées se lisent à l'heure de Paris : 2027-01-05T08:30:00+01:00. */
export function heuresParis(table: string, lignes: unknown): unknown {
  if (table !== "taches" || !Array.isArray(lignes)) return lignes;
  return lignes.map((l: Record<string, unknown>) => {
    const ligne = { ...l };
    for (const champ of ["debut", "fin"]) {
      if (typeof ligne[champ] === "string") ligne[champ] = DateTime.fromISO(ligne[champ], { zone: FUSEAU }).toISO({ suppressMilliseconds: true });
    }
    return ligne;
  });
}
