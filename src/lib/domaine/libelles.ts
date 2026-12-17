import type { Origine, Role, Statut } from "./types";

export const STATUTS: { valeur: Statut; libelle: string; court: string; couleur: string }[] = [
  { valeur: "a_faire", libelle: "À faire", court: "À faire", couleur: "#bdbdbd" },
  { valeur: "en_cours", libelle: "En cours", court: "En cours", couleur: "var(--color-azur)" },
  { valeur: "terminee", libelle: "Terminée", court: "Terminée", couleur: "var(--color-menthe)" },
  { valeur: "annulee", libelle: "Annulée", court: "Annulée", couleur: "#6b6b73" },
];

export function libelleStatut(statut: Statut) {
  return STATUTS.find((s) => s.valeur === statut)?.libelle ?? statut;
}

export function couleurStatut(statut: Statut) {
  return STATUTS.find((s) => s.valeur === statut)?.couleur ?? "#bdbdbd";
}

/**
 * Qui a créé la tâche. La couleur désigne la SECTION : une tâche créée par un
 * employé se reconnaît à sa bordure en pointillés et à sa petite icône.
 */
export const ORIGINES: Record<Origine, { libelle: string; legende: string }> = {
  encadrement: {
    libelle: "Encadrement",
    legende: "Créée par l'admin ou un responsable",
  },
  employe: {
    libelle: "Employé",
    legende: "Créée par un employé",
  },
};

export const ROLES: Record<Role, string> = {
  employe: "Employé",
  responsable: "Responsable",
};

export function nomAffiche(p: { nom: string | null; email: string } | null | undefined) {
  if (!p) return "—";
  return p.nom?.trim() || p.email.split("@")[0];
}

export function initiales(p: { nom: string | null; email: string } | null | undefined) {
  const n = nomAffiche(p);
  const morceaux = n.split(/[\s.\-_]+/).filter(Boolean);
  const lettres = morceaux.length >= 2 ? morceaux[0][0] + morceaux[1][0] : n.slice(0, 2);
  return lettres.toUpperCase();
}
