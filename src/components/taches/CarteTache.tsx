"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { Check, HardHat, MapPin, Play, Truck, UserRound } from "lucide-react";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { Avatar } from "@/components/ui/Avatar";
import { Rotor } from "@/components/ui/Chargement";
import { BadgeManquee, BadgeUrgent, PastilleStatut } from "./Marqueurs";
import { useEditeurTache } from "./EditeurTache";
import { changerStatut } from "@/lib/domaine/mutations";
import { estManquee } from "@/lib/domaine/requetes";
import { heure, jourRelatif, plageHoraire } from "@/lib/domaine/dates";
import { libelleStatut, nomAffiche, ORIGINES } from "@/lib/domaine/libelles";
import { couleurSection } from "@/lib/domaine/sections";
import { peutChangerStatut } from "@/lib/domaine/regles";
import type { Statut, Tache } from "@/lib/domaine/types";

/**
 * Une tâche sous forme de carte : un clic ouvre le panneau, les boutons
 * « Commencer » / « Terminer » changent le statut sans l'ouvrir.
 */
export function CarteTache({
  tache,
  moment = "plage",
  montrerSection,
  index = 0,
}: {
  tache: Tache;
  /** « plage » : 08h00 → 10h30 ; « jour » : Demain · 08h00 ; « retard » : Prévue hier à 14h00. */
  moment?: "plage" | "jour" | "retard";
  /** Affiche le nom de la section (utile quand on voit plusieurs sections). */
  montrerSection: boolean;
  index?: number;
}) {
  const ctx = useContexte();
  const { ouvrir } = useEditeurTache();
  const { notifier } = useNotifications();
  const [statut, setStatut] = useState<Statut>(tache.statut);
  const [envoi, setEnvoi] = useState<Statut | null>(null);

  const t = { ...tache, statut };
  const close = statut === "terminee" || statut === "annulee";
  const manquee = estManquee(t);
  const modifiable = peutChangerStatut(ctx, t);
  const section = ctx.sections.find((x) => x.id === t.section_id) ?? t.section;
  const couleur = couleurSection(section);
  const parEmploye = t.origine === "employe";
  const createur = t.createur ? (t.createur.id === ctx.moi.id ? "moi" : nomAffiche(t.createur).split(" ")[0]) : null;

  async function choisir(s: Statut, e: React.MouseEvent) {
    e.stopPropagation();
    const precedent = statut;
    setEnvoi(s);
    setStatut(s);
    const r = await changerStatut(t.id, s);
    setEnvoi(null);
    if (!r.ok) {
      setStatut(precedent);
      notifier(r.erreur, "erreur");
      return;
    }
    notifier(`« ${t.titre} » : ${libelleStatut(s).toLowerCase()}.`, "succes", {
      libelle: "Annuler",
      faire: () => void changerStatut(t.id, precedent),
    });
  }

  const quand =
    moment === "plage" ? (
      <span className="tabular-nums">{plageHoraire(t.debut, t.fin)}</span>
    ) : moment === "retard" ? (
      <span>
        Prévue {jourRelatif(t.debut).toLowerCase()} à <span className="tabular-nums">{heure(t.debut)}</span>
      </span>
    ) : (
      <span>
        <span className="first-letter:uppercase">{jourRelatif(t.debut)}</span> · <span className="tabular-nums">{plageHoraire(t.debut, t.fin)}</span>
      </span>
    );

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => ouvrir(t)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          ouvrir(t);
        }
      }}
      style={{ animationDelay: `${Math.min(index, 12) * 45}ms` }}
      className={clsx(
        "carte-tache group relative flex cursor-pointer gap-4 overflow-hidden rounded-[22px] border bg-nuit-1 p-4 pl-5 text-left transition-all duration-300 animate-apparition md:p-5 md:pl-6",
        "hover:-translate-y-0.5 hover:bg-nuit-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-iris",
        t.urgente && !close
          ? "border-corail/45 shadow-[0_18px_50px_-28px_rgb(255_77_94/0.8)]"
          : manquee
            ? "border-corail/35"
            : "border-white/[0.07] hover:border-white/15",
        manquee && "carte-manquee",
        close && "opacity-60",
      )}
    >
      {/* Couleur de la section */}
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1" style={{ background: close ? "#3a3a42" : couleur }} />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-16 -top-16 size-40 rounded-full opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-100"
        style={{ background: `color-mix(in oklab, ${couleur} 22%, transparent)` }}
      />

      <div className="relative min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          {t.urgente && !close && <BadgeUrgent />}
          {manquee && moment !== "retard" && <BadgeManquee />}
          {montrerSection && section && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[0.66rem] font-semibold uppercase tracking-[0.12em] text-brume"
              style={{ borderColor: `${couleur}55` }}
            >
              <span className="size-1.5 rounded-full" style={{ background: couleur }} />
              {section.nom}
            </span>
          )}
          {parEmploye && (
            <span
              title={ORIGINES.employe.legende}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-white/40 px-2 py-0.5 text-[0.66rem] font-medium text-brume"
            >
              <UserRound className="size-3" strokeWidth={2.4} aria-hidden="true" />
              {createur ? `Créée par ${createur}` : ORIGINES.employe.legende}
            </span>
          )}
          <span className="text-[0.8rem] text-cendre">{quand}</span>
        </div>

        <h3 className={clsx("mt-2 text-[1.15rem] font-normal leading-snug tracking-[-0.01em] text-white md:text-[1.25rem]", close && "line-through decoration-1")}>
          {t.titre}
        </h3>

        {(t.client || t.vehicule || t.adresse || t.chef_equipe) && (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.82rem] text-cendre">
            {t.client && <span>{t.client}</span>}
            {t.chef_equipe && (
              <span className="inline-flex items-center gap-1">
                <HardHat className="size-3.5" />
                {t.chef_equipe}
              </span>
            )}
            {t.vehicule && (
              <span className="inline-flex items-center gap-1">
                <Truck className="size-3.5" />
                {t.vehicule}
              </span>
            )}
            {t.adresse && (
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPin className="size-3.5 shrink-0" />
                <span className="truncate">{t.adresse}</span>
              </span>
            )}
          </p>
        )}

        {modifiable && !close ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {statut === "a_faire" ? (
              <BoutonRapide onClick={(e) => choisir("en_cours", e)} enCours={envoi === "en_cours"} icone={<Play className="size-3.5" fill="currentColor" />}>
                Commencer
              </BoutonRapide>
            ) : (
              <PastilleStatut statut={statut} className="mr-1 rounded-full bg-azur/10 px-3 py-1.5 text-azur" />
            )}
            <BoutonRapide onClick={(e) => choisir("terminee", e)} enCours={envoi === "terminee"} icone={<Check className="size-3.5" strokeWidth={3} />} accent>
              Terminer
            </BoutonRapide>
          </div>
        ) : (
          <div className="mt-3">
            <PastilleStatut statut={statut} />
          </div>
        )}
      </div>

      <div className="relative flex shrink-0 flex-col items-end gap-1">
        <Avatar personne={t.assignee} />
        <span className="max-w-[6.5rem] truncate text-right text-[0.7rem] text-cendre">
          {t.assignee ? (t.assignee.id === ctx.moi.id ? "Moi" : nomAffiche(t.assignee).split(" ")[0]) : "Personne"}
        </span>
      </div>
    </article>
  );
}

function BoutonRapide({
  children,
  icone,
  onClick,
  enCours,
  accent,
}: {
  children: React.ReactNode;
  icone: React.ReactNode;
  onClick: (e: React.MouseEvent) => void;
  enCours: boolean;
  accent?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      onKeyDown={(e) => e.stopPropagation()}
      disabled={enCours}
      className={clsx(
        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-[0.78rem] font-medium transition-all duration-200 active:scale-95",
        accent
          ? "border-menthe/40 text-menthe hover:border-menthe hover:bg-menthe hover:text-black"
          : "border-white/12 text-brume hover:border-azur hover:bg-azur hover:text-black",
      )}
    >
      {enCours ? <Rotor className="size-3.5" /> : icone}
      {children}
    </button>
  );
}
