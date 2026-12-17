"use client";

import { Plus } from "lucide-react";
import { clsx } from "clsx";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { sectionsCreables } from "@/lib/domaine/regles";
import { useEditeurTache } from "./EditeurTache";

/** « + Nouvelle tâche » : bouton d'en-tête (ordinateur) ou bouton flottant (téléphone). */
export function BoutonNouvelleTache({ flottant = false }: { flottant?: boolean }) {
  const ctx = useContexte();
  const { creer } = useEditeurTache();
  if (sectionsCreables(ctx).length === 0) return null;

  if (flottant) {
    return (
      <button
        type="button"
        onClick={() => creer()}
        aria-label="Nouvelle tâche"
        className="flex size-15 items-center justify-center rounded-full bg-iris text-white shadow-[0_12px_40px_-8px_rgb(128_82_255/0.85)] transition-transform duration-300 ease-[var(--ease-ressort)] active:scale-90"
      >
        <Plus className="size-7" strokeWidth={2.2} />
      </button>
    );
  }

  return (
    <button type="button" onClick={() => creer()} className={clsx("bouton-principal min-h-11 py-2.5 pl-4 pr-5")}>
      <Plus className="size-4" strokeWidth={2.5} />
      Nouvelle tâche
    </button>
  );
}
