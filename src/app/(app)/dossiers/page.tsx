import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, UsersRound } from "lucide-react";
import { chargerContexte } from "@/lib/contexte";
import { supabaseServeur } from "@/lib/supabase/serveur";
import { peutGererDossiers } from "@/lib/domaine/regles";
import { tousLesDossiers, tousLesEquipiers } from "@/lib/domaine/requetes";
import { EnTeteDossiers } from "@/components/dossiers/EnTeteDossiers";
import { Frise } from "@/components/dossiers/Frise";

export const metadata: Metadata = { title: "Dossiers" };

/** La frise des dossiers : lequel commence quand, et jusqu'à quand. */
export default async function PageDossiers({ searchParams }: PageProps<"/dossiers">) {
  const ctx = await chargerContexte();
  // Les règles RLS ne renvoient la section qu'à ceux qui y ont accès.
  const section = ctx.sectionDossiers;
  if (!section) notFound();
  const supabase = await supabaseServeur();
  const gerer = peutGererDossiers(ctx);
  const [dossiers, gars, { dossier }] = await Promise.all([tousLesDossiers(supabase), gerer ? tousLesEquipiers(supabase) : [], searchParams]);

  return (
    <EnTeteDossiers ctx={ctx} section={section}>
      {gerer && gars.length === 0 && (
        <Link href="/dossiers/gars" className="mb-6 flex items-center gap-4 rounded-[20px] border border-white/15 bg-white/[0.05] px-5 py-4 transition hover:border-white/30">
          <UsersRound className="size-5 shrink-0 text-brume" />
          <span className="min-w-0 flex-1">
            <span className="block text-white">Notez vos gars, une seule fois</span>
            <span className="block text-sm text-cendre">Ensuite, dans chaque dossier, vous cochez qui est là. Les jours se comptent tout seuls.</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-cendre" />
        </Link>
      )}
      <Frise section={section} initiaux={dossiers} ouvrirId={typeof dossier === "string" ? dossier : undefined} />
    </EnTeteDossiers>
  );
}
