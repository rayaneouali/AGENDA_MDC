"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { DateTime } from "luxon";
import { motion } from "motion/react";
import { clsx } from "clsx";
import { ArrowLeft, ArrowRight, ChartNoAxesGantt, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { useChangementsTaches } from "@/components/taches/useChangementsTaches";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { jourLong, maintenant } from "@/lib/domaine/dates";
import {
  decaler,
  deplacerPeriode,
  echeance,
  etatDossier,
  fenetre,
  jourDe,
  partEcoulee,
  placeAujourdhui,
  placer,
  reperesJours,
  reperesMois,
  texteDates,
  titreFenetre,
  trier,
  versDate,
  type Dates,
  type Geste,
  type VueFrise,
} from "@/lib/domaine/dossiers";
import { modifierDossier } from "@/lib/domaine/mutations";
import { peutGererDossiers } from "@/lib/domaine/regles";
import { tousLesDossiers } from "@/lib/domaine/requetes";
import { canauxRgb } from "@/lib/domaine/sections";
import type { Dossier, Section } from "@/lib/domaine/types";
import { ecouterNouveauDossier } from "./evenement";
import { PanneauDossier } from "./PanneauDossier";

const VUES: { id: VueFrise; libelle: string }[] = [
  { id: "mois", libelle: "Mois" },
  { id: "trimestre", libelle: "3 mois" },
  { id: "annee", libelle: "Année" },
];

/** Marges de la zone des barres : les mêmes pour l'échelle, le quadrillage et chaque ligne. */
const PISTE = "mx-4 md:mx-0 md:mr-6";
const COLONNES = "md:grid md:grid-cols-[20rem_minmax(0,1fr)]";

/**
 * La frise des dossiers : une ligne par dossier, une barre du premier au dernier
 * jour. Deux dossiers aux mêmes dates sont donc toujours l'un sous l'autre.
 *  - la partie déjà écoulée de la barre est plus vive, jusqu'au trait « aujourd'hui » ;
 *  - à la souris, ceux qui gèrent les dossiers les déplacent ou tirent un bord ;
 *  - au doigt, on touche un dossier pour l'ouvrir (glisser ferait défiler la page).
 */
export function Frise({ section, initiaux, ouvrirId }: { section: Section; initiaux: Dossier[]; ouvrirId?: string }) {
  const ctx = useContexte();
  const gerer = peutGererDossiers(ctx);
  const { notifier } = useNotifications();
  const idVues = useId();
  const [dossiers, setDossiers] = useState(initiaux);
  const [aujourdhui, setAujourdhui] = useState(() => maintenant());
  const [vue, setVue] = useState<VueFrise>("trimestre");
  const [ref, setRef] = useState<DateTime>(aujourdhui);
  const [panneau, setPanneau] = useState<{ dossier: Dossier | null; cle: number } | null>(() => {
    // Lien depuis la page « Nos gars » : ce dossier s'ouvre en arrivant.
    const dossier = ouvrirId && initiaux.find((d) => d.id === ouvrirId);
    return dossier ? { dossier, cle: 0 } : null;
  });
  const [glisse, setGlisse] = useState<{ id: string; geste: Geste; jours: number } | null>(null);
  const prise = useRef<{ dossier: Dossier; geste: Geste; x: number; largeurJour: number; bouge: boolean } | null>(null);
  const vientDeGlisser = useRef(false);

  const ouvrir = (dossier: Dossier | null) => setPanneau((p) => ({ dossier, cle: (p?.cle ?? 0) + 1 }));

  function fermerPanneau() {
    setPanneau(null);
    // Recharger la page ne doit pas rouvrir le dossier.
    if (ouvrirId) window.history.replaceState(null, "", "/dossiers");
  }

  const recharger = useCallback(async () => {
    setAujourdhui(maintenant());
    try {
      setDossiers(await tousLesDossiers(supabaseNavigateur()));
    } catch {
      /* hors ligne : on garde l'affichage actuel */
    }
  }, []);
  useChangementsTaches(recharger, "dossiers");

  useEffect(() => (gerer ? ecouterNouveauDossier(() => setPanneau({ dossier: null, cle: 0 })) : undefined), [gerer]);

  // Échap pendant un glissement : le dossier revient à sa place.
  useEffect(() => {
    if (!glisse) return;
    const annuler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      prise.current = null;
      setGlisse(null);
    };
    window.addEventListener("keydown", annuler);
    return () => window.removeEventListener("keydown", annuler);
  }, [glisse]);

  const f = useMemo(() => fenetre(vue, ref), [vue, ref]);
  const tries = useMemo(() => trier(dossiers), [dossiers]);
  const premier = versDate(f.debut);
  const dernier = versDate(f.debut.plus({ days: f.jours - 1 }));
  const visibles = tries.filter((d) => d.debut <= dernier && d.fin >= premier);
  const avant = tries.filter((d) => d.fin < premier);
  const apres = tries.filter((d) => d.debut > dernier);

  const enCours = tries.filter((d) => etatDossier(d, aujourdhui) === "en_cours").length;
  const aVenir = tries.filter((d) => etatDossier(d, aujourdhui) === "a_venir");
  const trait = placeAujourdhui(f, aujourdhui);

  function prendre(e: React.PointerEvent<HTMLElement>, dossier: Dossier) {
    vientDeGlisser.current = false;
    if (!gerer || e.pointerType === "touch" || e.button !== 0) return;
    const geste = ((e.target as HTMLElement).dataset.geste as Geste | undefined) ?? "bouger";
    e.currentTarget.setPointerCapture(e.pointerId);
    prise.current = { dossier, geste, x: e.clientX, largeurJour: e.currentTarget.parentElement!.clientWidth / f.jours, bouge: false };
  }

  function bouger(e: React.PointerEvent) {
    const p = prise.current;
    if (!p) return;
    const dx = e.clientX - p.x;
    if (!p.bouge && Math.abs(dx) < 4) return;
    p.bouge = true;
    vientDeGlisser.current = true;
    setGlisse({ id: p.dossier.id, geste: p.geste, jours: Math.round(dx / p.largeurJour) });
  }

  function lacher() {
    const p = prise.current;
    prise.current = null;
    setGlisse(null);
    if (!p?.bouge || !glisse?.jours) return;
    const dates = decaler(p.dossier, p.geste, glisse.jours);
    if (dates.debut !== p.dossier.debut || dates.fin !== p.dossier.fin) void enregistrerDates(p.dossier, dates);
  }

  async function enregistrerDates(d: Dossier, dates: Dates) {
    const anciennes = { debut: d.debut, fin: d.fin };
    const poser = (x: Dates) => setDossiers((l) => l.map((y) => (y.id === d.id ? { ...y, ...x } : y)));
    poser(dates);
    const r = await modifierDossier(d.id, dates);
    if (!r.ok) {
      poser(anciennes);
      notifier(r.erreur, "erreur");
      return;
    }
    notifier(`« ${d.nom} » : ${texteDates(dates)}.`, "succes", { libelle: "Annuler", faire: () => void modifierDossier(d.id, anciennes) });
  }

  return (
    <div>
      {/* En un coup d'œil */}
      <p className="mb-5 text-[0.95rem] text-brume">
        <strong className="font-medium text-white">{enCours}</strong> en cours
        <span className="text-cendre"> · </span>
        <strong className="font-medium text-white">{aVenir.length}</strong> à venir
        {aVenir[0] && (
          <span className="block text-cendre sm:inline">
            <span className="hidden sm:inline"> · </span>
            prochain départ : <span className="text-brume">{aVenir[0].nom}</span>, {jourLong(jourDe(aVenir[0].debut))}
          </span>
        )}
      </p>

      {/* Barre d'outils */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setRef(aujourdhui)} className="bouton-contour min-h-10 px-4 py-2">
            Aujourd&apos;hui
          </button>
          <div className="flex items-center">
            <button type="button" aria-label="Période précédente" onClick={() => setRef(deplacerPeriode(vue, ref, -1))} className="rounded-full p-2.5 text-brume transition hover:bg-white/5 hover:text-white">
              <ChevronLeft className="size-5" />
            </button>
            <button type="button" aria-label="Période suivante" onClick={() => setRef(deplacerPeriode(vue, ref, 1))} className="rounded-full p-2.5 text-brume transition hover:bg-white/5 hover:text-white">
              <ChevronRight className="size-5" />
            </button>
          </div>
          <h2 className="min-w-0 truncate text-base font-light tracking-[-0.01em] text-white first-letter:uppercase md:text-[1.35rem]" aria-live="polite">
            {titreFenetre(vue, f)}
          </h2>
        </div>
        <div role="tablist" aria-label="Affichage" className="flex rounded-full border border-white/[0.07] bg-white/[0.03] p-1">
          {VUES.map((v) => (
            <button
              key={v.id}
              role="tab"
              type="button"
              aria-selected={vue === v.id}
              onClick={() => setVue(v.id)}
              className={clsx(
                "relative min-h-9 flex-1 rounded-full px-4 text-[0.8rem] font-medium transition-colors duration-300 md:flex-none",
                vue === v.id ? "text-black" : "text-cendre hover:text-white",
              )}
            >
              {vue === v.id && (
                <motion.span
                  layoutId={`frise-vue-${idVues}`}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-white"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.5 }}
                />
              )}
              <span className="relative">{v.libelle}</span>
            </button>
          ))}
        </div>
      </div>

      {/* La frise */}
      <div className="mt-4 rounded-[24px] border border-white/[0.07] bg-nuit-1/85">
        <div className={clsx(COLONNES, "sticky top-[calc(4rem+env(safe-area-inset-top))] z-20 rounded-t-[24px] border-b border-white/[0.08] bg-nuit-1/95 backdrop-blur md:top-[calc(5rem+env(safe-area-inset-top))]")}>
          <span className="etiquette hidden self-end px-6 pb-3 text-[0.66rem] text-cendre md:block">Dossier</span>
          <Echelle vue={vue} fenetre={f} aujourdhui={versDate(aujourdhui)} trait={trait} />
        </div>

        <div className="relative">
          <Quadrillage vue={vue} fenetre={f} trait={trait} className="absolute inset-y-0 left-[20rem] right-6 hidden md:block" />
          {visibles.length > 0 ? (
            <ul key={`${vue}-${premier}`}>
              {visibles.map((d, i) => {
                const dates = glisse?.id === d.id ? decaler(d, glisse.geste, glisse.jours) : d;
                // Glissé hors de la période : la barre reste au bord, sans disparaître sous la souris.
                const place = placer(dates, f) ?? { gauche: dates.debut > dernier ? 100 : 0, largeur: 0, avant: false, apres: false };
                const etat = etatDossier(dates, aujourdhui);
                const canaux = canauxRgb(d.couleur);
                const chef = d.chef?.nom;
                const enMain = glisse?.id === d.id;
                return (
                  <motion.li
                    key={d.id}
                    layout="position"
                    transition={{ type: "spring", bounce: 0, duration: 0.45 }}
                    className={clsx(COLONNES, "group relative border-b border-white/[0.045] pb-3 transition-colors last:border-b-0 hover:bg-white/[0.02] md:items-center md:pb-0")}
                  >
                    <button type="button" onClick={() => ouvrir(d)} className="flex w-full min-w-0 items-baseline gap-3 px-4 pb-2 pt-3 text-left md:py-3.5 md:pl-6 md:pr-5">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: d.couleur, opacity: etat === "termine" ? 0.45 : 1 }} />
                      <span className="min-w-0 flex-1">
                        <span className={clsx("block truncate text-[0.95rem] font-normal", etat === "termine" ? "text-cendre" : "text-white")}>{d.nom}</span>
                        <span className="mt-0.5 flex justify-between gap-3 text-xs text-cendre">
                          <span className="truncate tabular-nums">{texteDates(dates, aujourdhui)}</span>
                          <span className={clsx("shrink-0", etat === "en_cours" && "text-brume")}>{echeance(dates, aujourdhui)}</span>
                        </span>
                      </span>
                    </button>

                    <div className={clsx(PISTE, "relative h-3 md:h-14")}>
                      {/* Téléphone : le quadrillage reste dans le rail, pour ne pas passer sur le texte. */}
                      <Quadrillage vue={vue} fenetre={f} trait={trait} className="absolute inset-0 rounded-[6px] bg-white/[0.045] md:hidden" />
                      <div
                        data-barre={d.id}
                        title={d.nom}
                        onPointerDown={(e) => prendre(e, d)}
                        onPointerMove={bouger}
                        onPointerUp={lacher}
                        onPointerCancel={() => {
                          prise.current = null;
                          setGlisse(null);
                        }}
                        onClick={() => (vientDeGlisser.current ? (vientDeGlisser.current = false) : ouvrir(d))}
                        className={clsx(
                          "frise-barre @container absolute top-1/2 h-3 -translate-y-1/2 cursor-pointer select-none overflow-hidden md:h-9",
                          !place.avant && "rounded-l-[6px] md:rounded-l-[10px]",
                          !place.apres && "rounded-r-[6px] md:rounded-r-[10px]",
                          etat === "termine" && "opacity-45",
                          enMain ? "z-10 md:cursor-grabbing" : gerer && "md:cursor-grab",
                        )}
                        style={{
                          left: `${place.gauche}%`,
                          width: `max(${place.largeur}%, 6px)`,
                          background: `rgb(${canaux} / 0.3)`,
                          boxShadow: enMain ? `0 0 0 2px ${d.couleur}, 0 12px 30px -10px rgb(${canaux} / 0.8)` : `inset 0 0 0 1px rgb(${canaux} / 0.55)`,
                          animationDelay: `${Math.min(i, 14) * 30}ms`,
                        }}
                      >
                        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0" style={{ width: `${partEcoulee(dates, f, aujourdhui)}%`, background: `rgb(${canaux} / 0.5)` }} />
                        {(d.client || chef) && (
                          <span className="pointer-events-none relative hidden h-full items-center px-3.5 text-[0.78rem] font-medium text-white md:@min-[7rem]:flex">
                            <span className="truncate">{[d.client, chef].filter(Boolean).join(" · ")}</span>
                          </span>
                        )}
                        {gerer && !place.avant && <Poignee geste="debut" />}
                        {gerer && !place.apres && <Poignee geste="fin" />}
                      </div>
                      {enMain && (
                        <span
                          className="pointer-events-none absolute -top-3 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-3 py-1 text-xs font-medium tabular-nums text-black shadow-lg"
                          style={{ left: `clamp(5rem, ${place.gauche + place.largeur / 2}%, calc(100% - 5rem))` }}
                        >
                          {texteDates(dates, aujourdhui)}
                        </span>
                      )}
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          ) : (
            <div className="relative flex flex-col items-center gap-4 px-6 py-16 text-center">
              <ChartNoAxesGantt className="size-7 text-cendre" strokeWidth={1.4} />
              <p className="text-brume">{dossiers.length ? "Aucun dossier sur cette période." : "Aucun dossier pour l'instant."}</p>
              {gerer && !dossiers.length && (
                <button type="button" onClick={() => ouvrir(null)} className="bouton-contour">
                  <Plus className="size-4" />
                  Ajouter le premier dossier
                </button>
              )}
            </div>
          )}
        </div>

        {(avant.length > 0 || apres.length > 0) && (
          <div className="flex justify-between gap-2 border-t border-white/[0.06] px-2 py-1.5">
            {avant.length > 0 ? (
              <button type="button" onClick={() => setRef(jourDe(avant.reduce((a, b) => (b.fin > a.fin ? b : a)).fin))} className="bouton-fantome text-[0.8rem]">
                <ArrowLeft className="size-3.5" />
                {avant.length} avant
              </button>
            ) : (
              <span />
            )}
            {apres.length > 0 && (
              <button type="button" onClick={() => setRef(jourDe(apres[0].debut))} className="bouton-fantome text-[0.8rem]">
                {apres.length} après
                <ArrowRight className="size-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {gerer && visibles.length > 0 && (
        <p className="mt-3 hidden text-xs text-[#6b6b73] md:block">Faites glisser une barre pour déplacer un dossier, ou tirez un bord pour changer son premier ou son dernier jour.</p>
      )}

      {panneau && (
        <PanneauDossier key={panneau.cle} section={section} dossier={panneau.dossier} dossiers={tries} gerer={gerer} fermer={fermerPanneau} />
      )}
    </div>
  );
}

/** Bord d'une barre, à tirer à la souris. */
function Poignee({ geste }: { geste: "debut" | "fin" }) {
  return (
    <span
      data-geste={geste}
      aria-hidden="true"
      className={clsx(
        "absolute inset-y-0 hidden w-2.5 cursor-ew-resize items-center justify-center opacity-0 transition-opacity group-hover:opacity-100 md:flex",
        geste === "debut" ? "left-0" : "right-0",
      )}
    >
      <span className="pointer-events-none h-4 w-0.5 rounded-full bg-white/80" />
    </span>
  );
}

type PropsEchelle = { vue: VueFrise; fenetre: ReturnType<typeof fenetre>; trait: number | null };

/** Les mois, puis les jours (vue Mois) ou les lundis (vue 3 mois). */
function Echelle({ vue, fenetre: f, aujourdhui, trait }: PropsEchelle & { aujourdhui: string }) {
  return (
    <div aria-hidden="true" className={clsx(PISTE, "relative h-14")}>
      {vue !== "mois" &&
        reperesMois(f).map((m) => (
          <span key={m.cle} className="absolute top-2.5 truncate pl-1.5 text-[0.8rem] font-medium text-brume" style={{ left: `${m.position}%`, width: `${m.largeur}%` }}>
            {vue === "annee" ? (
              <>
                <span className="hidden sm:inline">{m.court}</span>
                <span className="uppercase sm:hidden">{m.long[0]}</span>
              </>
            ) : (
              <span className="inline-block first-letter:uppercase">{m.long}</span>
            )}
          </span>
        ))}
      {vue === "trimestre" &&
        reperesJours(f, true)
          .filter((j) => trait === null || Math.abs(j.position + 0.8 - trait) > 7) // pas sous « Auj. »
          .map((j) => (
            <span key={j.cle} className="absolute bottom-1.5 pl-1 text-[0.68rem] tabular-nums text-cendre" style={{ left: `${j.position}%` }}>
              {j.numero}
            </span>
          ))}
      {vue === "annee" &&
        reperesMois(f)
          .filter((m, i) => (i === 0 || m.cle.endsWith("-01")) && (trait === null || m.position > trait || trait - m.position > 7))
          .map((m) => (
            <span
              key={m.cle}
              className={clsx("absolute bottom-1.5 pl-1.5 text-[0.68rem] tabular-nums text-cendre", trait !== null && Math.abs(m.position - trait) < 9 && "hidden md:inline")}
              style={{ left: `${m.position}%` }}
            >
              {m.annee}
            </span>
          ))}
      {vue === "mois" &&
        reperesJours(f, false).map((j) => (
          <span
            key={j.cle}
            className={clsx("absolute bottom-1.5 flex-col items-center gap-0.5 text-[0.7rem] tabular-nums", j.semaine === 1 ? "flex" : "hidden md:flex", j.semaine > 5 ? "text-[#6b6b73]" : "text-brume")}
            style={{ left: `${j.position}%`, width: `${j.largeur}%` }}
          >
            <span className="text-[0.62rem] uppercase text-cendre">{j.lettre}</span>
            <span className={clsx("flex h-5 min-w-5 items-center justify-center", j.cle === aujourdhui && "rounded-full bg-white font-semibold text-black")}>{j.numero}</span>
          </span>
        ))}
      {trait !== null && vue !== "mois" && (
        <span className="absolute bottom-1 z-10 -translate-x-1/2 rounded-full bg-white px-2 py-0.5 text-[0.62rem] font-semibold text-black" style={{ left: `${trait}%` }}>
          Auj.
        </span>
      )}
    </div>
  );
}

/** Lignes des mois et des semaines, week-ends (vue Mois) et trait « aujourd'hui », derrière les barres. */
function Quadrillage({ vue, fenetre: f, trait, className }: PropsEchelle & { className: string }) {
  return (
    <div aria-hidden="true" className={clsx("pointer-events-none", className)}>
      {vue !== "annee" &&
        reperesJours(f, vue === "trimestre").map((j) => (
          <span
            key={j.cle}
            className={clsx("absolute inset-y-0", vue === "mois" && j.semaine > 5 ? "bg-white/[0.025]" : j.semaine === 1 && "border-l border-white/[0.05]")}
            style={{ left: `${j.position}%`, width: `${j.largeur}%` }}
          />
        ))}
      {reperesMois(f)
        .filter((m) => m.position > 0)
        .map((m) => (
          <span key={m.cle} className="absolute inset-y-0 border-l border-white/[0.13]" style={{ left: `${m.position}%` }} />
        ))}
      {trait !== null && <span className="absolute -inset-y-1 w-px bg-white/70 md:inset-y-0" style={{ left: `${trait}%` }} />}
    </div>
  );
}
