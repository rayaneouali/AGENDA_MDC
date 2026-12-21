/**
 * Outils des rappels SMS (utilisés par scripts/envoyer-rappels.mjs, testés par sms.test.mjs).
 *
 *  - construireMessage : le texte du SMS, toujours en 1 seul SMS (160 caractères,
 *    alphabet SMS standard, sinon l'opérateur facture 2 ou 3 SMS) ;
 *  - envoyerSmsOvh     : l'envoi par l'API OVHcloud SMS (requête signée) ;
 *  - masquerNumero     : pour les journaux (jamais un numéro complet dans les logs).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { DateTime } from "luxon";

export const FUSEAU = "Europe/Paris";
export const LONGUEUR_SMS = 160;

/** Alphabet SMS standard (GSM 03.38, sans les caractères d'extension qui comptent double). */
const GSM =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const ALPHABET = new Set(GSM);

/** Remplacements des caractères courants hors alphabet SMS. */
const REMPLACEMENTS = {
  "’": "'", "‘": "'", "«": '"', "»": '"', "“": '"', "”": '"', "–": "-", "—": "-", "…": "...",
  "·": "-", "•": "-", "€": "EUR", "œ": "oe", "Œ": "OE", "\u00a0": " ", "\u202f": " ", "\t": " ",
  "[": "(", "]": ")", "{": "(", "}": ")", "~": "-", "|": "/", "^": "", "\\": "/",
};

/** Transforme un texte pour qu'il tienne dans l'alphabet SMS standard (ê → e, ç → c…). */
export function versAlphabetSms(texte) {
  let sortie = "";
  for (const c of texte) {
    if (ALPHABET.has(c)) sortie += c;
    else if (c in REMPLACEMENTS) sortie += REMPLACEMENTS[c];
    else {
      const base = c.normalize("NFD").replace(/\p{M}/gu, "");
      sortie += [...base].filter((b) => ALPHABET.has(b)).join("");
    }
  }
  return sortie.replace(/ {2,}/g, " ");
}

/** Vrai si le texte part en un seul SMS standard. */
export function tientEnUnSms(texte) {
  return texte.length <= LONGUEUR_SMS && [...texte].every((c) => ALPHABET.has(c));
}

/**
 * Le texte du rappel. Exemples :
 *   MDCORP - URGENT demain 08h00 : Livraison palettes Bonneuil (Operationnel). mdc.gleamly.fr
 *   MDCORP - URGENT dans 45 min (08h00) : Livraison palettes Bonneuil (Operationnel). mdc.gleamly.fr
 * Le titre est raccourci si besoin pour rester en 1 seul SMS.
 */
export function construireMessage({ rappel, titre, debut, section, maintenant = new Date(), site = "" }) {
  const d = DateTime.fromISO(typeof debut === "string" ? debut : debut.toISOString(), { zone: FUSEAU });
  const m = DateTime.fromJSDate(maintenant, { zone: FUSEAU });
  const heure = d.toFormat("HH'h'mm");
  let quand;
  if (rappel === "heure") {
    const minutes = Math.max(1, Math.ceil(d.diff(m, "minutes").minutes));
    quand = `dans ${minutes} min (${heure})`;
  } else {
    quand = `${d.hasSame(m, "day") ? "aujourd'hui" : "demain"} ${heure}`;
  }
  const lieu = section ? ` (${versAlphabetSms(section)})` : "";
  const fin = site ? `. ${site}` : ".";
  const debutTexte = `MDCORP - URGENT ${quand} : `;
  const place = LONGUEUR_SMS - debutTexte.length - lieu.length - fin.length;
  let t = versAlphabetSms(titre).trim();
  if (t.length > place) t = `${t.slice(0, Math.max(0, place - 3)).trimEnd()}...`;
  const message = `${debutTexte}${t}${lieu}${fin}`;
  // Filet de sécurité : jamais plus d'un SMS.
  return message.length <= LONGUEUR_SMS ? message : message.slice(0, LONGUEUR_SMS);
}

/** « +33612345678 » → « +336******78 » (pour les journaux). */
export function masquerNumero(numero) {
  if (!numero || numero.length < 7) return "***";
  return `${numero.slice(0, 4)}${"*".repeat(numero.length - 6)}${numero.slice(-2)}`;
}

/** Signature d'une requête à l'API OVHcloud : "$1$" + SHA1(secret+consommateur+méthode+url+corps+horodatage). */
export function signatureOvh({ secret, consommateur, methode, url, corps, horodatage }) {
  const brut = [secret, consommateur, methode, url, corps, horodatage].join("+");
  return `$1$${createHash("sha1").update(brut).digest("hex")}`;
}

/**
 * Envoie un SMS par l'API OVHcloud.
 * cles = { application, secret, consommateur } ; service = « sms-xx12345-1 ».
 * Sans expéditeur validé, OVH envoie depuis un numéro court (senderForResponse).
 * Renvoie { ok, detail } sans jamais lever d'erreur.
 */
export async function envoyerSmsOvh({ cles, service, expediteur, numero, message, point = "https://eu.api.ovh.com/1.0", fetch = globalThis.fetch }) {
  try {
    const url = `${point}/sms/${encodeURIComponent(service)}/jobs`;
    const corpsObjet = {
      message,
      receivers: [numero],
      noStopClause: true, // message de service (pas de publicité) : pas de mention STOP
      priority: "high",
      coding: "7bit",
      charset: "UTF-8",
      validityPeriod: 120, // minutes : un rappel en retard de plus de 2 h n'a plus de sens
      ...(expediteur ? { sender: expediteur } : { senderForResponse: true }),
    };
    const corps = JSON.stringify(corpsObjet);
    const horodatage = (await (await fetch(`${point}/auth/time`)).text()).trim();
    const reponse = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Ovh-Application": cles.application,
        "X-Ovh-Consumer": cles.consommateur,
        "X-Ovh-Timestamp": horodatage,
        "X-Ovh-Signature": signatureOvh({ secret: cles.secret, consommateur: cles.consommateur, methode: "POST", url, corps, horodatage }),
      },
      body: corps,
    });
    const texte = await reponse.text();
    let donnees = null;
    try {
      donnees = JSON.parse(texte);
    } catch {
      /* réponse non JSON */
    }
    if (!reponse.ok) return { ok: false, detail: `OVH ${reponse.status} : ${donnees?.message ?? texte.slice(0, 200)}` };
    if (donnees?.invalidReceivers?.length) return { ok: false, detail: "Numéro refusé par OVH" };
    return { ok: true, detail: `OVH job ${donnees?.ids?.join(",") ?? "?"}, crédits : ${donnees?.totalCreditsRemoved ?? "?"}` };
  } catch (e) {
    return { ok: false, detail: `Erreur réseau : ${e instanceof Error ? e.message : String(e)}` };
  }
}

/** Charge .env.local (en local) sans écraser les variables déjà définies (serveur : fichier systemd). */
export function chargerEnvLocal(fichier = ".env.local") {
  if (!existsSync(fichier)) return;
  for (const ligne of readFileSync(fichier, "utf8").split("\n")) {
    const m = ligne.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
