"use client";

import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { demanderNouveauDossier } from "@/components/dossiers/evenement";
import { peutGererDossiers, sectionsCreables } from "@/lib/domaine/regles";
import { useEditeurTache } from "./EditeurTache";

/**
 * « + Nouvelle tâche » : bouton d'en-tête (ordinateur) ou bouton flottant (téléphone et tablette).
 * Sur la page Dossiers, il devient « + Nouveau dossier » pour ceux qui les gèrent.
 */
export function BoutonNouvelleTache({ flottant = false }: { flottant?: boolean }) {
  const ctx = useContexte();
  const { creer } = useEditeurTache();
  const chemin = usePathname();
  const dossiers = chemin === "/dossiers" && peutGererDossiers(ctx);
  if (!dossiers && sectionsCreables(ctx).length === 0) return null;

  const libelle = dossiers ? "Nouveau dossier" : "Nouvelle tâche";
  const ajouter = () => (dossiers ? demanderNouveauDossier() : creer());

  if (flottant) {
    // Sur « Nos gars », ce « + » passerait pour « ajouter un gars », et il cacherait les totaux.
    if (chemin === "/dossiers/gars") return null;
    return (
      <button
        type="button"
        onClick={ajouter}
        aria-label={libelle}
        className="flex size-15 items-center justify-center rounded-full bg-iris text-white shadow-[0_12px_40px_-8px_rgb(128_82_255/0.85)] transition-transform duration-300 ease-[var(--ease-ressort)] active:scale-90"
      >
        <Plus className="size-7" strokeWidth={2.2} />
      </button>
    );
  }

  return (
    <button type="button" onClick={ajouter} title={libelle} className="bouton-principal min-h-11 px-3.5 py-2.5 xl:pl-4 xl:pr-5">
      <Plus className="size-4" strokeWidth={2.5} />
      <span className="sr-only xl:not-sr-only">{libelle}</span>
    </button>
  );
}
