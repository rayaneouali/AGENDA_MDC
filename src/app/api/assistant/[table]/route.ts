import { filtresParis, heuresParis, lireCorps, refusDemande } from "@/lib/assistant/demande";
import { demanderBase, ouvrirSession, repondre } from "@/lib/assistant/session";
import { messageErreur } from "@/lib/domaine/erreurs";

/**
 * L'agenda pour l'assistant : lire, ajouter, modifier, supprimer. La demande est
 * transmise à la base au nom de son compte ; ce sont les règles RLS, les droits de
 * colonnes et les déclencheurs qui décident, comme pour une personne.
 */

const TAILLE_MAX = 200_000;
type Contexte = { params: Promise<{ table: string }> };

function traiter(methode: "GET" | "POST" | "PATCH" | "DELETE") {
  return async (requete: Request, { params }: Contexte) => {
    const session = await ouvrirSession(requete);
    if ("refus" in session) return session.refus;

    const { table } = await params;
    const filtres = new URL(requete.url).searchParams;
    const confirme = filtres.get("confirmer") === "oui";
    filtres.delete("confirmer");
    const refus = refusDemande(table, methode, filtres);
    if (refus) return repondre({ erreur: refus }, 400);

    let body: string | undefined;
    if (methode === "POST" || methode === "PATCH") {
      const texte = await requete.text();
      if (texte.length > TAILLE_MAX) return repondre({ erreur: "Envoi trop gros." }, 413);
      let brut: unknown;
      try {
        brut = JSON.parse(texte);
      } catch {
        return repondre({ erreur: "Le contenu envoyé n'est pas du JSON." }, 400);
      }
      const lu = lireCorps(table, methode, brut);
      if (!lu.ok) return repondre({ erreur: lu.erreur }, 400);
      body = JSON.stringify(lu.corps);
    }

    try {
      // Comme dans l'appli : on annonce les jours travaillés qui partiraient avec le dossier.
      if (table === "dossiers" && methode === "DELETE" && !confirme) {
        const jours = new URLSearchParams(filtres.getAll("id").map((v) => ["dossier_id", v]));
        const r = await demanderBase(session.jeton, `jours_travailles?select=jour&limit=1000&${jours}`, { method: "GET" });
        const n = r.ok ? ((await r.json()) as unknown[]).length : -1;
        if (n < 0) return repondre({ erreur: "Vérification impossible, rien n'a été supprimé. Réessayez." }, 503);
        if (n) return repondre({ erreur: `${n} jour(s) de travail coché(s) seraient perdus. Rien n'a été supprimé. Ajoutez &confirmer=oui pour supprimer quand même.` }, 409);
      }

      const r = await demanderBase(session.jeton, `${table}?${filtresParis(table, filtres)}`, { method: methode, body });
      const reponse: unknown = await r.json().catch(() => null);
      if (!r.ok) {
        const e = reponse as { code?: string; message?: string } | null;
        return repondre({ erreur: messageErreur(e ?? undefined), code: e?.code, precision: e?.message }, r.status);
      }
      return repondre(heuresParis(table, reponse), r.status);
    } catch (e) {
      console.error("[assistant]", methode, table, e);
      return repondre({ erreur: "L'agenda ne répond pas. Vérifiez avec une lecture avant de recommencer." }, 503);
    }
  };
}

export const GET = traiter("GET");
export const POST = traiter("POST");
export const PATCH = traiter("PATCH");
export const DELETE = traiter("DELETE");
