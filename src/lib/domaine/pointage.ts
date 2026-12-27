import type { DateTime } from "luxon";
import { maintenant } from "./dates";
import { ecartJours, enMemeTemps, etatDossier, jourDe, versDate, type Dates } from "./dossiers";
import type { Equipier, JourTravaille, MembrePrevu } from "./types";

/**
 * « Nos gars » : prévoir l'équipe d'un dossier, cocher chaque jour qui y
 * travaille, puis lire le total de chacun. Un gars n'est que sur un dossier à la
 * fois : la base refuse le deuxième.
 */

/* ------------------------------------------------------------------ */
/* Cocher                                                              */
/* ------------------------------------------------------------------ */

/** Les 7 jours de la semaine qui contient ce jour, du lundi au dimanche. */
export function semaineDe(jour: string) {
  const lundi = jourDe(jour).startOf("week");
  return Array.from({ length: 7 }, (_, i) => versDate(lundi.plus({ days: i })));
}

/** Premier et dernier jour à cocher : les dates du dossier, sans aller plus loin qu'aujourd'hui. Null s'il n'a pas commencé. */
export function joursACocher(d: Dates, ref: DateTime = maintenant()): Dates | null {
  const auj = versDate(ref);
  return d.debut > auj ? null : { debut: d.debut, fin: d.fin < auj ? d.fin : auj };
}

/** Le même jour, une semaine avant ou après, sans sortir des jours à cocher. */
export function semaineVoisine(jour: string, sens: 1 | -1, limites: Dates) {
  const voulu = versDate(jourDe(jour).plus({ weeks: sens }));
  return voulu < limites.debut ? limites.debut : voulu > limites.fin ? limites.fin : voulu;
}

export type Veille = { jour: string; equipiers: string[] };

/** Le dernier jour pointé avant celui-ci (le vendredi pour un lundi), et qui était là. */
export function veilleDe(joursDuDossier: JourTravaille[], jour: string): Veille | null {
  const avant = joursDuDossier.filter((j) => j.jour < jour);
  if (!avant.length) return null;
  const dernier = avant.reduce((max, j) => (j.jour > max ? j.jour : max), "");
  return { jour: dernier, equipiers: avant.filter((j) => j.jour === dernier).map((j) => j.equipier_id) };
}

/** « Les mêmes qu'hier ? », « Les mêmes que vendredi ? », « Les mêmes que le 12 déc. ? » */
export function questionVeille(veille: string, jour: string, ref: DateTime = maintenant()) {
  const v = jourDe(veille);
  if (ecartJours(v, ref) === 1) return "Les mêmes qu'hier ?";
  return ecartJours(v, jourDe(jour)) < 7 ? `Les mêmes que ${v.toFormat("cccc")} ?` : `Les mêmes que le ${v.toFormat("d LLL")} ?`;
}

/**
 * Les gars à montrer pour ce jour : le chef, puis ceux qui étaient prévus ou ont
 * déjà travaillé sur ce dossier, puis les autres. L'ordre ne dépend pas des cases du jour
 * affiché : les lignes ne bougent pas pendant qu'on coche.
 */
export function garsDuJour(equipiers: Equipier[], joursDuDossier: JourTravaille[], jour: string, chefId: string | null, prevus: string[] = []) {
  const habitues = new Set([...prevus, ...joursDuDossier.filter((j) => j.jour !== jour).map((j) => j.equipier_id)]);
  const coches = new Set(joursDuDossier.filter((j) => j.jour === jour).map((j) => j.equipier_id));
  const rang = (e: Equipier) => (e.id === chefId ? 0 : habitues.has(e.id) ? 1 : 2);
  return equipiers.filter((e) => e.actif || coches.has(e.id)).sort((a, b) => rang(a) - rang(b) || parNom(a, b));
}

type DossierDate = Dates & { id: string };

/** Avant le début : les gars déjà prévus sur un autre dossier à venir aux mêmes dates. On ne peut pas les prévoir deux fois. */
export function dejaPrevus<T extends DossierDate>(equipes: MembrePrevu[], dossier: DossierDate, dossiers: T[], ref: DateTime = maintenant()) {
  const autres = new Map(enMemeTemps(dossiers, dossier, dossier.id).filter((d) => etatDossier(d, ref) === "a_venir").map((d) => [d.id, d]));
  return new Map(equipes.flatMap((m) => (autres.has(m.dossier_id) ? [[m.equipier_id, autres.get(m.dossier_id)!] as const] : [])));
}

/** Avant le début : les gars dont le dernier jour coché est sur un dossier en cours qui déborde sur celui-ci. À savoir, sans l'interdire. */
export function encoreAilleurs<T extends DossierDate>(jours: JourTravaille[], dossier: DossierDate, dossiers: T[], ref: DateTime = maintenant()) {
  const enCours = new Map(enMemeTemps(dossiers, dossier, dossier.id).filter((d) => etatDossier(d, ref) === "en_cours").map((d) => [d.id, d]));
  const dernier = new Map<string, JourTravaille>();
  for (const j of jours) if (j.jour >= (dernier.get(j.equipier_id)?.jour ?? "")) dernier.set(j.equipier_id, j);
  return new Map([...dernier].flatMap(([id, j]) => (enCours.has(j.dossier_id) ? [[id, enCours.get(j.dossier_id)!] as const] : [])));
}

const parNom = (a: Equipier, b: Equipier) => a.nom.localeCompare(b.nom, "fr");

/* ------------------------------------------------------------------ */
/* Compter                                                             */
/* ------------------------------------------------------------------ */

export type LigneRecap = {
  equipier: Equipier;
  /** Jours travaillés. */
  total: number;
  /** Par dossier, du plus de jours au moins de jours. */
  dossiers: { dossierId: string; jours: number }[];
  /** Pour chaque jour travaillé, le dossier. */
  parJour: Map<string, string>;
};

/** Une ligne par gars, par ordre alphabétique. Quelqu'un sorti de la liste n'apparaît que s'il a travaillé. */
export function recapituler(equipiers: Equipier[], jours: JourTravaille[]): LigneRecap[] {
  const lignes = new Map(equipiers.map((equipier) => [equipier.id, { equipier, parJour: new Map<string, string>(), parDossier: new Map<string, number>() }]));
  for (const j of jours) {
    const l = lignes.get(j.equipier_id);
    if (!l) continue;
    l.parJour.set(j.jour, j.dossier_id);
    l.parDossier.set(j.dossier_id, (l.parDossier.get(j.dossier_id) ?? 0) + 1);
  }
  return [...lignes.values()]
    .filter((l) => l.equipier.actif || l.parJour.size > 0)
    .map(({ equipier, parJour, parDossier }) => ({
      equipier,
      parJour,
      total: parJour.size,
      dossiers: [...parDossier].map(([dossierId, n]) => ({ dossierId, jours: n })).sort((a, b) => b.jours - a.jours || a.dossierId.localeCompare(b.dossierId)),
    }))
    .sort((a, b) => parNom(a.equipier, b.equipier));
}

/** Jours travaillés dans un mois (« 2026-12 »). */
export function joursDuMois(l: Pick<LigneRecap, "parJour">, mois: string) {
  return [...l.parJour.keys()].filter((j) => j.startsWith(`${mois}-`)).length;
}

export function texteJours(n: number) {
  return `${n} jour${n > 1 ? "s" : ""}`;
}

/* ------------------------------------------------------------------ */
/* Les noms                                                            */
/* ------------------------------------------------------------------ */

/** Pour comparer : sans majuscules, accents ni espaces en trop. */
export function cleNom(nom: string) {
  return nom.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** « karim  benali » → « Karim Benali » ; un nom déjà écrit avec des majuscules reste tel quel. */
export function nomPropre(saisie: string) {
  const nom = saisie.replace(/\s+/g, " ").trim();
  return nom === nom.toLowerCase() ? nom.replace(/(^|[\s'-])\p{L}/gu, (x) => x.toUpperCase()) : nom;
}

/** Des noms tapés ou collés d'un coup : un par ligne, ou séparés par des virgules. */
export function lireNoms(saisie: string, equipiers: Equipier[]) {
  const connus = new Map(equipiers.map((e) => [cleNom(e.nom), e]));
  const nouveaux = new Map<string, string>();
  const reviennent = new Set<Equipier>();
  const dejaLa = new Set<Equipier>();
  for (const nom of saisie.split(/[,;\n]+/).map(nomPropre).filter(Boolean)) {
    const connu = connus.get(cleNom(nom));
    if (!connu) nouveaux.set(cleNom(nom), nouveaux.get(cleNom(nom)) ?? nom);
    else (connu.actif ? dejaLa : reviennent).add(connu);
  }
  return { nouveaux: [...nouveaux.values()], reviennent: [...reviennent], dejaLa: [...dejaLa] };
}
