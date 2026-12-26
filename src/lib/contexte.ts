import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServeur } from "@/lib/supabase/serveur";
import type { Contexte, Role } from "@/lib/domaine/types";

/**
 * Charge tout ce que l'interface doit savoir sur la personne connectée.
 * Chaque requête passe par les règles RLS : on ne reçoit que ce qu'on a le
 * droit de voir. `cache` évite de refaire les requêtes plusieurs fois dans
 * le rendu d'une même page.
 */
export const chargerContexte = cache(async (): Promise<Contexte> => {
  const supabase = await supabaseServeur();
  const { data: jeton } = await supabase.auth.getClaims();
  const uid = jeton?.claims?.sub;
  if (!uid) redirect("/connexion");

  const [moi, sections, acces, personnes] = await Promise.all([
    supabase.from("profils").select("id, email, nom, est_admin").eq("id", uid).maybeSingle(),
    supabase.from("sections").select("*").order("ordre").order("nom"),
    supabase.from("acces_sections").select("profil_id, section_id, role"),
    supabase.from("profils").select("id, nom, email").order("nom", { nullsFirst: false }),
  ]);

  const erreur = moi.error ?? sections.error ?? acces.error ?? personnes.error;
  if (erreur) throw new Error(`Chargement impossible : ${erreur.message}`);

  // Profil invisible = compte désactivé (les règles RLS ne lui montrent plus rien).
  if (!moi.data) redirect("/auth/deconnexion?raison=desactive");

  const mesRoles: Record<string, Role> = {};
  for (const a of acces.data ?? []) {
    if (a.profil_id === uid) mesRoles[a.section_id] = a.role;
  }

  return {
    moi: moi.data,
    sections: (sections.data ?? []).filter((s) => s.genre !== "dossiers"),
    sectionDossiers: (sections.data ?? []).find((s) => s.genre === "dossiers") ?? null,
    mesRoles,
    personnes: personnes.data ?? [],
    acces: acces.data ?? [],
  };
});
