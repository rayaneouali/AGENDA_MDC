import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EnTeteDossiers } from "@/components/dossiers/EnTeteDossiers";
import { NosGars } from "@/components/dossiers/NosGars";
import { chargerContexte } from "@/lib/contexte";
import { maintenant } from "@/lib/domaine/dates";
import { versDate } from "@/lib/domaine/dossiers";
import { peutGererDossiers } from "@/lib/domaine/regles";
import { joursTravailles, tousLesDossiers, tousLesEquipiers } from "@/lib/domaine/requetes";
import { supabaseServeur } from "@/lib/supabase/serveur";

export const metadata: Metadata = { title: "Nos gars" };

/** La liste des gars, et combien de jours chacun a travaillé, sur quels dossiers. Réservé à ceux qui gèrent les dossiers. */
export default async function PageNosGars() {
  const ctx = await chargerContexte();
  // La base ne renvoie de toute façon aucun jour aux autres (règles RLS).
  if (!ctx.sectionDossiers || !peutGererDossiers(ctx)) notFound();

  const supabase = await supabaseServeur();
  const mois = maintenant().startOf("month");
  const [equipiers, dossiers, jours] = await Promise.all([
    tousLesEquipiers(supabase),
    tousLesDossiers(supabase),
    joursTravailles(supabase, versDate(mois), versDate(mois.endOf("month"))),
  ]);

  return (
    <EnTeteDossiers ctx={ctx} section={ctx.sectionDossiers}>
      <NosGars initiaux={{ equipiers, dossiers, jours }} />
    </EnTeteDossiers>
  );
}
