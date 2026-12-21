import type { Plateforme } from "./installation";

/**
 * Notifications de rappel (gratuites) : ce que « Mon profil » affiche sur cet appareil.
 *  - non-configure : le serveur n'a pas encore ses clés ;
 *  - installer     : iPhone / iPad dans Safari : Apple exige d'ajouter l'appli à l'écran d'accueil d'abord ;
 *  - non-supporte  : navigateur trop ancien ou sans notifications ;
 *  - bloque        : la personne a refusé ; il faut les réautoriser dans les réglages du téléphone ;
 *  - inactif       : bouton « Activer les notifications » ;
 *  - actif         : activées sur cet appareil (bouton « Désactiver »).
 */
export type EtatNotifications = "non-configure" | "installer" | "non-supporte" | "bloque" | "inactif" | "actif";

export function etatNotifications(e: {
  cleConfiguree: boolean;
  plateforme: Plateforme;
  installee: boolean;
  supportees: boolean;
  permission: NotificationPermission | null;
  abonne: boolean;
}): EtatNotifications {
  if (!e.cleConfiguree) return "non-configure";
  const ios = e.plateforme === "iphone-safari" || e.plateforme === "ipad-safari" || e.plateforme === "ios-autre-navigateur";
  if (ios && !e.installee) return "installer";
  if (!e.supportees) return "non-supporte";
  if (e.permission === "denied") return "bloque";
  if (e.abonne && e.permission === "granted") return "actif";
  return "inactif";
}

/** Clé publique VAPID (base64url) → octets, comme l'attend pushManager.subscribe. */
export function cleEnOctets(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const binaire = atob(base64);
  const octets = new Uint8Array(new ArrayBuffer(binaire.length));
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
}
