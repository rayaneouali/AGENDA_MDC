import type { Contexte, Section } from "./types";

/**
 * Les calendriers du rayonnage (Opérationnel, Bureau, Projets parallèles).
 * La section « Dossiers » est à part : une frise, voir dossiers.ts.
 *
 * Chaque section a sa couleur, enregistrée en base : c'est elle qui colore ses
 * tâches dans tous les calendriers. Le rouge (urgence) et l'ambre ne sont
 * jamais utilisés pour une section.
 *
 * Les listes reçues sont déjà filtrées par les règles RLS : chacun ne voit que
 * ses sections (l'admin les voit toutes).
 */

/** Couleur de secours, si une tâche arrive sans sa section (cas anormal). */
export const COULEUR_PAR_DEFAUT = "#8052ff";

export function couleurSection(section: Pick<Section, "couleur"> | null | undefined) {
  return section?.couleur ?? COULEUR_PAR_DEFAUT;
}

/** « 128 82 255 » : la couleur en canaux, pour les fonds teintés en CSS (rgb(… / 0.2)). */
export function canauxRgb(hex: string) {
  const propre = /^#[0-9a-f]{6}$/i.test(hex) ? hex : COULEUR_PAR_DEFAUT;
  return [1, 3, 5].map((i) => parseInt(propre.slice(i, i + 2), 16)).join(" ");
}

/**
 * Le calendrier Global n'a de sens que pour quelqu'un qui voit au moins deux
 * sections : sinon il serait identique à sa seule section.
 */
export function aCalendrierGlobal(sections: unknown[]) {
  return sections.length >= 2;
}

/**
 * Mélange la couleur d'une section avec le fond sombre de l'application :
 * c'est le fond des tâches dans les calendriers (lisible avec un texte blanc).
 * `part` = proportion de la couleur de la section (0 à 1).
 */
export function melangerAvecFond(hex: string, part = 0.34, fond = "#0b0b0e") {
  const lire = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = lire(/^#[0-9a-f]{6}$/i.test(hex) ? hex : COULEUR_PAR_DEFAUT);
  const b = lire(fond);
  return `#${a.map((c, i) => Math.round(c * part + b[i] * (1 - part)).toString(16).padStart(2, "0")).join("")}`;
}

/** Toutes mes sections, « Dossiers » comprise (pour la liste de mes accès). */
export function toutesMesSections(ctx: Pick<Contexte, "sections" | "sectionDossiers">) {
  return ctx.sectionDossiers ? [...ctx.sections, ctx.sectionDossiers] : ctx.sections;
}
