"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, House, Layers3, Users } from "lucide-react";
import { clsx } from "clsx";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { estActif, liensNavigation } from "./liens";

/** Barre de navigation fixée en bas de l'écran (téléphone). */
export function BarreMobile({ actionFlottante }: { actionFlottante?: React.ReactNode }) {
  const ctx = useContexte();
  const chemin = usePathname();
  const liens = liensNavigation(ctx);

  return (
    <>
      {actionFlottante && (
        <div className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 z-40 md:hidden">{actionFlottante}</div>
      )}
      <nav
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.07] bg-black/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <div className="flex h-[4.25rem] items-stretch overflow-x-auto px-2">
          {liens.map((lien) => {
            const actif = estActif(chemin, lien.href);
            const Icone = lien.type === "accueil" ? House : lien.type === "admin" ? Users : lien.type === "global" ? Layers3 : CalendarDays;
            return (
              <Link
                key={lien.href}
                href={lien.href}
                aria-current={actif ? "page" : undefined}
                className={clsx(
                  "relative flex min-w-[3.9rem] flex-1 flex-col items-center justify-center gap-1 text-[0.68rem] font-medium tracking-wide transition-colors",
                  actif ? "text-white" : "text-cendre",
                )}
              >
                <span className="relative">
                  <Icone className="size-[1.3rem]" strokeWidth={actif ? 2 : 1.6} />
                  {lien.teinte && (
                    <span className="absolute -right-1 -top-0.5 size-2 rounded-full ring-2 ring-black" style={{ background: lien.teinte }} />
                  )}
                </span>
                <span className="max-w-[5.5rem] truncate">{lien.court}</span>
                <span
                  className={clsx(
                    "absolute top-0 h-0.5 rounded-full bg-white transition-all duration-500 ease-[var(--ease-doux)]",
                    actif ? "w-8 opacity-100" : "w-0 opacity-0",
                  )}
                />
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
