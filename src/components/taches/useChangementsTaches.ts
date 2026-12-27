"use client";

import { useEffect, useRef } from "react";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { ecouterChangements } from "@/lib/domaine/mutations";

type TableSuivie = "taches" | "dossiers" | "dossiers_equipe" | "jours_travailles";

/**
 * Appelle `rappel` dès qu'une tâche change (ou, si on les nomme, un dossier, un jour travaillé) :
 *  - modifiée dans cette page (événement local) ;
 *  - ou modifiée par quelqu'un d'autre (temps réel Supabase, filtré par RLS).
 * Une suppression arrive par la ligne de l'entreprise : Supabase ne filtre pas
 * les suppressions, la base ne les diffuse donc pas (voir la migration « entreprises »).
 */
export function useChangementsTaches(rappel: () => void, ...tables: TableSuivie[]) {
  const suivies = tables.length ? tables.join(" ") : "taches";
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
      .channel(`${suivies.replaceAll(" ", "-")}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "entreprises" }, declencher);
    for (const table of suivies.split(" ")) canal.on("postgres_changes", { event: "*", schema: "public", table }, declencher);
    canal.subscribe();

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
  }, [suivies]);
}
