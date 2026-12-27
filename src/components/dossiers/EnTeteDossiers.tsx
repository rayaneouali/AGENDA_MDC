import { TransitionSection } from "@/components/mouvement/TransitionSection";
import { peutGererDossiers } from "@/lib/domaine/regles";
import type { Contexte, Section } from "@/lib/domaine/types";
import { OngletsDossiers } from "./OngletsDossiers";

/** Titre commun à la frise et à « Nos gars ». Les onglets ne concernent que ceux qui gèrent les dossiers. */
export function EnTeteDossiers({ ctx, section, children }: { ctx: Contexte; section: Section; children: React.ReactNode }) {
  const gerer = peutGererDossiers(ctx);
  return (
    <TransitionSection rang={section.ordre} couleurs={[section.couleur]}>
      <div className="mb-6 flex flex-col gap-5 md:mb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="etiquette flex items-center gap-2 text-cendre">
            <span className="size-2 rounded-full" style={{ background: section.couleur, boxShadow: `0 0 0 4px ${section.couleur}33` }} />
            {ctx.moi.est_admin ? "Vue complète · administration" : gerer ? "Vous gérez les dossiers" : "Consultation"}
          </p>
          <h1 className="titre-lumineux mt-3 text-titre-xl font-light">{section.nom}</h1>
        </div>
        {gerer && <OngletsDossiers />}
      </div>
      {children}
    </TransitionSection>
  );
}
