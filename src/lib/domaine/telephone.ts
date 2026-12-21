/**
 * Numéros de téléphone pour les rappels SMS.
 * La base les garde au format international (E.164 : +33612345678) ; la
 * personne peut les taper comme elle en a l'habitude (06 12 34 56 78).
 */

const E164 = /^\+[1-9][0-9]{7,14}$/;

/**
 * « 06 12 34 56 78 », « 06.12.34.56.78 », « +33 6 12 34 56 78 », « 0033 6… » → « +33612345678 ».
 * Un numéro étranger doit commencer par + ou 00. Renvoie null si ce n'est pas un numéro valable.
 */
export function normaliserTelephone(saisie: string): string | null {
  const brut = saisie.trim();
  if (!brut) return null;
  let n = brut.replace(/[\s.\-()/]/g, "");
  if (n.startsWith("00")) n = `+${n.slice(2)}`;
  // Numéro français à 10 chiffres : 0X XX XX XX XX → +33 X XX XX XX XX
  if (/^0[1-9][0-9]{8}$/.test(n)) n = `+33${n.slice(1)}`;
  // +33 suivi d'un 0 superflu : +33 06… → +33 6…
  n = n.replace(/^\+330/, "+33");
  return E164.test(n) ? n : null;
}

/** « +33612345678 » → « 06 12 34 56 78 » (numéros français), sinon tel quel. */
export function afficherTelephone(e164: string | null | undefined): string {
  if (!e164) return "";
  const fr = e164.match(/^\+33([1-9])(\d{2})(\d{2})(\d{2})(\d{2})$/);
  return fr ? `0${fr[1]} ${fr[2]} ${fr[3]} ${fr[4]} ${fr[5]}` : e164;
}
