"use client";

import { useEffect, useState } from "react";
import { clsx } from "clsx";
import { Logo } from "@/components/marque/Logo";
import { NavigationPrincipale } from "./NavigationPrincipale";
import { MenuCompte } from "./MenuCompte";

export function EnTete({ actionPrincipale }: { actionPrincipale?: React.ReactNode }) {
  const [defile, setDefile] = useState(false);

  useEffect(() => {
    const maj = () => setDefile(window.scrollY > 8);
    maj();
    window.addEventListener("scroll", maj, { passive: true });
    return () => window.removeEventListener("scroll", maj);
  }, []);

  return (
    <header
      className={clsx(
        "sticky top-0 z-40 pt-[env(safe-area-inset-top)] transition-[background-color,border-color,backdrop-filter] duration-500",
        defile ? "border-b border-white/[0.06] bg-black/70 backdrop-blur-xl" : "border-b border-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 md:h-20 md:px-10">
        <Logo />
        <NavigationPrincipale />
        <div className="flex items-center gap-3">
          <div className="hidden lg:block">{actionPrincipale}</div>
          <MenuCompte />
        </div>
      </div>
    </header>
  );
}
