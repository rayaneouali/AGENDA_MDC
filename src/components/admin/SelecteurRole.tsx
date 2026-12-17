"use client";

import { clsx } from "clsx";
import type { Role } from "@/lib/domaine/types";

const OPTIONS: { valeur: Role | null; libelle: string; court: string }[] = [
  { valeur: null, libelle: "Aucun accès", court: "—" },
  { valeur: "employe", libelle: "Employé", court: "Employé" },
  { valeur: "responsable", libelle: "Responsable", court: "Responsable" },
];

/** Rôle d'une personne dans une section, modifiable en un clic. */
export function SelecteurRole({
  valeur,
  onChange,
  disabled,
  libelle,
  enCours,
}: {
  valeur: Role | null;
  onChange: (r: Role | null) => void;
  disabled?: boolean;
  libelle: string;
  enCours?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={libelle}
      className={clsx(
        "inline-flex w-full items-stretch gap-0.5 rounded-full border border-white/[0.07] bg-white/[0.03] p-0.5 transition-opacity",
        enCours && "opacity-60",
      )}
    >
      {OPTIONS.map((o) => {
        const actif = o.valeur === valeur;
        return (
          <button
            key={o.libelle}
            type="button"
            role="radio"
            aria-checked={actif}
            aria-label={o.libelle}
            title={o.libelle}
            disabled={disabled || enCours}
            onClick={() => !actif && onChange(o.valeur)}
            className={clsx(
              "min-h-8 rounded-full px-2.5 text-[0.75rem] font-medium whitespace-nowrap transition-all duration-300 disabled:cursor-not-allowed",
              o.valeur === null ? "w-9 shrink-0" : "flex-1",
              actif
                ? o.valeur === "responsable"
                  ? "bg-iris text-white shadow-[0_4px_18px_-6px_rgb(128_82_255/0.9)]"
                  : o.valeur === "employe"
                    ? "bg-safran text-black shadow-[0_4px_18px_-6px_rgb(255_184_41/0.8)]"
                    : "bg-white/12 text-white"
                : "text-cendre hover:bg-white/5 hover:text-white",
            )}
          >
            {o.court}
          </button>
        );
      })}
    </div>
  );
}
