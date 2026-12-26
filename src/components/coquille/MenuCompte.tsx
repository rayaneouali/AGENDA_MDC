"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LogOut, UserRound } from "lucide-react";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { Avatar } from "@/components/ui/Avatar";
import { toutesMesSections } from "@/lib/domaine/sections";
import { ROLES, nomAffiche } from "@/lib/domaine/libelles";
import { Credit } from "@/components/marque/RaynStudio";

export function MenuCompte() {
  const ctx = useContexte();
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    const fermer = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener("mousedown", fermer);
    document.addEventListener("keydown", fermer);
    return () => {
      document.removeEventListener("mousedown", fermer);
      document.removeEventListener("keydown", fermer);
    };
  }, [ouvert]);

  const roles = ctx.moi.est_admin
    ? [{ id: "admin", section: "Toutes les sections", couleur: null, role: "Administrateur" }]
    : toutesMesSections(ctx).map((s) => ({ id: s.id, section: s.nom, couleur: s.couleur, role: ctx.mesRoles[s.id] ? ROLES[ctx.mesRoles[s.id]] : "—" }));

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOuvert((o) => !o)}
        aria-expanded={ouvert}
        aria-haspopup="menu"
        aria-label="Mon compte"
        className="flex items-center gap-2 rounded-full p-0.5 transition hover:ring-2 hover:ring-white/15"
      >
        <Avatar personne={ctx.moi} taille="md" />
      </button>

      {ouvert && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+0.6rem)] z-50 w-72 origin-top-right rounded-3xl border border-white/10 bg-nuit-2/95 p-2 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.95)] backdrop-blur-xl animate-apparition [animation-duration:0.35s]"
        >
          <div className="flex items-center gap-3 px-3 pb-3 pt-2">
            <Avatar personne={ctx.moi} taille="lg" />
            <div className="min-w-0">
              <p className="truncate text-[0.95rem] font-normal text-white">{nomAffiche(ctx.moi)}</p>
              <p className="truncate text-xs text-cendre">{ctx.moi.email}</p>
            </div>
          </div>
          <div className="mx-1 mb-2 space-y-1 rounded-2xl bg-white/[0.03] p-3">
            {roles.map((r) => (
              <div key={r.id} className="flex justify-between gap-3 text-xs">
                <span className="inline-flex items-center gap-2 text-cendre">
                  {r.couleur && <span className="size-1.5 rounded-full" style={{ background: r.couleur }} />}
                  {r.section}
                </span>
                <span className="text-brume">{r.role}</span>
              </div>
            ))}
            {!roles.length && <p className="text-xs text-cendre">Aucune section pour le moment.</p>}
          </div>
          <Link
            href="/profil"
            role="menuitem"
            onClick={() => setOuvert(false)}
            className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-brume transition hover:bg-white/5 hover:text-white"
          >
            <UserRound className="size-4" /> Mon profil
          </Link>
          <form action="/auth/deconnexion" method="post">
            <button
              type="submit"
              role="menuitem"
              className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-brume transition hover:bg-white/5 hover:text-white"
            >
              <LogOut className="size-4" /> Se déconnecter
            </button>
          </form>
          <div className="mt-1 flex justify-center border-t border-white/[0.05] pb-1 pt-3">
            <Credit className="text-[0.7rem] text-[#77777f]" />
          </div>
        </div>
      )}
    </div>
  );
}
