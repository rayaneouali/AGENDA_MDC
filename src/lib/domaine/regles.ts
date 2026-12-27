import { estAssistant } from "@/lib/assistant/cle";
import type { Contexte, Role, Tache } from "./types";

/**
 * Miroir, côté interface, des règles appliquées par la base (RLS + déclencheurs).
 * Sert UNIQUEMENT à afficher ou masquer des boutons : même si quelqu'un
 * contournait l'interface, la base refuserait l'opération.
 */

export function roleDans(ctx: Contexte, sectionId: string): Role | "admin" | null {
  if (ctx.moi.est_admin) return "admin";
  return ctx.mesRoles[sectionId] ?? null;
}

export function estEncadrement(ctx: Contexte, sectionId: string) {
  const r = roleDans(ctx, sectionId);
  return r === "admin" || r === "responsable";
}

export function peutCreerDans(ctx: Contexte, sectionId: string) {
  return roleDans(ctx, sectionId) !== null;
}

/** Peut modifier tous les champs (titre, dates, assignation…), donc aussi la déplacer dans le calendrier. */
export function peutModifierEntierement(ctx: Contexte, t: Pick<Tache, "section_id" | "cree_par" | "assignee_id">) {
  if (estEncadrement(ctx, t.section_id)) return true;
  if (roleDans(ctx, t.section_id) !== "employe") return false;
  return t.cree_par === ctx.moi.id && (t.assignee_id === null || t.assignee_id === ctx.moi.id);
}

/** Peut au moins changer le statut. */
export function peutChangerStatut(ctx: Contexte, t: Pick<Tache, "section_id" | "cree_par" | "assignee_id">) {
  if (peutModifierEntierement(ctx, t)) return true;
  return roleDans(ctx, t.section_id) === "employe" && t.assignee_id === ctx.moi.id;
}

/**
 * Pourquoi je ne peux pas déplacer (changer l'horaire de) cette tâche : affiché
 * quand on essaie de la faire glisser dans le calendrier. null si je le peux.
 */
export function pourquoiNonDeplacable(
  ctx: Contexte,
  t: Pick<Tache, "section_id" | "cree_par" | "assignee_id"> & { createur?: { nom: string | null; email: string } | null },
): string | null {
  if (peutModifierEntierement(ctx, t)) return null;
  if (roleDans(ctx, t.section_id) === "employe" && t.assignee_id === ctx.moi.id) {
    const qui = t.createur ? (t.createur.nom?.trim() || t.createur.email) : "votre responsable";
    return `Cette tâche vous a été confiée par ${qui} : vous pouvez changer son statut, mais pas son horaire.`;
  }
  return "Vous ne pouvez pas changer l'horaire de cette tâche.";
}

export function peutSupprimer(ctx: Contexte, t: Pick<Tache, "section_id">) {
  return estEncadrement(ctx, t.section_id);
}

/** Personnes à qui je peux assigner une tâche de cette section (jamais l'assistant). */
export function assignablesDans(ctx: Contexte, sectionId: string) {
  if (!estEncadrement(ctx, sectionId)) {
    return ctx.personnes.filter((p) => p.id === ctx.moi.id);
  }
  const membres = new Set(ctx.acces.filter((a) => a.section_id === sectionId).map((a) => a.profil_id));
  return ctx.personnes.filter((p) => (membres.has(p.id) && !estAssistant(p)) || (ctx.moi.est_admin && p.id === ctx.moi.id));
}

/** Sections dans lesquelles je peux créer une tâche, dans l'ordre d'affichage. */
export function sectionsCreables(ctx: Contexte) {
  return ctx.sections.filter((s) => peutCreerDans(ctx, s.id));
}

/**
 * Section proposée par défaut pour une nouvelle tâche, selon la page affichée :
 * la section du calendrier ouvert, sinon (accueil, Global) la première où je peux créer.
 */
export function sectionParDefaut(ctx: Contexte, slug: string | null): string | null {
  const ouverte = ctx.sections.find((s) => s.slug === slug);
  if (ouverte && peutCreerDans(ctx, ouverte.id)) return ouverte.id;
  return sectionsCreables(ctx)[0]?.id ?? null;
}

/** Sections vers lesquelles l'encadrement peut déplacer une tâche. */
export function sectionsEncadrees(ctx: Contexte) {
  return ctx.sections.filter((s) => estEncadrement(ctx, s.id));
}

/** Peut créer, modifier et supprimer les dossiers (les autres membres de la section les consultent). */
export function peutGererDossiers(ctx: Contexte) {
  return ctx.sectionDossiers !== null && estEncadrement(ctx, ctx.sectionDossiers.id);
}
