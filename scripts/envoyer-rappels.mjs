#!/usr/bin/env node
/**
 * Envoie les rappels SMS des tâches urgentes (24 h et 1 h avant le début).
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
 *
 * Qui reçoit quoi est décidé par la base (fonction rappels_a_envoyer) ; chaque
 * envoi est noté (noter_rappel) : jamais deux fois le même SMS.
 */
import { createClient } from "@supabase/supabase-js";
import { chargerEnvLocal, construireMessage, envoyerSmsOvh, masquerNumero } from "./rappels/sms.mjs";

chargerEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const cle = process.env.SUPABASE_SECRET_KEY;
if (!url || !cle) {
  console.error("✖ NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY sont nécessaires.");
  process.exit(1);
}

const mode = process.env.SMS_MODE === "envoi" ? "envoi" : "journal";
const max = Math.max(1, Number(process.env.SMS_MAX_PAR_PASSAGE ?? 30) || 30);
const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "");
const cles = {
  application: process.env.OVH_APP_KEY ?? "",
  secret: process.env.OVH_APP_SECRET ?? "",
  consommateur: process.env.OVH_CONSUMER_KEY ?? "",
};
const service = process.env.OVH_SMS_SERVICE ?? "";
const expediteur = process.env.OVH_SMS_EXPEDITEUR?.trim() || undefined;

if (mode === "envoi" && (!cles.application || !cles.secret || !cles.consommateur || !service)) {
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

let envoyes = 0;
let echecs = 0;
for (const r of rappels.slice(0, max)) {
  const message = construireMessage({ rappel: r.rappel, titre: r.titre, debut: r.debut, section: r.section, site });
  if (mode === "journal") {
    console.log(`[simulation] ${r.rappel} → ${masquerNumero(r.telephone)} : ${message}`);
    continue;
  }
  const resultat = await envoyerSmsOvh({ cles, service, expediteur, numero: r.telephone, message });
  const { error: eNote } = await supabase.rpc("noter_rappel", {
    p_tache: r.tache_id,
    p_profil: r.profil_id,
    p_rappel: r.rappel,
    p_debut: r.debut,
    p_reussi: resultat.ok,
    p_detail: resultat.detail,
  });
  if (eNote) console.error(`✖ Envoi non noté (risque de doublon) : ${eNote.message}`);
  if (resultat.ok) envoyes++;
  else echecs++;
  console.log(`${resultat.ok ? "✔" : "✖"} ${r.rappel} → ${masquerNumero(r.telephone)} : ${resultat.detail}`);
}

if (mode === "envoi" && (envoyes || echecs)) console.log(`Rappels : ${envoyes} envoyé(s), ${echecs} échec(s).`);
