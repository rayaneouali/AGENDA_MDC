import { chargerContexte } from "@/lib/contexte";
import { FournisseurContexte } from "@/components/fournisseurs/FournisseurContexte";
import { FournisseurNotifications } from "@/components/fournisseurs/Notifications";
import { FournisseurEditeurTache } from "@/components/taches/EditeurTache";
import { BoutonNouvelleTache } from "@/components/taches/BoutonNouvelleTache";
import { EnTete } from "@/components/coquille/EnTete";
import { BarreMobile } from "@/components/coquille/BarreMobile";
import { BanniereInstallation } from "@/components/coquille/BanniereInstallation";
import { FiligraneRayn } from "@/components/marque/RaynStudio";
import { LogoVivant } from "@/components/marque/LogoVivant";
import { FournisseurMouvement } from "@/components/mouvement/FournisseurMouvement";

export default async function LayoutApplication({ children }: { children: React.ReactNode }) {
  const contexte = await chargerContexte();

  return (
    <FournisseurContexte valeur={contexte}>
      <FournisseurMouvement>
        <FournisseurNotifications>
          <FournisseurEditeurTache>
            {/* overflow-x-clip : les halos décoratifs (logo vivant) ne doivent jamais élargir la page sur téléphone. */}
            <div className="relative isolate min-h-dvh overflow-x-clip">
              {/* « designed by RAYN STUDIO » en fond d'écran, derrière toute l'interface (tous les écrans). */}
              <FiligraneRayn className="-z-10" />
              {/* Grand écran : le logo vivant dans le coin en bas, derrière le contenu ; il s'allume à l'approche du pointeur. */}
              <div className="fixed bottom-6 right-10 -z-10 hidden lg:block">
                <LogoVivant mode="fond" repos={0.42} delai={700} className="text-[0.95rem] text-white" />
              </div>
              <EnTete actionPrincipale={<BoutonNouvelleTache />} />
              <main className="mx-auto w-full max-w-[1280px] px-4 pb-36 pt-4 md:px-10 md:pb-16 md:pt-8">
                {/* iPhone, iPad, Android : comment installer l'appli (rien sur ordinateur ni dans l'appli installée). */}
                <BanniereInstallation />
                {children}
                {/* Téléphone et tablette : le logo vivant en pied de page (sur grand écran, celui du coin suffit). */}
                <footer className="mt-20 flex justify-center md:mt-28 lg:hidden">
                  <LogoVivant className="text-[0.95rem] text-cendre" />
                </footer>
              </main>
              <BarreMobile actionFlottante={<BoutonNouvelleTache flottant />} />
            </div>
          </FournisseurEditeurTache>
        </FournisseurNotifications>
      </FournisseurMouvement>
    </FournisseurContexte>
  );
}
