"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { ChartNoAxesGantt, UsersRound } from "lucide-react";

const PAGES = [
  { href: "/dossiers", libelle: "Frise", Icone: ChartNoAxesGantt },
  { href: "/dossiers/gars", libelle: "Nos gars", Icone: UsersRound },
];

export function OngletsDossiers() {
  const chemin = usePathname();
  return (
    <nav aria-label="Dossiers" className="flex gap-2">
      {PAGES.map(({ href, libelle, Icone }) => {
        const actif = chemin === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={actif ? "page" : undefined}
            className={clsx(
              "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border px-5 text-sm transition-colors duration-300 md:flex-none",
              actif ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-cendre hover:border-white/25 hover:text-white",
            )}
          >
            <Icone className="size-4" />
            {libelle}
          </Link>
        );
      })}
    </nav>
  );
}
