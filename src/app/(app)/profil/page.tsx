import type { Metadata } from "next";
import { toutesMesSections } from "@/lib/domaine/sections";
import { chargerContexte } from "@/lib/contexte";
import { supabaseServeur } from "@/lib/supabase/serveur";
import { ROLES } from "@/lib/domaine/libelles";
import { FormulairesProfil } from "./FormulairesProfil";

export const metadata: Metadata = { title: "Mon profil" };

export default async function PageProfil() {
  const ctx = await chargerContexte();
  // Mon numéro pour les rappels SMS (lisible par moi et l'admin seulement : règles RLS).
  const { data: coordonnees } = await (await supabaseServeur())
    .from("coordonnees")
    .select("telephone, sms_actifs")
    .eq("profil_id", ctx.moi.id)
    .maybeSingle();

  return (
    <div className="grid gap-12 py-6 md:grid-cols-[1fr_1.1fr] md:gap-20 md:py-12">
      <div>
        <p className="etiquette text-safran animate-apparition">Mon profil</p>
        <h1 className="mt-5 text-titre-xl titre-lumineux animate-apparition [animation-delay:60ms]">
          Vous, en quelques lignes.
        </h1>
        <p className="mt-6 max-w-md text-lg leading-relaxed text-brume animate-apparition [animation-delay:120ms]">
          Votre nom apparaît sur les tâches que vous créez ou qui vous sont confiées. Vos accès sont gérés par l&apos;administrateur.
        </p>

        <div className="mt-10 space-y-3 animate-apparition [animation-delay:180ms]">
          <p className="etiquette text-cendre">Mes accès</p>
          {ctx.moi.est_admin ? (
            <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] px-4 py-3">
              <span>Toutes les sections</span>
              <span className="etiquette text-iris-vif">Administrateur</span>
            </div>
          ) : (
            <>
              {toutesMesSections(ctx).map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-2xl border border-white/[0.07] px-4 py-3">
                  <span className="flex items-center gap-3">
                    <span className="size-2 rounded-full" style={{ background: s.couleur }} />
                    {s.nom}
                  </span>
                  <span className="etiquette text-brume">{ROLES[ctx.mesRoles[s.id]]}</span>
                </div>
              ))}
              {!toutesMesSections(ctx).length && (
                <p className="rounded-2xl border border-dashed border-white/10 px-4 py-3 text-sm text-cendre">
                  Aucune section pour le moment : l&apos;administrateur vous en ouvrira une.
                </p>
              )}
            </>
          )}
        </div>
      </div>

      <FormulairesProfil
        nomInitial={ctx.moi.nom ?? ""}
        email={ctx.moi.email}
        uid={ctx.moi.id}
        telephoneInitial={coordonnees?.telephone ?? null}
        smsActifsInitial={coordonnees?.sms_actifs ?? true}
      />
    </div>
  );
}
