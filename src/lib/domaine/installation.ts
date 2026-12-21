/**
 * Aide à l'installation de MDCORP sur l'écran d'accueil du téléphone.
 *
 * Safari (iPhone, iPad) ne propose jamais l'installation de lui-même : on
 * affiche les étapes. Chrome (Android) donne un vrai bouton « Installer »
 * grâce à l'événement `beforeinstallprompt`. Rien sur ordinateur, ni dans
 * l'appli déjà installée. Logique pure ici ; l'affichage est dans
 * components/coquille/BanniereInstallation.tsx.
 */

export type Plateforme = "iphone-safari" | "ipad-safari" | "ios-autre-navigateur" | "android" | "autre";

/** Navigateurs et applis (Chrome, Firefox, Instagram…) qui se présentent aussi comme « Safari » sur iOS. */
const AUTRES_NAVIGATEURS_IOS = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|DuckDuckGo|GSA\/|FBAN|FBAV|Instagram|Line\/|Snapchat|LinkedInApp|Twitter/i;

/**
 * L'appareil et le navigateur, d'après l'identifiant du navigateur.
 * Depuis iPadOS 13, Safari sur iPad se présente comme un Mac : on le reconnaît à l'écran tactile.
 */
export function detecterPlateforme(identifiant: string, pointsTactiles = 0): Plateforme {
  const ipad = /iPad/.test(identifiant) || (/Macintosh/.test(identifiant) && pointsTactiles > 1);
  const iphone = /iPhone|iPod/.test(identifiant);
  if (ipad || iphone) {
    if (AUTRES_NAVIGATEURS_IOS.test(identifiant) || !/Safari\//.test(identifiant)) return "ios-autre-navigateur";
    return ipad ? "ipad-safari" : "iphone-safari";
  }
  if (/Android/i.test(identifiant)) return "android";
  return "autre";
}

/** L'appli tourne déjà depuis l'écran d'accueil (iOS : navigator.standalone ; ailleurs : display-mode). */
export function estInstallee(standaloneIos: boolean | undefined, modeStandalone: boolean): boolean {
  return standaloneIos === true || modeStandalone;
}

/** « Plus tard » : la bannière se cache pendant 7 jours sur cet appareil. */
export const CLE_REPORT = "mdcorp:installation-reportee";
export const DELAI_REPORT_MS = 7 * 24 * 60 * 60 * 1000;

/** Vrai si « Plus tard » a été touché il y a moins de 7 jours (valeur absente ou abîmée : non). */
export function estReportee(valeur: string | null, maintenant: number): boolean {
  if (!valeur) return false;
  const quand = Number(valeur);
  if (!Number.isFinite(quand)) return false;
  const ecart = maintenant - quand;
  return ecart >= 0 && ecart < DELAI_REPORT_MS;
}

export type Banniere = "iphone" | "ipad" | "android" | null;

/** Quelle bannière montrer, ou aucune. Sur Android, seulement si Chrome a proposé l'installation. */
export function banniereAAfficher(etat: {
  plateforme: Plateforme;
  installee: boolean;
  reportee: boolean;
  installationProposee: boolean;
}): Banniere {
  if (etat.installee || etat.reportee) return null;
  if (etat.plateforme === "iphone-safari") return "iphone";
  if (etat.plateforme === "ipad-safari") return "ipad";
  if (etat.plateforme === "android" && etat.installationProposee) return "android";
  return null;
}
