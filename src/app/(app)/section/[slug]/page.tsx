import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { chargerContexte } from "@/lib/contexte";
import { CalendrierDiffere } from "@/components/calendrier/CalendrierDiffere";
import { Legende } from "@/components/taches/Marqueurs";
import { TransitionSection } from "@/components/mouvement/TransitionSection";
import type { Contexte, Section } from "@/lib/domaine/types";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const ctx = await chargerContexte();
  return { title: ctx.sections.find((s) => s.slug === slug)?.nom ?? "Section" };
}

/** « Vous êtes responsable de cette section », « Vos tâches dans cette section »… */
function sousTitre(ctx: Contexte, section: Section) {
  if (ctx.moi.est_admin) return "Vue complète · administration";
  return ctx.mesRoles[section.id] === "responsable" ? "Vous êtes responsable de cette section" : "Vos tâches dans cette section";
}

export default async function PageSection({ params }: Props) {
  const { slug } = await params;
  const ctx = await chargerContexte();
  // Les règles RLS ne renvoient que les sections auxquelles j'ai accès :
  // une section absente de la liste n'existe pas pour moi.
  const section = ctx.sections.find((s) => s.slug === slug);
  if (!section) notFound();

  return (
    <TransitionSection key={section.id} rang={section.ordre} couleurs={[section.couleur]}>
      <div className="mb-6 flex flex-col gap-4 md:mb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="etiquette flex items-center gap-2 text-cendre">
            <span className="size-2 rounded-full" style={{ background: section.couleur, boxShadow: `0 0 0 4px ${section.couleur}33` }} />
            {sousTitre(ctx, section)}
          </p>
          <h1 className="titre-lumineux mt-3 text-titre-xl font-light">{section.nom}</h1>
        </div>
        <Legende className="md:justify-end md:pb-2" />
      </div>
      <CalendrierDiffere key={section.id} sections={[section]} />
    </TransitionSection>
  );
}
