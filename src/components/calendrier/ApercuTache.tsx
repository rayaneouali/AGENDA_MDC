"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, MapPin, MousePointerClick, Move, Truck, UserRound } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { BadgeManquee, BadgeUrgent, PastilleStatut } from "@/components/taches/Marqueurs";
import { jourRelatif, plageHoraire } from "@/lib/domaine/dates";
import { nomAffiche, ORIGINES } from "@/lib/domaine/libelles";
import { estManquee } from "@/lib/domaine/requetes";
import { couleurSection } from "@/lib/domaine/sections";
import type { Tache } from "@/lib/domaine/types";

const LARGEUR = 300;
const ECART = 10;
const MARGE = 12;

type Position = { x: number; y: number; cote: "droite" | "gauche" | "dessous" };

/**
 * Où poser la carte : à droite de la tâche, sinon à gauche, sinon dessous
 * (tâche très large, vue Jour) ; toujours entièrement dans la fenêtre.
 */
function placer(ancre: DOMRect, hauteur: number): Position {
  const lv = window.innerWidth;
  const hv = window.innerHeight;
  const borneY = (y: number) => Math.max(MARGE, Math.min(y, hv - hauteur - MARGE));
  if (ancre.right + ECART + LARGEUR <= lv - MARGE) return { x: ancre.right + ECART, y: borneY(ancre.top), cote: "droite" };
  if (ancre.left - ECART - LARGEUR >= MARGE) return { x: ancre.left - ECART - LARGEUR, y: borneY(ancre.top), cote: "gauche" };
  const x = Math.max(MARGE, Math.min(ancre.left + 24, lv - LARGEUR - MARGE));
  const dessous = ancre.bottom + ECART;
  return { x, y: dessous + hauteur <= hv - MARGE ? dessous : borneY(ancre.top - ECART - hauteur), cote: "dessous" };
}

/**
 * Aperçu d'une tâche au survol (ordinateur) : tout ce qu'il faut savoir sans
 * ouvrir le panneau. Purement informatif : il ne capte ni clic ni survol.
 */
export function ApercuTache({ tache: t, ancre, moiId, deplacable }: { tache: Tache; ancre: DOMRect; moiId: string; deplacable: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<Position | null>(null);

  // Mesure avant l'affichage : la carte apparaît directement au bon endroit.
  useLayoutEffect(() => {
    const hauteur = ref.current?.offsetHeight ?? 220;
    setPosition(placer(ancre, hauteur));
  }, [ancre]);

  const close = t.statut === "terminee" || t.statut === "annulee";
  const couleur = couleurSection(t.section);
  const createur = t.createur ? (t.createur.id === moiId ? "vous" : nomAffiche(t.createur)) : null;
  const details = [t.client, t.vehicule, t.adresse].some(Boolean);

  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      data-cote={position?.cote}
      className="apercu-tache pointer-events-none fixed z-[60] overflow-hidden rounded-[20px] border border-white/10 bg-nuit-2/95 p-4 shadow-[0_24px_70px_-18px_rgb(0_0_0/0.95)] backdrop-blur-xl"
      style={{
        width: LARGEUR,
        left: position?.x ?? -9999,
        top: position?.y ?? 0,
        visibility: position ? "visible" : "hidden",
        // Liseré de la couleur de la section en haut de la carte.
        boxShadow: `inset 0 3px 0 ${close ? "#4a4a52" : couleur}, 0 24px 70px -18px rgb(0 0 0 / 0.95)`,
      }}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {t.section && (
          <span className="inline-flex items-center gap-1.5 text-[0.66rem] font-semibold uppercase tracking-[0.12em] text-brume">
            <span className="size-2 rounded-full" style={{ background: couleur }} />
            {t.section.nom}
          </span>
        )}
        <span className="flex-1" />
        {t.urgente && !close && <BadgeUrgent compact />}
        {estManquee(t) && <BadgeManquee className="!px-1.5 !py-0 !text-[0.55rem]" />}
      </div>

      <p className={`mt-2 text-[1.05rem] leading-snug text-white ${close ? "text-cendre line-through" : ""}`}>{t.titre}</p>

      <p className="mt-2 flex items-center gap-2 text-[0.8rem] text-brume">
        <CalendarClock className="size-3.5 shrink-0 text-cendre" />
        <span className="first-letter:uppercase">{jourRelatif(t.debut)}</span>
        <span className="text-cendre">·</span>
        <span className="tabular-nums">{plageHoraire(t.debut, t.fin)}</span>
      </p>

      {details && (
        <div className="mt-2 space-y-1 text-[0.78rem] text-cendre">
          {t.client && <p className="truncate">{t.client}</p>}
          {t.vehicule && (
            <p className="flex items-center gap-1.5 truncate">
              <Truck className="size-3.5 shrink-0" />
              {t.vehicule}
            </p>
          )}
          {t.adresse && (
            <p className="flex items-center gap-1.5">
              <MapPin className="size-3.5 shrink-0" />
              <span className="truncate">{t.adresse}</span>
            </p>
          )}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-3">
        <span className="flex min-w-0 items-center gap-2 text-[0.78rem] text-brume">
          <Avatar personne={t.assignee} taille="xs" />
          <span className="truncate">{t.assignee ? (t.assignee.id === moiId ? "Moi" : nomAffiche(t.assignee)) : "Non assignée"}</span>
        </span>
        <PastilleStatut statut={t.statut} className="shrink-0" />
      </div>

      <p className="mt-2 flex items-center gap-1.5 text-[0.72rem] text-cendre">
        {t.origine === "employe" && (
          <span className="inline-flex size-4 items-center justify-center rounded-full border border-dashed border-current text-brume" aria-hidden="true">
            <UserRound className="size-2.5" strokeWidth={2.6} />
          </span>
        )}
        <span className="truncate">{createur ? `Créée par ${createur}` : ORIGINES[t.origine].legende}</span>
      </p>

      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.68rem] text-[#6b6b73]">
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <MousePointerClick className="size-3" /> Clic : ouvrir
        </span>
        {deplacable && (
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Move className="size-3" /> Glisser : changer l&apos;heure
          </span>
        )}
      </p>
    </div>,
    document.body,
  );
}
