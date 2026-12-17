import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { chargerContexte } from "@/lib/contexte";
import { CalendrierDiffere } from "@/components/calendrier/CalendrierDiffere";
import { Legende } from "@/components/taches/Marqueurs";
import { TransitionSection } from "@/components/mouvement/TransitionSection";
import { aCalendrierGlobal } from "@/lib/domaine/sections";

export const metadata: Metadata = { title: "Global" };

type Props = { searchParams: Promise<{ masquer?: string | string[] }> };

/**
 * Le calendrier Global : toutes les sections que je peux voir, chacune avec sa
 * couleur. Les règles RLS ne renvoient que mes sections et mes tâches.
 */
export default async function PageGlobal({ searchParams }: Props) {
  const ctx = await chargerContexte();
  // Une seule section : le Global serait identique, on ouvre directement la section.
  if (!aCalendrierGlobal(ctx.sections)) {
    redirect(ctx.sections[0] ? `/section/${ctx.sections[0].slug}` : "/");
  }

  const { masquer } = await searchParams;
  const slugs = new Set(ctx.sections.map((s) => s.slug));
  const masquees = (typeof masquer === "string" ? masquer.split(",") : []).filter((m) => slugs.has(m));

  return (
    // Le Global est à gauche des sections dans la navigation (rang 0).
    <TransitionSection rang={0} couleurs={ctx.sections.map((s) => s.couleur)}>
      <div className="mb-6 flex flex-col gap-4 md:mb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="etiquette flex items-center gap-2 text-cendre">
            <span className="flex -space-x-1">
              {ctx.sections.map((s) => (
                <span key={s.id} className="size-2 rounded-full ring-2 ring-black" style={{ background: s.couleur }} />
              ))}
            </span>
            {ctx.moi.est_admin ? "Toutes les sections · administration" : `Vos ${ctx.sections.length} sections réunies`}
          </p>
          <h1 className="titre-lumineux mt-3 text-titre-xl font-light">Global</h1>
        </div>
        <Legende className="md:justify-end md:pb-2" />
      </div>
      <CalendrierDiffere sections={ctx.sections} global masqueesInitiales={masquees} />
    </TransitionSection>
  );
}
