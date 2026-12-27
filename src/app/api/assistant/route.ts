import { MODE_D_EMPLOI } from "@/lib/assistant/demande";
import { demanderBase, ouvrirSession, repondre } from "@/lib/assistant/session";

/** Point de départ de l'assistant : le mode d'emploi, et les sections avec leur identifiant. */
export async function GET(requete: Request) {
  const session = await ouvrirSession(requete);
  if ("refus" in session) return session.refus;
  const r = await demanderBase(session.jeton, "sections?select=id,nom,slug,genre&order=ordre", { method: "GET" }).catch(() => null);
  if (!r?.ok) return repondre({ erreur: "L'agenda ne répond pas. Réessayez dans quelques minutes." }, 503);
  return repondre({ sections: await r.json(), mode_d_emploi: MODE_D_EMPLOI });
}
