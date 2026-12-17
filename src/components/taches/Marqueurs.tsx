import { clsx } from "clsx";
import { UserRound } from "lucide-react";
import { ORIGINES, STATUTS } from "@/lib/domaine/libelles";
import type { Statut } from "@/lib/domaine/types";

/** Badge « URGENT » : rouge corail, avec un point qui pulse. */
export function BadgeUrgent({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span
      className={clsx(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-corail font-bold uppercase text-white",
        compact ? "px-1.5 py-[1px] text-[0.58rem] tracking-[0.08em]" : "px-2 py-0.5 text-[0.62rem] tracking-[0.12em]",
        className,
      )}
    >
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex size-full rounded-full bg-white animate-pulsation" />
        <span className="relative inline-flex size-1.5 rounded-full bg-white" />
      </span>
      Urgent
    </span>
  );
}

export function BadgeManquee({ className }: { className?: string }) {
  return (
    <span
      className={clsx(
        "inline-flex shrink-0 items-center rounded-full border border-corail/50 px-2 py-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#ff8f9a]",
        className,
      )}
    >
      Manquée
    </span>
  );
}

export function PastilleStatut({ statut, className }: { statut: Statut; className?: string }) {
  const s = STATUTS.find((x) => x.valeur === statut)!;
  return (
    <span className={clsx("inline-flex items-center gap-1.5 text-xs text-brume", className)}>
      <span className="size-1.5 rounded-full" style={{ background: s.couleur }} />
      {s.libelle}
    </span>
  );
}

/**
 * Repère « créée par un employé » : une petite icône personne. Dans les
 * calendriers, la tâche a en plus une bordure en pointillés. Ce repère ne passe
 * pas par la couleur, qui désigne la section.
 */
export function MarqueurEmploye({ className, taille = "md" }: { className?: string; taille?: "sm" | "md" }) {
  return (
    <span
      title={ORIGINES.employe.legende}
      aria-label={ORIGINES.employe.legende}
      role="img"
      className={clsx(
        "inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-current",
        taille === "sm" ? "size-4" : "size-5",
        className,
      )}
    >
      <UserRound className={taille === "sm" ? "size-2.5" : "size-3"} strokeWidth={2.4} aria-hidden="true" />
    </span>
  );
}

/** Pastille de la couleur d'une section. */
export function PuceSection({ couleur, className, titre }: { couleur: string; className?: string; titre?: string }) {
  return (
    <span
      title={titre}
      aria-hidden={titre ? undefined : true}
      className={clsx("inline-block size-2.5 shrink-0 rounded-full", className)}
      style={{ background: couleur, boxShadow: `0 0 0 3px ${couleur}26` }}
    />
  );
}

/** Légende des repères, affichée sur les calendriers et l'accueil. La couleur = la section. */
export function Legende({ className }: { className?: string }) {
  return (
    <div className={clsx("flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-cendre", className)}>
      <span className="inline-flex items-center gap-2">
        <span className="inline-flex h-5 items-center gap-1 rounded-md border border-dashed border-white/45 px-1.5 text-brume">
          <UserRound className="size-3" strokeWidth={2.4} aria-hidden="true" />
        </span>
        {ORIGINES.employe.legende}
      </span>
      <span className="inline-flex items-center gap-2">
        <BadgeUrgent compact />
        Tâche urgente
      </span>
      <span className="inline-flex items-center gap-2">
        <BadgeManquee className="!px-1.5 !py-0 !text-[0.55rem]" />
        Heure passée, toujours à faire
      </span>
    </div>
  );
}
