"use client";

import { useEffect, useRef } from "react";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { ecouterChangements } from "@/lib/domaine/mutations";

/**
 * Appelle `rappel` dès qu'une tâche (ou un dossier) change :
 *  - modifiée dans cette page (événement local) ;
 *  - ou modifiée par quelqu'un d'autre (temps réel Supabase, filtré par RLS).
 * Une suppression arrive par la ligne de l'entreprise : Supabase ne filtre pas
 * les suppressions, la base ne les diffuse donc pas (voir la migration « entreprises »).
 */
export function useChangementsTaches(rappel: () => void, table: "taches" | "dossiers" = "taches") {
  const refRappel = useRef(rappel);
  useEffect(() => {
    refRappel.current = rappel;
  });

  useEffect(() => {
    let minuterie: number | undefined;
    const declencher = () => {
      window.clearTimeout(minuterie);
      minuterie = window.setTimeout(() => refRappel.current(), 250);
    };

    const arreterLocal = ecouterChangements(declencher);
    const supabase = supabaseNavigateur();
    const canal = supabase
      .channel(`${table}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table }, declencher)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "entreprises" }, declencher)
      .subscribe();

    // Retour sur l'onglet du navigateur après une absence : on rafraîchit.
    const auRetour = () => {
      if (document.visibilityState === "visible") declencher();
    };
    document.addEventListener("visibilitychange", auRetour);

    return () => {
      window.clearTimeout(minuterie);
      arreterLocal();
      supabase.removeChannel(canal);
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, [table]);
}
