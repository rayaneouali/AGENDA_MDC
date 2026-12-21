"use client";

import { useCallback, useEffect, useState } from "react";
import { BellOff, BellRing } from "lucide-react";
import { Alerte } from "@/components/ui/Alerte";
import { Rotor } from "@/components/ui/Chargement";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { messageErreur } from "@/lib/domaine/erreurs";
import { detecterPlateforme, estInstallee } from "@/lib/domaine/installation";
import { cleEnOctets, etatNotifications, type EtatNotifications } from "@/lib/domaine/notifications";

/**
 * « Mon profil » : activer les notifications de rappel sur CET appareil.
 * Gratuites : quand elles sont activées, les rappels arrivent ici au lieu d'un SMS.
 */

const CLE_PUBLIQUE = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

async function lireEtat(): Promise<EtatNotifications> {
  const nav = navigator as Navigator & { standalone?: boolean };
  const supportees = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  let abonne = false;
  if (supportees) {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    abonne = Boolean(await reg?.pushManager.getSubscription());
  }
  return etatNotifications({
    cleConfiguree: Boolean(CLE_PUBLIQUE),
    plateforme: detecterPlateforme(nav.userAgent, nav.maxTouchPoints),
    installee: estInstallee(nav.standalone, window.matchMedia("(display-mode: standalone)").matches),
    supportees,
    permission: "Notification" in window ? Notification.permission : null,
    abonne,
  });
}

export function ReglageNotifications() {
  const [etat, setEtat] = useState<EtatNotifications | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const actualiser = useCallback(() => {
    lireEtat()
      .then(setEtat)
      .catch(() => setEtat("non-supporte"));
  }, [setEtat]);

  useEffect(actualiser, [actualiser]);

  async function activer() {
    setEnvoi(true);
    setErreur(null);
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        actualiser();
        return;
      }
      // Sans réponse du service de notification du téléphone au bout de 20 s, on abandonne proprement.
      const delai = new Promise<never>((_, refus) => setTimeout(() => refus(new Error("délai dépassé")), 20_000));
      const abonnement =
        (await reg.pushManager.getSubscription()) ??
        (await Promise.race([
          reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleEnOctets(CLE_PUBLIQUE) }),
          delai,
        ]));
      const json = abonnement.toJSON();
      const { error } = await supabaseNavigateur().rpc("enregistrer_abonnement_push", {
        p_endpoint: json.endpoint ?? "",
        p_p256dh: json.keys?.p256dh ?? "",
        p_auth: json.keys?.auth ?? "",
        p_appareil: navigator.userAgent.slice(0, 200),
      });
      if (error) {
        await abonnement.unsubscribe();
        setErreur(messageErreur(error));
        return;
      }
      // Preuve immédiate que tout marche.
      await reg.showNotification("Notifications activées", {
        body: "Les rappels des tâches urgentes arriveront ici.",
        icon: "/icones/icone-192.png",
      });
      actualiser();
    } catch {
      setErreur("Activation impossible sur cet appareil. Réessayez, ou vérifiez les réglages de notifications du téléphone.");
    } finally {
      setEnvoi(false);
    }
  }

  async function desactiver() {
    setEnvoi(true);
    setErreur(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const abonnement = await reg?.pushManager.getSubscription();
      if (abonnement) {
        await supabaseNavigateur().from("abonnements_push").delete().eq("endpoint", abonnement.endpoint);
        await abonnement.unsubscribe();
      }
      actualiser();
    } catch {
      setErreur("Désactivation impossible. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <section className="surface space-y-5 p-6 md:p-8" aria-labelledby="titre-notifications">
      <div>
        <h2 id="titre-notifications" className="text-titre-s">
          Notifications
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-cendre">
          Recevez les rappels des tâches urgentes en notification sur ce téléphone, même appli fermée. C&apos;est gratuit : le SMS ne sert plus
          qu&apos;en secours.
        </p>
      </div>
      {erreur && <Alerte ton="erreur">{erreur}</Alerte>}

      {etat === null && <Rotor />}
      {etat === "actif" && (
        <div className="space-y-4">
          <p className="flex items-center gap-2.5 rounded-2xl border border-menthe/30 bg-menthe/10 px-4 py-3 text-[0.95rem] text-[#a8f0d9]">
            <BellRing className="size-4 shrink-0" aria-hidden="true" />
            Activées sur cet appareil.
          </p>
          <button type="button" onClick={desactiver} disabled={envoi} className="bouton-contour">
            {envoi ? <Rotor /> : <BellOff className="size-4" aria-hidden="true" />} Désactiver sur cet appareil
          </button>
        </div>
      )}
      {etat === "inactif" && (
        <button type="button" onClick={activer} disabled={envoi} className="bouton-principal">
          {envoi ? <Rotor /> : <BellRing className="size-4" aria-hidden="true" />} Activer les notifications
        </button>
      )}
      {etat === "installer" && (
        <Alerte>
          Sur iPhone, Apple demande d&apos;abord d&apos;ajouter l&apos;appli à l&apos;écran d&apos;accueil : touchez « ••• » (ou Partager), puis « Sur
          l&apos;écran d&apos;accueil ». Ouvrez ensuite l&apos;appli depuis son icône et revenez ici.
        </Alerte>
      )}
      {etat === "bloque" && (
        <Alerte>
          Les notifications sont bloquées pour cette appli. Autorisez-les dans les réglages du téléphone (Notifications), puis revenez ici.
        </Alerte>
      )}
      {etat === "non-supporte" && <Alerte>Ce navigateur ne permet pas les notifications. Essayez avec Chrome (Android) ou Safari (iPhone).</Alerte>}
      {etat === "non-configure" && <Alerte>Les notifications ne sont pas encore activées sur le serveur.</Alerte>}
    </section>
  );
}
