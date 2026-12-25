import "server-only";

import { supabaseServeur } from "@/lib/supabase/serveur";

/** Levée quand la personne n'a pas le droit d'utiliser l'espace admin. */
export class AccesRefuse extends Error {}

/**
 * Vérifie, CÔTÉ SERVEUR, que la personne connectée est l'admin et que son
 * compte est actif. À appeler en tout premier dans chaque action admin,
 * AVANT toute utilisation du client « super-pouvoirs ».
 *
 * « Admin » veut dire admin de SON entreprise. Le client « super-pouvoirs »
 * ignore les cloisons entre entreprises : avant de l'utiliser sur quelqu'un,
 * vérifier avec `supabase` (la session) que cette personne est visible.
 *
 * La colonne `est_admin` ne peut pas être modifiée par un utilisateur
 * (droit UPDATE limité à la colonne `nom`), on peut donc s'y fier.
 */
export async function exigerAdmin() {
  const supabase = await supabaseServeur();
  const { data: jeton } = await supabase.auth.getClaims();
  const uid = jeton?.claims?.sub;
  if (!uid) throw new AccesRefuse("Vous n'êtes pas connecté.");

  const { data: profil, error } = await supabase.from("profils").select("id, est_admin, actif, entreprise_id").eq("id", uid).maybeSingle();
  if (error || !profil || !profil.est_admin || !profil.actif || !profil.entreprise_id) {
    throw new AccesRefuse("Cette action est réservée à l'administrateur.");
  }
  return { supabase, uid, entrepriseId: profil.entreprise_id };
}
