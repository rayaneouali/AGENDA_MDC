/** Le bouton « Nouveau dossier » est dans l'en-tête, le formulaire dans la page : ils se parlent par un événement. */
const EVENEMENT = "agenda:nouveau-dossier";

export function demanderNouveauDossier() {
  window.dispatchEvent(new CustomEvent(EVENEMENT));
}

export function ecouterNouveauDossier(rappel: () => void) {
  window.addEventListener(EVENEMENT, rappel);
  return () => window.removeEventListener(EVENEMENT, rappel);
}
