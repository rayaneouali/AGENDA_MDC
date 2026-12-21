#!/usr/bin/env node
/**
 * Envoie les rappels des tâches urgentes (24 h et 1 h avant le début) :
 * d'abord une notification (gratuite) sur les appareils de la personne, et un
 * SMS (payant) seulement si aucune notification n'est passée.
 * À lancer chaque minute sur le serveur (minuteur systemd) :
 *
 *   npm run rappels
 *
 * Variables (fichier d'environnement du serveur, ou .env.local en local) :
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY  accès à la base (clé secrète : serveur uniquement)
 *   NEXT_PUBLIC_SITE_URL                           adresse affichée dans le SMS
 *   SMS_MODE                                       « journal » (défaut : affiche sans envoyer) ou « envoi »
 *   SMS_MAX_PAR_PASSAGE                            garde-fou contre un emballement (défaut : 30)
 *   OVH_APP_KEY, OVH_APP_SECRET, OVH_CONSUMER_KEY  clés de l'API OVHcloud (droit POST /sms/*)
 *   OVH_SMS_SERVICE                                compte SMS OVH, par exemple sms-ab12345-1
 *   OVH_SMS_EXPEDITEUR                             facultatif : « MDCORP » une fois validé par OVH
 *   SMS_SECOURS                                    « oui » (défaut) ou « non » : plus aucun SMS, notifications seulement
 *   NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUJET   notifications (clés VAPID, sujet mailto:…)
 *
 * Qui reçoit quoi est décidé par la base (fonction rappels_a_envoyer) ; chaque
 * envoi est noté (noter_rappel) : jamais deux fois le même SMS.
 */
import { createClient } from "@supabase/supabase-js";
import * as webpush from "web-push";
import { chargerEnvLocal, construireMessage, envoyerSmsOvh, masquerNumero } from "./rappels/sms.mjs";
import { construireNotification, envoyerRappel } from "./rappels/envoi.mjs";

chargerEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const cle = process.env.SUPABASE_SECRET_KEY;
if (!url || !cle) {
  console.error("✖ NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY sont nécessaires.");
  process.exit(1);
}

const mode = process.env.SMS_MODE === "envoi" ? "envoi" : "journal";
const smsSecours = (process.env.SMS_SECOURS ?? "oui").toLowerCase() !== "non";
const max = Math.max(1, Number(process.env.SMS_MAX_PAR_PASSAGE ?? 30) || 30);
const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "");
const cles = {
  application: process.env.OVH_APP_KEY ?? "",
  secret: process.env.OVH_APP_SECRET ?? "",
  consommateur: process.env.OVH_CONSUMER_KEY ?? "",
};
const service = process.env.OVH_SMS_SERVICE ?? "";
const expediteur = process.env.OVH_SMS_EXPEDITEUR?.trim() || undefined;

if (mode === "envoi" && smsSecours && (!cles.application || !cles.secret || !cles.consommateur || !service)) {
  console.error("✖ SMS_MODE=envoi demande OVH_APP_KEY, OVH_APP_SECRET, OVH_CONSUMER_KEY et OVH_SMS_SERVICE.");
  process.exit(1);
}

const supabase = createClient(url, cle, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: rappels, error } = await supabase.rpc("rappels_a_envoyer");
if (error) {
  console.error(`✖ Lecture des rappels impossible : ${error.message}`);
  process.exit(1);
}

if (rappels.length > max) {
  console.warn(`⚠ ${rappels.length} rappels en attente : seuls ${max} partent à ce passage (SMS_MAX_PAR_PASSAGE).`);
}

// Notifications (gratuites) : actives si les clés VAPID sont fournies.
const vapid = {
  publique: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "",
  privee: process.env.VAPID_PRIVATE_KEY ?? "",
  sujet: process.env.VAPID_SUJET ?? "",
};
const notificationsActives = Boolean(vapid.publique && vapid.privee && vapid.sujet);
if (notificationsActives) webpush.setVapidDetails(vapid.sujet, vapid.publique, vapid.privee);
else console.warn("⚠ Notifications désactivées (NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUJET) : SMS seulement.");

let envoyes = 0;
let echecs = 0;
for (const r of rappels.slice(0, max)) {
  const message = construireMessage({ rappel: r.rappel, titre: r.titre, debut: r.debut, section: r.section, site });
  const notification = JSON.stringify(
    construireNotification({ rappel: r.rappel, titre: r.titre, debut: r.debut, section: r.section, tacheId: r.tache_id }),
  );
  const destinataire = r.telephone ? masquerNumero(r.telephone) : "(sans numéro)";
  if (mode === "journal") {
    console.log(`[simulation] ${r.rappel} → ${destinataire}${r.notifications ? " + notification" : ""} : ${message}`);
    continue;
  }
  const resultat = await envoyerRappel(r, {
    abonnements: async (profilId) => {
      const { data } = await supabase.from("abonnements_push").select("id, endpoint, p256dh, auth").eq("profil_id", profilId);
      return data ?? [];
    },
    envoyerPush: notificationsActives
      ? async (a) => {
          try {
            await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, notification, {
              TTL: 3600,
              urgency: "high",
            });
            return { ok: true };
          } catch (e) {
            const code = e?.statusCode;
            // 404 / 410 : l'appareil s'est désabonné (appli supprimée, notifications coupées).
            return { ok: false, expire: code === 404 || code === 410, detail: `notification refusée (${code ?? e?.message ?? "erreur"})` };
          }
        }
      : undefined,
    supprimerAbonnement: async (id) => {
      await supabase.from("abonnements_push").delete().eq("id", id);
    },
    envoyerSms: smsSecours ? async (numero) => envoyerSmsOvh({ cles, service, expediteur, numero, message }) : undefined,
  });
  const { error: eNote } = await supabase.rpc("noter_rappel", {
    p_tache: r.tache_id,
    p_profil: r.profil_id,
    p_rappel: r.rappel,
    p_debut: r.debut,
    p_reussi: resultat.reussi,
    p_detail: resultat.detail,
  });
  if (eNote) console.error(`✖ Envoi non noté (risque de doublon) : ${eNote.message}`);
  if (resultat.reussi) envoyes++;
  else echecs++;
  console.log(`${resultat.reussi ? "✔" : "✖"} ${r.rappel} → ${destinataire} : ${resultat.detail}`);
}

if (mode === "envoi" && (envoyes || echecs)) console.log(`Rappels : ${envoyes} envoyé(s), ${echecs} échec(s).`);
