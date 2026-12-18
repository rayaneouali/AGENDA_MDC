import { chargerContexte } from "@/lib/contexte";
import { supabaseServeur } from "@/lib/supabase/serveur";
import { tachesAccueil } from "@/lib/domaine/requetes";
import { nomAffiche } from "@/lib/domaine/libelles";
import { TableauAccueil } from "@/components/accueil/TableauAccueil";
import { DecorRayonnage } from "@/components/decor/rayonnage/DecorRayonnage";

export default async function PageAccueil() {
  const ctx = await chargerContexte();
  // Les règles RLS filtrent : chacun ne reçoit que les tâches de son périmètre.
  const accueil = await tachesAccueil(await supabaseServeur());
  const prenom = nomAffiche(ctx.moi).split(" ")[0];

  return (
    <div className="relative isolate">
      {/* Décor : des rayonnages en 3D, les lisses aux couleurs de mes sections (affiche fixe si l'appareil demande moins d'animations). */}
      <DecorRayonnage
        vue="facade"
        couleurs={ctx.sections.map((s) => s.couleur)}
        className="absolute -right-10 -top-6 -z-10 h-[220px] w-[72%] opacity-35 [mask-image:radial-gradient(ellipse_62%_75%_at_62%_45%,#000_45%,transparent_100%)] md:-right-8 md:-top-14 md:h-[440px] md:w-[48%] md:opacity-100"
      />
      <TableauAccueil initial={accueil} prenom={prenom} />
    </div>
  );
}
