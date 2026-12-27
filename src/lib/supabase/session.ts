import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";

/** Accessibles sans être connecté. /api/assistant ne lit pas les cookies : il demande sa propre clé. */
const PAGES_PUBLIQUES = ["/connexion", "/mot-de-passe-oublie", "/auth/confirmer", "/auth/deconnexion", "/api/assistant"];

function estPublique(chemin: string) {
  return PAGES_PUBLIQUES.some((p) => chemin === p || chemin.startsWith(`${p}/`));
}

/**
 * Exécuté avant chaque page (voir src/proxy.ts) :
 *  1. rafraîchit la session Supabase (cookies) si besoin ;
 *  2. renvoie vers /connexion une personne non connectée.
 * La vraie sécurité reste dans la base (RLS) : ceci ne fait que le confort.
 */
export async function mettreAJourSession(requete: NextRequest) {
  let reponse = NextResponse.next({ request: requete });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return requete.cookies.getAll();
        },
        setAll(aEcrire) {
          aEcrire.forEach(({ name, value }) => requete.cookies.set(name, value));
          reponse = NextResponse.next({ request: requete });
          aEcrire.forEach(({ name, value, options }) => reponse.cookies.set(name, value, options));
        },
      },
    },
  );

  // Ne rien mettre entre la création du client et cet appel.
  const { data } = await supabase.auth.getClaims();
  const connecte = Boolean(data?.claims?.sub);
  const chemin = requete.nextUrl.pathname;

  if (!connecte && !estPublique(chemin)) {
    const url = requete.nextUrl.clone();
    url.pathname = "/connexion";
    url.search = chemin !== "/" ? `?suite=${encodeURIComponent(chemin)}` : "";
    const redirection = NextResponse.redirect(url);
    reponse.cookies.getAll().forEach((c) => redirection.cookies.set(c));
    return redirection;
  }

  if (connecte && chemin === "/connexion") {
    const url = requete.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    const redirection = NextResponse.redirect(url);
    reponse.cookies.getAll().forEach((c) => redirection.cookies.set(c));
    return redirection;
  }

  return reponse;
}
