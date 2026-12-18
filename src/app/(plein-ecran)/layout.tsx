import { DecorRayonnage } from "@/components/decor/rayonnage/DecorRayonnage";
import { Logo } from "@/components/marque/Logo";
import { LogoVivant } from "@/components/marque/LogoVivant";

/** Mise en page plein écran des pages hors application (connexion, mot de passe…). */
export default function LayoutPleinEcran({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-vide">
      {/* Décor : des rayonnages en 3D (une allée sur téléphone) (affiche fixe si l'appareil demande moins d'animations). */}
      <DecorRayonnage
        vue="facade"
        vueLegere="allee"
        className="absolute inset-x-0 top-0 -z-10 h-[36vh] opacity-70 [mask-image:linear-gradient(180deg,#000_40%,transparent)] md:opacity-100 md:inset-y-0 md:left-auto md:right-0 md:h-full md:w-[56%] md:[mask-image:linear-gradient(90deg,transparent_8%,#000_40%)]"
      />
      {/* Voile pour garder le texte lisible par-dessus les particules */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_0%,rgb(0_0_0/0.55)_26%,#000_44%)] md:bg-[linear-gradient(90deg,#000_0%,rgb(0_0_0/0.9)_38%,transparent_62%)]" />

      <header className="mx-auto flex max-w-[1280px] items-center px-6 pt-[max(1.5rem,env(safe-area-inset-top))] md:px-10">
        <Logo />
      </header>

      <main className="mx-auto flex min-h-[calc(100dvh-5rem)] max-w-[1280px] items-end px-6 pb-10 pt-[20vh] md:items-center md:px-10 md:pt-10">
        <div className="w-full max-w-[600px]">
          {children}
          {/* Téléphone : sous le formulaire. */}
          <div className="mt-12 flex justify-center md:hidden">
            <LogoVivant delai={300} className="text-[0.95rem] text-cendre" />
          </div>
        </div>
      </main>

      {/* Grand écran : le logo vivant dans le coin, sous les rayonnages. */}
      <div className="absolute bottom-8 right-10 hidden md:block">
        <LogoVivant delai={1200} className="text-[1.05rem] text-brume" />
      </div>
    </div>
  );
}
