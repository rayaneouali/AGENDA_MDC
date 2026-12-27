/** Le bouton « Nouveau dossier » est dans l'en-tête, le formulaire dans la page : ils se parlent ici. */
let ecouteur: (() => void) | null = null;
/** Moment d'un clic fait avant que la frise soit chargée : elle l'honore en arrivant, s'il est récent. */
let clicEnAttente = 0;

const DELAI = 10_000;

export function demanderNouveauDossier() {
  if (ecouteur) ecouteur();
  else clicEnAttente = Date.now();
}

export function ecouterNouveauDossier(rappel: () => void) {
  ecouteur = rappel;
  if (Date.now() - clicEnAttente < DELAI) rappel();
  clicEnAttente = 0;
  return () => {
    if (ecouteur === rappel) ecouteur = null;
  };
}
