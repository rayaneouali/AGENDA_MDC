import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { chargerContexte } from "@/lib/contexte";
import { supabaseServeur } from "@/lib/supabase/serveur";
import { tousLesDossiers } from "@/lib/domaine/requetes";
import { peutGererDossiers } from "@/lib/domaine/regles";
import { Frise } from "@/components/dossiers/Frise";
import { TransitionSection } from "@/components/mouvement/TransitionSection";

export const metadata: Metadata = { title: "Dossiers" };

/** La frise des dossiers : lequel commence quand, et jusqu'à quand. */
export default async function PageDossiers() {
  const ctx = await chargerContexte();
  // Les règles RLS ne renvoient la section qu'à ceux qui y ont accès.
  const section = ctx.sectionDossiers;
  if (!section) notFound();
  const dossiers = await tousLesDossiers(await supabaseServeur());

  return (
    <TransitionSection rang={section.ordre} couleurs={[section.couleur]}>
      <div className="mb-6 md:mb-8">
        <p className="etiquette flex items-center gap-2 text-cendre">
          <span className="size-2 rounded-full" style={{ background: section.couleur, boxShadow: `0 0 0 4px ${section.couleur}33` }} />
          {ctx.moi.est_admin ? "Vue complète · administration" : peutGererDossiers(ctx) ? "Vous gérez les dossiers" : "Consultation"}
        </p>
        <h1 className="titre-lumineux mt-3 text-titre-xl font-light">{section.nom}</h1>
      </div>
      <Frise section={section} initiaux={dossiers} />
    </TransitionSection>
  );
}
