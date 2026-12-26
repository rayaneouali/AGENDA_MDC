"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { estActif, liensNavigation } from "./liens";

/** Navigation en pilules (ordinateur), avec un indicateur qui glisse sous l'élément actif. */
export function NavigationPrincipale() {
  const ctx = useContexte();
  const chemin = usePathname();
  const liens = liensNavigation(ctx);
  const refs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [indicateur, setIndicateur] = useState<{ x: number; l: number } | null>(null);
  const indexActif = liens.findIndex((l) => estActif(chemin, l.href));

  useLayoutEffect(() => {
    const el = refs.current[indexActif];
    if (!el) return setIndicateur(null);
    const maj = () => setIndicateur({ x: el.offsetLeft, l: el.offsetWidth });
    maj();
    const obs = new ResizeObserver(maj);
    obs.observe(el);
    // Le bouton actif peut se déplacer sans changer de taille quand les autres libellés raccourcissent.
    obs.observe(el.parentElement!);
    return () => obs.disconnect();
  }, [indexActif, liens.length]);

  return (
    <nav aria-label="Navigation principale" className="relative hidden items-center rounded-full border border-white/[0.07] bg-white/[0.03] p-1 lg:flex">
      {indicateur && (
        <span
          aria-hidden="true"
          className="absolute inset-y-1 rounded-full bg-white/[0.09] shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] transition-all duration-500 ease-[var(--ease-doux)]"
          style={{ left: indicateur.x, width: indicateur.l }}
        />
      )}
      {liens.map((lien, i) => {
        const actif = i === indexActif;
        return (
          <Link
            key={lien.href}
            href={lien.href}
            ref={(el) => {
              refs.current[i] = el;
            }}
            aria-current={actif ? "page" : undefined}
            className={clsx(
              "etiquette relative z-10 flex items-center gap-2 whitespace-nowrap rounded-full px-2.5 py-2.5 !text-[0.72rem] xl:px-3 transition-colors duration-300",
              actif ? "text-white" : "text-cendre hover:text-white",
            )}
          >
            {lien.teinte && (
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full transition-transform duration-300"
                style={{ background: lien.teinte, transform: actif ? "scale(1.4)" : "scale(1)" }}
              />
            )}
            {/* Petit écran d'ordinateur : « Projets » au lieu de « Projets parallèles ». */}
            <span className="xl:hidden">{lien.court}</span>
            <span className="hidden xl:inline">{lien.libelle}</span>
          </Link>
        );
      })}
    </nav>
  );
}
