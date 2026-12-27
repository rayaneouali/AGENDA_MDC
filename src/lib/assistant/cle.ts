/**
 * La clé d'accès de l'assistant (une conversation Claude qui tient l'agenda).
 *
 * L'assistant est un compte comme un autre, « responsable » de chaque section : les
 * règles de la base s'appliquent à lui. Il n'a pas de vraie adresse email (« .invalid »
 * n'existe pas sur internet) et sa clé contient de quoi ouvrir ce seul compte.
 * L'application ne garde pas la clé : Supabase n'en connaît qu'une empreinte.
 */

const DOMAINE = "@acces.invalid";
const CLE = /^mdc_([0-9a-f]{16})_([A-Za-z0-9_-]{43})$/;

export const NOM_ASSISTANT = "Claude (assistant)";
/** Pour retrouver le compte dans la base (`like`). */
export const MOTIF_EMAIL_ASSISTANT = `assistant-%${DOMAINE}`;

export function estAssistant(personne: { email: string }) {
  return personne.email.startsWith("assistant-") && personne.email.endsWith(DOMAINE);
}

export function emailAssistant(numero: string) {
  return `assistant-${numero}${DOMAINE}`;
}

export function numeroAssistant(email: string) {
  return /^assistant-([0-9a-f]{16})@/.exec(email)?.[1] ?? null;
}

export function composerCle(numero: string, secret: string) {
  return `mdc_${numero}_${secret}`;
}

/** Lit l'en-tête « Authorization: Bearer mdc_… ». Null si ce n'est pas une clé bien formée. */
export function lireCle(entete: string | null) {
  const m = CLE.exec(/^Bearer\s+(\S+)\s*$/i.exec(entete ?? "")?.[1] ?? "");
  return m && { email: emailAssistant(m[1]), secret: m[2] };
}
