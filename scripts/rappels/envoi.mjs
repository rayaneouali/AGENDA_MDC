import { DateTime } from "luxon";

const FUSEAU = "Europe/Paris";

/**
 * Le contenu de la notification d'un rappel (titre, texte, page à ouvrir).
 *   « URGENT · dans 45 min (15h45) » / « Chargement quai 3 — Opérationnel »
 */
export function construireNotification({ rappel, titre, debut, section, maintenant = new Date(), tacheId, nomAppli = "MDCORP" }) {
  const d = DateTime.fromISO(typeof debut === "string" ? debut : debut.toISOString(), { zone: FUSEAU });
  const m = DateTime.fromJSDate(maintenant, { zone: FUSEAU });
  const heure = d.toFormat("HH'h'mm");
  const quand =
    rappel === "heure"
      ? `dans ${Math.max(1, Math.ceil(d.diff(m, "minutes").minutes))} min (${heure})`
      : `${d.hasSame(m, "day") ? "aujourd'hui" : "demain"} ${heure}`;
  return {
    titre: `URGENT · ${quand}`,
    corps: section ? `${titre} — ${section}` : titre,
    url: "/",
    // Une même tâche ne s'affiche qu'une fois (le rappel « heure » remplace celui de la veille).
    tag: tacheId ? `rappel-${tacheId}` : undefined,
    application: nomAppli,
  };
}

/**
 * Envoie UN rappel à UNE personne : d'abord une notification sur chacun de ses
 * appareils (gratuit) ; un SMS (payant) seulement si aucune notification n'est
 * passée et qu'elle a un numéro avec les SMS activés.
 * Les appareils dont l'abonnement a expiré sont oubliés.
 *
 * outils : { abonnements(profilId), envoyerPush(abonnement), supprimerAbonnement(id), envoyerSms(numero) }
 * Résultat : { reussi, canal: "notification" | "sms" | null, detail }
 */
export async function envoyerRappel(r, outils) {
  const notes = [];
  if (r.notifications && outils.envoyerPush) {
    const appareils = await outils.abonnements(r.profil_id);
    let recues = 0;
    for (const a of appareils) {
      const res = await outils.envoyerPush(a);
      if (res.ok) recues++;
      else {
        notes.push(res.detail);
        if (res.expire) await outils.supprimerAbonnement(a.id);
      }
    }
    if (recues > 0) return { reussi: true, canal: "notification", detail: `notification (${recues} appareil${recues > 1 ? "s" : ""})` };
  }
  if (r.telephone && outils.envoyerSms) {
    const sms = await outils.envoyerSms(r.telephone);
    return { reussi: sms.ok, canal: "sms", detail: [...notes, `sms : ${sms.detail}`].join(" ; ") };
  }
  return { reussi: false, canal: null, detail: [...notes, "aucun appareil n'a reçu la notification, et pas de SMS possible"].join(" ; ") };
}
