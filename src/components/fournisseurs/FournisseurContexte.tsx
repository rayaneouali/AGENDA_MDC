"use client";

import { createContext, use } from "react";
import type { Contexte } from "@/lib/domaine/types";

const ContexteUtilisateur = createContext<Contexte | null>(null);

export function FournisseurContexte({ valeur, children }: { valeur: Contexte; children: React.ReactNode }) {
  return <ContexteUtilisateur value={valeur}>{children}</ContexteUtilisateur>;
}

/** Tout ce que l'on sait de la personne connectée (rôles, sections, collègues). */
export function useContexte() {
  const valeur = use(ContexteUtilisateur);
  if (!valeur) throw new Error("useContexte doit être utilisé dans <FournisseurContexte>.");
  return valeur;
}
