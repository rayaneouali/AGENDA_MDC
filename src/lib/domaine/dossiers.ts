import { DateTime } from "luxon";
import { FUSEAU, maintenant } from "./dates";
import type { Dossier } from "./types";

/**
 * Les calculs de la frise des dossiers. Un dossier va du premier au dernier
 * jour INCLUS ; ses dates sont des jours (« 2026-03-02 »), jamais des heures.
 */

export type VueFrise = "mois" | "trimestre" | "annee";
export type Dates = Pick<Dossier, "debut" | "fin">;

const FORMAT = "yyyy-LL-dd";

export function jourDe(date: string) {
  return DateTime.fromFormat(date, FORMAT, { zone: FUSEAU });
}

export function versDate(d: DateTime) {
  return d.toFormat(FORMAT);
}

/** Nombre de jours de a à b (le changement d'heure ne compte pas pour un jour). */
export function ecartJours(a: DateTime, b: DateTime) {
  return Math.round(b.startOf("day").diff(a.startOf("day"), "days").days);
}

/** Durée en jours, premier et dernier jour compris. */
export function dureeJours(d: Dates) {
  return ecartJours(jourDe(d.debut), jourDe(d.fin)) + 1;
}

/** Jours de travail, du lundi au vendredi, premier et dernier jour compris. */
export function joursDeTravail(d: Dates) {
  const debut = jourDe(d.debut);
  return Array.from({ length: dureeJours(d) }, (_, i) => debut.plus({ days: i }).weekday).filter((j) => j <= 5).length;
}

/** Les durées proposées sous les dates. */
export const DUREES = [
  { libelle: "1 semaine", ajout: { weeks: 1 } },
  { libelle: "2 semaines", ajout: { weeks: 2 } },
  { libelle: "1 mois", ajout: { months: 1 } },
  { libelle: "3 mois", ajout: { months: 3 } },
];

/**
 * Dernier jour d'un dossier qui dure `ajout` : toujours un vendredi, parce qu'on
 * travaille du lundi au vendredi. « 1 semaine » à partir d'un lundi s'arrête donc
 * le vendredi de la même semaine ; sinon, c'est le vendredi le plus proche.
 */
export function finApres(debut: string, ajout: { weeks?: number; months?: number }) {
  const fin = jourDe(debut).plus(ajout).minus({ days: 1 });
  return versDate(fin.plus({ days: fin.weekday === 1 ? -3 : 5 - fin.weekday }));
}

/** Le premier jour change, la durée reste : « 1 semaine » reste une semaine qui finit un vendredi. */
export function garderLaDuree(d: Dates, debut: string) {
  const choisie = DUREES.find((x) => finApres(d.debut, x.ajout) === d.fin);
  if (choisie) return finApres(debut, choisie.ajout);
  const fin = jourDe(debut).plus({ days: dureeJours(d) - 1 });
  const vendredi = versDate(fin.minus({ days: Math.max(0, fin.weekday - 5) }));
  // Une fin choisie exprès un week-end est respectée.
  return jourDe(d.fin).weekday > 5 || vendredi < debut ? versDate(fin) : vendredi;
}

export type EtatDossier = "a_venir" | "en_cours" | "termine";

export function etatDossier(d: Dates, ref: DateTime = maintenant()): EtatDossier {
  const auj = versDate(ref);
  return d.debut > auj ? "a_venir" : d.fin < auj ? "termine" : "en_cours";
}

const jours = (n: number) => `${n} jour${n > 1 ? "s" : ""}`;

/** « Dans 9 jours », « Reste 12 jours », « Dernier jour », « Terminé ». */
export function echeance(d: Dates, ref: DateTime = maintenant()) {
  const etat = etatDossier(d, ref);
  if (etat === "termine") return "Terminé";
  if (etat === "a_venir") {
    const n = ecartJours(ref, jourDe(d.debut));
    return n === 1 ? "Demain" : `Dans ${jours(n)}`;
  }
  const n = ecartJours(ref, jourDe(d.fin));
  return n === 0 ? "Dernier jour" : `Reste ${jours(n)}`;
}

/** « 5 janv. → 20 févr. », avec l'année dès qu'elle n'est pas celle en cours (une seule fois si c'est la même). */
export function texteDates(d: Dates, ref: DateTime = maintenant()) {
  const debut = jourDe(d.debut);
  const fin = jourDe(d.fin);
  const annee = (j: DateTime) => (j.year === ref.year ? "d LLL" : "d LLL yyyy");
  return `${debut.toFormat(debut.year === fin.year ? "d LLL" : annee(debut))} → ${fin.toFormat(annee(fin))}`;
}

/* ------------------------------------------------------------------ */
/* La période affichée                                                 */
/* ------------------------------------------------------------------ */

export type Fenetre = { debut: DateTime; jours: number };

const MOIS_PAR_VUE: Record<VueFrise, number> = { mois: 1, trimestre: 3, annee: 12 };

/** La période affichée : le mois de `ref`, seul ou avec les 2 ou 11 suivants. */
export function fenetre(vue: VueFrise, ref: DateTime): Fenetre {
  const debut = ref.setZone(FUSEAU).startOf("month");
  return { debut, jours: ecartJours(debut, debut.plus({ months: MOIS_PAR_VUE[vue] })) };
}

/** Période suivante (1) ou précédente (-1) : d'un mois, ou de trois quand on voit l'année. */
export function deplacerPeriode(vue: VueFrise, ref: DateTime, sens: 1 | -1) {
  return ref.startOf("month").plus({ months: vue === "annee" ? 3 * sens : sens });
}

export function titreFenetre(vue: VueFrise, f: Fenetre) {
  if (vue === "mois") return f.debut.toFormat("LLLL yyyy");
  return `${f.debut.toFormat("LLL")} – ${f.debut.plus({ months: MOIS_PAR_VUE[vue] - 1 }).toFormat("LLL yyyy")}`;
}

export type Place = {
  /** Position et largeur, en % de la période affichée. */
  gauche: number;
  largeur: number;
  /** Le dossier a commencé avant la période, ou continue après. */
  avant: boolean;
  apres: boolean;
};

/** Où dessiner un dossier sur la frise ; null s'il est entièrement hors de la période. */
export function placer(d: Dates, f: Fenetre): Place | null {
  const debut = ecartJours(f.debut, jourDe(d.debut));
  const fin = ecartJours(f.debut, jourDe(d.fin)) + 1;
  if (fin <= 0 || debut >= f.jours) return null;
  const a = Math.max(debut, 0);
  const b = Math.min(fin, f.jours);
  return { gauche: (a / f.jours) * 100, largeur: ((b - a) / f.jours) * 100, avant: debut < 0, apres: fin > f.jours };
}

/** Place du trait « aujourd'hui », au milieu de la journée ; null s'il est hors de la période. */
export function placeAujourdhui(f: Fenetre, ref: DateTime = maintenant()) {
  const n = ecartJours(f.debut, ref);
  return n < 0 || n >= f.jours ? null : ((n + 0.5) / f.jours) * 100;
}

/** Part déjà écoulée du dossier dans la partie affichée, en % de la barre (jusqu'au trait « aujourd'hui »). */
export function partEcoulee(d: Dates, f: Fenetre, ref: DateTime = maintenant()) {
  const a = Math.max(ecartJours(f.debut, jourDe(d.debut)), 0);
  const b = Math.min(ecartJours(f.debut, jourDe(d.fin)) + 1, f.jours);
  const auj = ecartJours(f.debut, ref) + 0.5;
  return Math.min(Math.max((auj - a) / (b - a), 0), 1) * 100;
}

export type Repere = { cle: string; position: number; largeur: number; long: string; court: string; annee: string };

/** Les mois de la période, avec leur place. */
export function reperesMois(f: Fenetre): Repere[] {
  const sortie: Repere[] = [];
  for (let m = f.debut; ecartJours(f.debut, m) < f.jours; m = m.plus({ months: 1 })) {
    sortie.push({
      cle: m.toFormat("yyyy-LL"),
      position: (ecartJours(f.debut, m) / f.jours) * 100,
      largeur: (m.daysInMonth! / f.jours) * 100,
      long: m.toFormat("LLLL"),
      court: m.toFormat("LLL"),
      annee: m.toFormat("yyyy"),
    });
  }
  return sortie;
}

/** Tous les jours de la période (vue Mois), ou seulement les lundis (vue 3 mois). */
export function reperesJours(f: Fenetre, lundisSeuls: boolean) {
  return Array.from({ length: f.jours }, (_, i) => f.debut.plus({ days: i }))
    .map((j, i) => ({ cle: versDate(j), position: (i / f.jours) * 100, largeur: 100 / f.jours, numero: j.day, lettre: j.toFormat("ccccc"), semaine: j.weekday }))
    .filter((j) => !lundisSeuls || j.semaine === 1);
}

/* ------------------------------------------------------------------ */
/* Déplacer, prolonger                                                 */
/* ------------------------------------------------------------------ */

export type Geste = "bouger" | "debut" | "fin";

/** Nouvelles dates après un glissement de `n` jours. Un dossier garde toujours au moins un jour. */
export function decaler(d: Dates, geste: Geste, n: number): Dates {
  const debut = jourDe(d.debut);
  const fin = jourDe(d.fin);
  if (geste === "bouger") return { debut: versDate(debut.plus({ days: n })), fin: versDate(fin.plus({ days: n })) };
  if (geste === "debut") {
    const nouveau = versDate(debut.plus({ days: n }));
    return { debut: nouveau > d.fin ? d.fin : nouveau, fin: d.fin };
  }
  const nouvelle = versDate(fin.plus({ days: n }));
  return { debut: d.debut, fin: nouvelle < d.debut ? d.debut : nouvelle };
}

/* ------------------------------------------------------------------ */
/* Liste et couleurs                                                   */
/* ------------------------------------------------------------------ */

/** Le premier qui commence en haut ; à égalité, le premier qui finit. */
export function trier<T extends Dates & { nom: string }>(dossiers: T[]): T[] {
  return [...dossiers].sort((a, b) => a.debut.localeCompare(b.debut) || a.fin.localeCompare(b.fin) || a.nom.localeCompare(b.nom, "fr"));
}

/** Les autres dossiers dont au moins un jour tombe dans ces dates. */
export function enMemeTemps<T extends Dates & { id: string }>(dossiers: T[], d: Dates, sauf?: string) {
  return dossiers.filter((x) => x.id !== sauf && x.debut <= d.fin && x.fin >= d.debut);
}

/** Ni rouge (urgence) ni ambre : ces couleurs ont déjà un sens dans l'agenda. */
export const COULEURS_DOSSIER = [
  { valeur: "#8052ff", nom: "Violet" },
  { valeur: "#4c9dff", nom: "Bleu" },
  { valeur: "#2fcf9b", nom: "Vert" },
  { valeur: "#e07adf", nom: "Rose" },
  { valeur: "#46c8e8", nom: "Turquoise" },
  { valeur: "#b6d94c", nom: "Citron vert" },
  { valeur: "#f08a5d", nom: "Orange" },
  { valeur: "#9aa7ff", nom: "Lavande" },
] as const;

/** Pour un nouveau dossier : la couleur la moins utilisée parmi les dossiers non terminés. */
export function couleurProposee(dossiers: (Dates & { couleur: string })[], ref: DateTime = maintenant()) {
  const usage = (c: string) => dossiers.filter((d) => d.couleur === c && etatDossier(d, ref) !== "termine").length;
  return COULEURS_DOSSIER.map((c) => c.valeur).reduce((mieux, c) => (usage(c) < usage(mieux) ? c : mieux));
}
