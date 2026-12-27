"use client";

import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { messageErreur } from "./erreurs";
import { SELECTION_DOSSIER, SELECTION_TACHE, type Dossier, type Equipier, type SaisieDossier, type SaisieTache, type Statut, type Tache } from "./types";

/**
 * Écritures faites depuis le navigateur. La base vérifie chaque opération
 * (RLS + déclencheurs) : un refus remonte ici sous forme de message clair.
 */

export type Resultat<T> = { ok: true; valeur: T } | { ok: false; erreur: string };

const EVENEMENT = "agenda:taches-modifiees";

/** Prévient les autres composants de la page qu'une tâche ou un dossier a changé. */
export function signalerChangement() {
  window.dispatchEvent(new CustomEvent(EVENEMENT));
}

export function ecouterChangements(rappel: () => void) {
  window.addEventListener(EVENEMENT, rappel);
  return () => window.removeEventListener(EVENEMENT, rappel);
}

export async function creerTache(saisie: SaisieTache): Promise<Resultat<Tache>> {
  const { data, error } = await supabaseNavigateur().from("taches").insert(saisie).select(SELECTION_TACHE).single();
  if (error) return { ok: false, erreur: messageErreur(error) };
  signalerChangement();
  return { ok: true, valeur: data as unknown as Tache };
}

export async function modifierTache(id: string, champs: Partial<SaisieTache>): Promise<Resultat<Tache>> {
  const { data, error } = await supabaseNavigateur().from("taches").update(champs).eq("id", id).select(SELECTION_TACHE).maybeSingle();
  if (error) return { ok: false, erreur: messageErreur(error) };
  if (!data) return { ok: false, erreur: "Vous n'avez pas le droit de modifier cette tâche." };
  signalerChangement();
  return { ok: true, valeur: data as unknown as Tache };
}

export function changerStatut(id: string, statut: Statut) {
  return modifierTache(id, { statut });
}

export async function supprimerTache(id: string): Promise<Resultat<null>> {
  const { error, count } = await supabaseNavigateur().from("taches").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, erreur: messageErreur(error) };
  if (count === 0) return { ok: false, erreur: "Vous n'avez pas le droit de supprimer cette tâche." };
  signalerChangement();
  return { ok: true, valeur: null };
}

export async function creerDossier(sectionId: string, saisie: SaisieDossier): Promise<Resultat<Dossier>> {
  const { data, error } = await supabaseNavigateur()
    .from("dossiers")
    .insert({ ...saisie, section_id: sectionId })
    .select(SELECTION_DOSSIER)
    .single();
  if (error) return { ok: false, erreur: messageErreur(error) };
  signalerChangement();
  return { ok: true, valeur: data as unknown as Dossier };
}

export async function modifierDossier(id: string, champs: Partial<SaisieDossier> & { chef_id?: string | null }): Promise<Resultat<Dossier>> {
  const { data, error } = await supabaseNavigateur().from("dossiers").update(champs).eq("id", id).select(SELECTION_DOSSIER).maybeSingle();
  if (error) return { ok: false, erreur: messageErreur(error) };
  if (!data) return { ok: false, erreur: "Ce dossier n'existe plus, ou vous n'avez pas le droit de le modifier." };
  signalerChangement();
  return { ok: true, valeur: data as unknown as Dossier };
}

export async function supprimerDossier(id: string): Promise<Resultat<null>> {
  const { error, count } = await supabaseNavigateur().from("dossiers").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, erreur: messageErreur(error) };
  if (count === 0) return { ok: false, erreur: "Ce dossier n'existe plus, ou vous n'avez pas le droit de le supprimer." };
  signalerChangement();
  return { ok: true, valeur: null };
}

/* Nos gars et leurs jours travaillés ------------------------------------- */

const fait = (error: unknown): Resultat<null> => (error ? { ok: false, erreur: messageErreur(error) } : { ok: true, valeur: null });

/** Ajoute des noms à « Nos gars », et propose de nouveau ceux qui en étaient sortis. */
export async function ajouterGars(noms: string[], reviennent: Equipier[]): Promise<Resultat<null>> {
  const supabase = supabaseNavigateur();
  if (reviennent.length) {
    const { error } = await supabase.from("equipiers").update({ actif: true }).in("id", reviennent.map((e) => e.id));
    if (error) return fait(error);
  }
  if (!noms.length) return fait(null);
  const { error } = await supabase.from("equipiers").insert(noms.map((nom) => ({ nom })));
  return fait(error);
}

export async function modifierGars(id: string, champs: Partial<Pick<Equipier, "nom" | "actif">>): Promise<Resultat<Equipier>> {
  const { data, error } = await supabaseNavigateur().from("equipiers").update(champs).eq("id", id).select("id, nom, actif").maybeSingle();
  if (error) return { ok: false, erreur: messageErreur(error) };
  return data ? { ok: true, valeur: data } : { ok: false, erreur: "Vous n'avez pas le droit de modifier cette personne." };
}

export async function choisirChef(dossierId: string, equipierId: string | null) {
  return modifierDossier(dossierId, { chef_id: equipierId });
}

/** Coche ces gars, ce jour-là, sur ce dossier. Recocher quelqu'un déjà coché ne change rien. */
export async function cocher(dossierId: string, jour: string, equipiers: string[]) {
  const { error } = await supabaseNavigateur()
    .from("jours_travailles")
    .upsert(equipiers.map((equipier_id) => ({ dossier_id: dossierId, equipier_id, jour })), { onConflict: "dossier_id,equipier_id,jour", ignoreDuplicates: true });
  return fait(error);
}

export async function decocher(dossierId: string, jour: string, equipiers: string[]) {
  const { error } = await supabaseNavigateur().from("jours_travailles").delete().eq("dossier_id", dossierId).eq("jour", jour).in("equipier_id", equipiers);
  return fait(error);
}

/** Avant le début du dossier : ces gars font partie de l'équipe prévue. Aucun jour n'est compté. */
export async function prevoir(dossierId: string, equipiers: string[]) {
  const { error } = await supabaseNavigateur()
    .from("dossiers_equipe")
    .upsert(equipiers.map((equipier_id) => ({ dossier_id: dossierId, equipier_id })), { onConflict: "dossier_id,equipier_id", ignoreDuplicates: true });
  return fait(error);
}

export async function nePlusPrevoir(dossierId: string, equipiers: string[]) {
  const { error } = await supabaseNavigateur().from("dossiers_equipe").delete().eq("dossier_id", dossierId).in("equipier_id", equipiers);
  return fait(error);
}
