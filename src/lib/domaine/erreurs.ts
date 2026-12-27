/** Traduit une erreur Supabase / PostgreSQL en message clair pour l'utilisateur. */
export function messageErreur(erreur: unknown): string {
  if (!erreur) return "Une erreur inconnue est survenue.";
  const e = erreur as { message?: string; code?: string; details?: string };
  const message = e.message ?? String(erreur);

  // Messages rédigés en français directement dans la base (déclencheurs).
  if (/[àâçéèêëîïôûù]/i.test(message) && !message.includes("row-level security")) {
    return message;
  }
  if (message.includes("row-level security") || e.code === "42501") {
    return "Vous n'avez pas le droit de faire cette opération.";
  }
  if (message.includes("taches_fin_apres_debut")) return "L'heure de fin doit être après l'heure de début.";
  if (message.includes("taches_titre_non_vide")) return "Le titre est obligatoire (200 caractères maximum).";
  if (message.includes("dossiers_fin_apres_debut")) return "Le dernier jour doit être après le premier.";
  if (message.includes("dossiers_nom_non_vide")) return "Le nom du dossier est obligatoire (160 caractères maximum).";
  if (message.includes("dossiers_dates_plausibles")) return "Vérifiez l'année des dates.";
  if (message.includes("equipiers_nom_unique")) return "Ce nom existe déjà dans la liste.";
  if (message.includes("equipiers_nom_non_vide")) return "Un nom fait entre 1 et 80 caractères.";
  if (message.includes("jours_travailles_un_dossier_par_jour")) return "Un gars est déjà coché sur un autre dossier ce jour-là.";
  if (message.includes("Invalid login credentials")) return "Email ou mot de passe incorrect.";
  if (message.includes("Email not confirmed")) return "Votre adresse email n'est pas encore confirmée.";
  if (message.includes("User is banned")) return "Ce compte a été désactivé. Contactez l'administrateur.";
  if (message.includes("Password should be") || message.includes("weak")) {
    return "Mot de passe trop faible : 8 caractères minimum.";
  }
  if (message.includes("same_password") || message.includes("should be different")) {
    return "Le nouveau mot de passe doit être différent de l'ancien.";
  }
  if (message.includes("rate limit") || message.includes("over_email_send_rate_limit")) {
    return "Trop de demandes d'envoi d'email. Réessayez dans quelques minutes.";
  }
  if (message.includes("Failed to fetch") || message.includes("NetworkError")) {
    return "Connexion impossible. Vérifiez votre réseau.";
  }
  if (message.includes("JWT") || message.includes("session")) {
    return "Votre session a expiré. Reconnectez-vous.";
  }
  return "Une erreur est survenue. Réessayez.";
}
