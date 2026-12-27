import "server-only";

import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { lireCle } from "./cle";
import { noterRefus, tropDeRefus } from "./essais";

/**
 * Ouvre la session du compte de l'assistant à partir de sa clé. Clé PUBLIQUE de
 * Supabase uniquement : la base applique ses règles à ce compte. Les cookies ne
 * sont pas lus, une personne connectée n'entre donc pas par ici.
 *
 * La session est gardée 5 minutes en mémoire (jamais la clé, seulement son
 * empreinte) : une suite de demandes ne se reconnecte pas à chaque fois. Un accès
 * coupé s'arrête quand même tout de suite, car la base vérifie que le compte est actif.
 */

const DUREE = 5 * 60_000;
type Memoire = { sessionsAssistant?: Map<string, { jeton: string; jusqua: number }> };
const memoire = () => ((globalThis as Memoire).sessionsAssistant ??= new Map());

export function oublierSessions() {
  memoire().clear();
}

export const repondre = (corps: unknown, status = 200) => Response.json(corps, { status, headers: { "Cache-Control": "no-store" } });

export async function ouvrirSession(requete: Request): Promise<{ jeton: string } | { refus: Response }> {
  const refuser = (status: number, erreur: string) => ({ refus: repondre({ erreur }, status) });
  const cle = lireCle(requete.headers.get("authorization"));
  if (!cle) return refuser(401, "Clé absente ou mal formée.");

  const empreinte = createHash("sha256").update(`${cle.email}:${cle.secret}`).digest("hex");
  const connue = memoire().get(empreinte);
  if (connue && connue.jusqua > Date.now()) return { jeton: connue.jeton };
  memoire().delete(empreinte);

  if (tropDeRefus()) return refuser(429, "Trop d'essais avec une mauvaise clé. Réessayez dans 5 minutes.");
  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.auth.signInWithPassword({ email: cle.email, password: cle.secret });
  if (error?.status === 429) return refuser(429, "Trop de demandes. Réessayez dans quelques minutes.");
  if (error && (!error.status || error.status >= 500)) return refuser(503, "L'agenda ne répond pas. Réessayez dans quelques minutes.");
  if (error || !data.session) {
    noterRefus();
    return refuser(401, "Clé refusée : elle a été remplacée, ou l'accès est coupé.");
  }
  memoire().set(empreinte, { jeton: data.session.access_token, jusqua: Date.now() + DUREE });
  return { jeton: data.session.access_token };
}

/** Une demande à la base, au nom de l'assistant. */
export async function demanderBase(jeton: string, chemin: string, options: { method: string; body?: string }) {
  return fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${chemin}`, {
    ...options,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
    headers: {
      apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      Authorization: `Bearer ${jeton}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
  });
}
