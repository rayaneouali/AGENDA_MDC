"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { animate, motion } from "motion/react";
import FullCalendar, { type CalendarRef, type EventDisplayInfo, type EventInput, type EventSourceFuncInfo } from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import listPlugin from "@fullcalendar/react/list";
import interactionPlugin from "@fullcalendar/react/interaction";
import formaPlugin from "@fullcalendar/react/themes/forma";
import frLocale from "@fullcalendar/react/locales/fr";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/forma/theme.css";
import "./calendrier.css";
import { clsx } from "clsx";
import { ChevronLeft, ChevronRight, Eye, EyeOff, Filter, UserRound } from "lucide-react";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { useEditeurTache } from "@/components/taches/EditeurTache";
import { useChangementsTaches } from "@/components/taches/useChangementsTaches";
import { Avatar } from "@/components/ui/Avatar";
import { Rotor } from "@/components/ui/Chargement";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { tachesPeriode, estManquee, type FiltresCalendrier } from "@/lib/domaine/requetes";
import { modifierTache } from "@/lib/domaine/mutations";
import { FUSEAU, jourCourt, versParis } from "@/lib/domaine/dates";
import { nomAffiche, ORIGINES } from "@/lib/domaine/libelles";
import { assignablesDans, estEncadrement, peutCreerDans, peutModifierEntierement, pourquoiNonDeplacable, sectionParDefaut } from "@/lib/domaine/regles";
import { canauxRgb, couleurSection, melangerAvecFond } from "@/lib/domaine/sections";
import type { PersonneResume, Section, Tache } from "@/lib/domaine/types";
import { ApercuTache } from "./ApercuTache";

type Vue = "timeGridDay" | "timeGridWeek" | "dayGridMonth" | "listWeek";

const VUES: { id: Vue; libelle: string }[] = [
  { id: "timeGridDay", libelle: "Jour" },
  { id: "timeGridWeek", libelle: "Semaine" },
  { id: "dayGridMonth", libelle: "Mois" },
  { id: "listWeek", libelle: "Liste" },
];

const CLE_VUE = "agenda:vue";

const REQUETE_MOBILE = "(max-width: 767px)";

function estMobile() {
  return window.matchMedia(REQUETE_MOBILE).matches;
}

function abonnerEcran(rappel: () => void) {
  const mq = window.matchMedia(REQUETE_MOBILE);
  mq.addEventListener("change", rappel);
  return () => mq.removeEventListener("change", rappel);
}

/** Aperçu au survol : seulement avec une souris (pas sur un écran tactile). */
const REQUETE_SURVOL = "(hover: hover) and (pointer: fine)";

function survolPossible() {
  return window.matchMedia(REQUETE_SURVOL).matches;
}

function abonnerSurvol(rappel: () => void) {
  const mq = window.matchMedia(REQUETE_SURVOL);
  mq.addEventListener("change", rappel);
  return () => mq.removeEventListener("change", rappel);
}

function mouvementReduit() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const DOUX = [0.22, 1, 0.36, 1] as const;

/**
 * Déplacement refusé : la tâche revient en glissant de l'endroit où on l'avait
 * lâchée jusqu'à sa place, puis fait « non » de la tête.
 */
function rebondirVersSaPlace(id: string, lachee: DOMRect) {
  if (mouvementReduit()) return;
  // FullCalendar redessine la tâche à sa place d'origine juste après le retour arrière.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`.calendrier .evt-id-${id}`);
      if (!el) return;
      const ici = el.getBoundingClientRect();
      const dx = lachee.left - ici.left;
      const dy = lachee.top - ici.top;
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)`, opacity: 0.75 },
          { transform: "translate(0, 0)", opacity: 1, offset: 0.55 },
          { transform: "translateX(-6px)", offset: 0.68 },
          { transform: "translateX(5px)", offset: 0.8 },
          { transform: "translateX(-3px)", offset: 0.9 },
          { transform: "none" },
        ],
        { duration: 700, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }),
  );
}

/**
 * FullCalendar appelle certaines fonctions (datesSet, loading) pendant son propre
 * rendu : on met la mise à jour d'état en attente jusqu'à ce que le composant soit monté.
 */
function useMiseAJourDifferee() {
  const monte = useRef(false);
  const file = useRef<(() => void)[]>([]);
  useEffect(() => {
    monte.current = true;
    const enAttente = file.current;
    file.current = [];
    enAttente.forEach((f) => f());
    return () => {
      monte.current = false;
    };
  }, []);
  return useCallback((f: () => void) => {
    if (monte.current) queueMicrotask(f);
    else file.current.push(f);
  }, []);
}

/** La dernière vue utilisée, sinon « Liste » sur téléphone et « Semaine » sur ordinateur. */
function vueInitiale(): Vue {
  const memo = window.localStorage.getItem(CLE_VUE);
  if (memo && VUES.some((v) => v.id === memo)) return memo as Vue;
  return estMobile() ? "listWeek" : "timeGridWeek";
}

/** « 7 – 13 décembre 2026 », « mardi 8 décembre 2026 », « décembre 2026 ». */
function titrePeriode(vue: Vue, debut: Date, finExclue: Date, court = false) {
  const d = versParis(debut.toISOString()).startOf("day");
  const f = versParis(finExclue.toISOString()).startOf("day").minus({ days: 1 });
  if (vue === "dayGridMonth") return d.toFormat(court ? "LLL yyyy" : "LLLL yyyy");
  if (vue === "timeGridDay") return d.toFormat(court ? "ccc d LLL" : "cccc d LLLL yyyy");
  if (court) return d.hasSame(f, "month") ? `${d.toFormat("d")} – ${f.toFormat("d LLL")}` : `${d.toFormat("d LLL")} – ${f.toFormat("d LLL")}`;
  if (d.hasSame(f, "month")) return `${d.toFormat("d")} – ${f.toFormat("d LLLL yyyy")}`;
  if (d.hasSame(f, "year")) return `${d.toFormat("d LLL")} – ${f.toFormat("d LLL yyyy")}`;
  return `${d.toFormat("d LLL yyyy")} – ${f.toFormat("d LLL yyyy")}`;
}

/** Le nom et la couleur de la section d'une tâche, affichés dans le calendrier Global. */
type Categorie = { nom: string; teinte: string };

/**
 * Transforme une tâche en évènement FullCalendar.
 * Code visuel : couleur = section (fond teinté + barre à gauche) ; pointillés +
 * icône = créée par un employé ; badge rouge = urgente ; hachures = manquée.
 */
function versEvenement(t: Tache, modifiable: boolean): EventInput {
  const close = t.statut === "terminee" || t.statut === "annulee";
  const couleur = couleurSection(t.section);
  return {
    id: t.id,
    title: t.titre,
    start: t.debut,
    end: t.fin ?? undefined,
    editable: modifiable,
    color: close ? "#1c1c21" : melangerAvecFond(couleur),
    contrastColor: close ? "#8a8a92" : "#ffffff",
    class: clsx(
      "evt",
      `evt-id-${t.id}`,
      t.section && `evt-sec-${t.section.slug}`,
      `evt-${t.origine}`,
      `evt-${t.statut}`,
      t.urgente && !close && "evt-urgente",
      estManquee(t) && "evt-manquee",
    ),
    extendedProps: { tache: t },
  };
}

/** Variables CSS de chaque section (couleur de la barre, des pointillés…), lues en base. */
function stylesSections(sections: Pick<Section, "slug" | "couleur">[]) {
  return sections
    .map((s) => `.calendrier .evt-sec-${s.slug}{--evt-c:${s.couleur};--evt-rgb:${canauxRgb(s.couleur)}}`)
    .join("");
}

const CLE_MASQUEES = "masquer";

type Props = {
  /** Les sections affichées : une seule, ou toutes celles que je vois pour le calendrier Global. */
  sections: Section[];
  /** Calendrier Global : légende cliquable pour afficher / masquer chaque section. */
  global?: boolean;
  /** Sections masquées au chargement (slugs), depuis l'adresse : /global?masquer=bureau. */
  masqueesInitiales?: string[];
};

export function Calendrier({ sections, global = false, masqueesInitiales = [] }: Props) {
  const ctx = useContexte();
  const { notifier } = useNotifications();
  const { creer, ouvrir } = useEditeurTache();
  const refCal = useRef<CalendarRef>(null);

  // Calendrier Global : sections masquées (gardées dans l'adresse pour un rechargement).
  const [masquees, setMasquees] = useState<string[]>(global ? masqueesInitiales : []);
  const basculer = (slug: string) => {
    const suivantes = masquees.includes(slug) ? masquees.filter((m) => m !== slug) : [...masquees, slug];
    setMasquees(suivantes);
    const url = new URL(window.location.href);
    if (suivantes.length) url.searchParams.set(CLE_MASQUEES, suivantes.join(","));
    else url.searchParams.delete(CLE_MASQUEES);
    window.history.replaceState(null, "", url);
  };
  const sectionsVues = useMemo(() => sections.filter((s) => !masquees.includes(s.slug)), [sections, masquees]);
  const cleSections = sectionsVues.map((s) => s.id).join(",");
  const encadrement = sectionsVues.some((s) => estEncadrement(ctx, s.id));
  // Nouvelle tâche depuis un créneau : la section affichée, ou (Global) la première visible où je peux créer.
  const sectionCreation =
    sectionsVues.find((s) => peutCreerDans(ctx, s.id))?.id ?? sectionParDefaut(ctx, sections[0]?.slug ?? null) ?? undefined;

  const categoriesParId = useMemo(
    () => (global ? new Map<string, Categorie>(sections.map((s) => [s.id, { nom: s.nom, teinte: s.couleur }])) : null),
    [global, sections],
  );
  const css = useMemo(() => stylesSections(ctx.sections), [ctx.sections]);

  const [vue, setVue] = useState<Vue>(vueInitiale);
  const [titre, setTitre] = useState("");
  // Sens du dernier changement de période (-1 : vers le passé, 1 : vers le futur), pour animer le titre.
  const [sensPeriode, setSensPeriode] = useState(0);
  const idVues = useId();
  const refGrille = useRef<HTMLDivElement>(null);
  const periodePrecedente = useRef<{ type: string; debut: number } | null>(null);
  // Apparition des tâches en cascade : seulement quand on change de période, de vue,
  // de sections ou de filtres (pas à chaque mise à jour en temps réel).
  const derniereRequete = useRef("");
  const finCascade = useRef(0);
  const rangCascade = useRef(0);
  const [chargement, setChargement] = useState(false);
  const [filtres, setFiltres] = useState<FiltresCalendrier>({ portee: "toutes", assignee: null, masquerTerminees: false });
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const mobile = useSyncExternalStore(abonnerEcran, estMobile, () => false);
  const survol = useSyncExternalStore(abonnerSurvol, survolPossible, () => false);
  const differer = useMiseAJourDifferee();

  // Aperçu au survol, tâche qui vient d'être déplacée (éclair de confirmation).
  const [apercu, setApercu] = useState<{ tache: Tache; ancre: DOMRect } | null>(null);
  const [eclair, setEclair] = useState<string | null>(null);
  const minuterieApercu = useRef(0);
  const minuterieEclair = useRef(0);
  // Les tâches affichées, pour retrouver celle qu'on essaie de faire glisser.
  const tachesAffichees = useRef(new Map<string, Tache>());
  const essai = useRef<{ x: number; y: number; id: string; signale: boolean } | null>(null);

  const cacherApercu = useCallback(() => {
    window.clearTimeout(minuterieApercu.current);
    setApercu(null);
  }, [setApercu]);

  // L'aperçu disparaît dès que la page défile (il ne suivrait plus sa tâche).
  useEffect(() => {
    if (!apercu) return;
    window.addEventListener("scroll", cacherApercu, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", cacherApercu, { capture: true });
  }, [apercu, cacherApercu]);

  useEffect(
    () => () => {
      window.clearTimeout(minuterieApercu.current);
      window.clearTimeout(minuterieEclair.current);
    },
    [],
  );

  const changerVue = (v: Vue) => {
    setVue(v);
    window.localStorage.setItem(CLE_VUE, v);
    refCal.current?.getApi().changeView(v);
  };

  const api = () => refCal.current?.getApi();

  // Source des évènements : les règles RLS ne renvoient que ce que je peux voir.
  const source = useCallback(
    async (info: EventSourceFuncInfo) => {
      if (!cleSections) return [];
      const taches = await tachesPeriode(supabaseNavigateur(), cleSections.split(","), info.start, info.end, filtres, ctx.moi.id);
      tachesAffichees.current = new Map(taches.map((t) => [t.id, t]));
      const requete = `${info.startStr}|${info.endStr}|${cleSections}|${JSON.stringify(filtres)}`;
      if (requete !== derniereRequete.current) {
        derniereRequete.current = requete;
        finCascade.current = performance.now() + 900;
        rangCascade.current = 0;
      }
      return taches.map((t) => versEvenement(t, peutModifierEntierement(ctx, t)));
    },
    [cleSections, filtres, ctx],
  );

  useChangementsTaches(() => api()?.refetchEvents());

  // Personnes assignables dans au moins une des sections affichées (sans doublon).
  const assignables = useMemo(() => {
    const vus = new Map<string, PersonneResume>();
    for (const s of sectionsVues) for (const p of assignablesDans(ctx, s.id)) vus.set(p.id, p);
    return [...vus.values()];
  }, [ctx, sectionsVues]);
  const nbFiltres = (filtres.portee === "mes" ? 1 : 0) + (filtres.assignee ? 1 : 0) + (filtres.masquerTerminees ? 1 : 0);

  async function deplacer(
    info: { el: HTMLElement; event: { id: string; start: Date | null; end: Date | null; extendedProps: Record<string, unknown> }; revert: () => void },
    verbe: string,
  ) {
    const t = info.event.extendedProps.tache as Tache;
    const debut = info.event.start?.toISOString();
    if (!debut) return info.revert();
    const fin = info.event.end ? info.event.end.toISOString() : t.fin ? new Date(new Date(debut).getTime() + (new Date(t.fin).getTime() - new Date(t.debut).getTime())).toISOString() : null;
    const r = await modifierTache(t.id, { debut, fin });
    if (!r.ok) {
      // Refus (règles de la base, réseau…) : la tâche revient à sa place et on dit pourquoi.
      const lachee = info.el.getBoundingClientRect();
      info.revert();
      rebondirVersSaPlace(t.id, lachee);
      notifier(r.erreur, "erreur");
      return;
    }
    window.clearTimeout(minuterieEclair.current);
    setEclair(t.id);
    minuterieEclair.current = window.setTimeout(() => setEclair(null), 1400);
    notifier(`« ${t.titre} » ${verbe} ${jourCourt(debut)} à ${versParis(debut).toFormat("HH'h'mm")}.`, "succes", {
      libelle: "Annuler",
      faire: () => void modifierTache(t.id, { debut: t.debut, fin: t.fin }),
    });
  }

  const contenu = useCallback(
    (arg: EventDisplayInfo) => {
      const t = arg.event.extendedProps.tache as Tache | undefined;
      return (
        <ContenuEvenement arg={arg} moiId={ctx.moi.id} categorie={t ? categoriesParId?.get(t.section_id) : undefined} eclair={!!t && t.id === eclair} />
      );
    },
    [ctx.moi.id, categoriesParId, eclair],
  );

  // Essai de faire glisser une tâche qu'on n'a pas le droit de déplacer (souris) :
  // au lieu de ne rien faire, on explique pourquoi.
  function surPointeurBas(e: React.PointerEvent) {
    essai.current = null;
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>(".evt");
    const id = el && [...el.classList].find((c) => c.startsWith("evt-id-"))?.slice(7);
    const t = id ? tachesAffichees.current.get(id) : undefined;
    if (t && !peutModifierEntierement(ctx, t)) essai.current = { x: e.clientX, y: e.clientY, id: t.id, signale: false };
  }

  function surPointeurBouge(e: React.PointerEvent) {
    const s = essai.current;
    if (!s || s.signale || Math.hypot(e.clientX - s.x, e.clientY - s.y) < 12) return;
    s.signale = true;
    const t = tachesAffichees.current.get(s.id);
    const raison = t && pourquoiNonDeplacable(ctx, t);
    if (raison) {
      cacherApercu();
      notifier(raison, "info");
    }
  }

  const grille = vue.startsWith("timeGrid");
  // Calendrier d'une seule section : ses accents (jour en cours, créneau sélectionné) prennent sa couleur.
  const accent = !global && sections.length === 1 ? sections[0].couleur : null;
  const styleAccent = accent
    ? ({
        "--fc-forma-primary": accent,
        "--fc-forma-primary-over": accent,
        "--fc-forma-primary-down": accent,
        "--fc-forma-highlight": `rgb(${canauxRgb(accent)} / 0.2)`,
      } as React.CSSProperties)
    : undefined;

  return (
    <div className="calendrier" style={styleAccent}>
      {/* Couleurs des sections (lues en base) pour la barre et les pointillés des tâches */}
      <style>{css}</style>

      {/* Calendrier Global : la légende des sections sert aussi de filtre (1 clic = afficher / masquer) */}
      {global && (
        <div className="-mx-1 mb-3 flex flex-wrap items-center gap-1.5 px-1 md:mb-4" role="group" aria-label="Sections affichées">
          {sections.map((s) => {
            const visible = !masquees.includes(s.slug);
            return (
              <motion.button
                key={s.id}
                type="button"
                whileTap={{ scale: 0.94 }}
                aria-pressed={visible}
                onClick={() => basculer(s.slug)}
                title={visible ? `Masquer ${s.nom}` : `Afficher ${s.nom}`}
                className={clsx(
                  "group inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[0.85rem] transition-all duration-300",
                  visible ? "text-white" : "border-white/10 text-cendre hover:border-white/25 hover:text-white",
                )}
                style={visible ? { borderColor: `${s.couleur}99`, background: `${s.couleur}1f` } : undefined}
              >
                <span
                  className="size-2.5 rounded-full transition-all duration-300"
                  style={{ background: visible ? s.couleur : "transparent", boxShadow: `inset 0 0 0 1.5px ${s.couleur}` }}
                />
                {s.nom}
                {visible ? (
                  <Eye className="size-3.5 opacity-50 transition group-hover:opacity-90" aria-hidden="true" />
                ) : (
                  <EyeOff className="size-3.5 opacity-60" aria-hidden="true" />
                )}
              </motion.button>
            );
          })}
          {masquees.length === sections.length && (
            <span className="px-2 text-xs text-cendre">Toutes les sections sont masquées : cliquez sur une section pour l&apos;afficher.</span>
          )}
        </div>
      )}

      {/* Barre d'outils */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => api()?.today()} className="bouton-contour min-h-10 px-4 py-2">
            Aujourd&apos;hui
          </button>
          <div className="flex items-center">
            <button type="button" aria-label="Période précédente" onClick={() => api()?.prev()} className="rounded-full p-2.5 text-brume transition hover:bg-white/5 hover:text-white">
              <ChevronLeft className="size-5" />
            </button>
            <button type="button" aria-label="Période suivante" onClick={() => api()?.next()} className="rounded-full p-2.5 text-brume transition hover:bg-white/5 hover:text-white">
              <ChevronRight className="size-5" />
            </button>
          </div>
          <h2 className="min-w-0 truncate text-lg font-light tracking-[-0.01em] text-white md:text-[1.35rem]" aria-live="polite">
            <motion.span
              key={titre}
              className="inline-block first-letter:uppercase"
              initial={{ opacity: 0, x: sensPeriode * 14 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, ease: DOUX }}
            >
              {titre}
            </motion.span>
          </h2>
          {chargement && <Rotor className="ml-1 size-3.5 text-cendre" />}
        </div>

        <div className="flex items-center gap-2">
          <div role="tablist" aria-label="Affichage" className="flex flex-1 rounded-full border border-white/[0.07] bg-white/[0.03] p-1 md:flex-none">
            {VUES.map((v) => (
              <button
                key={v.id}
                role="tab"
                type="button"
                aria-selected={vue === v.id}
                onClick={() => changerVue(v.id)}
                className={clsx(
                  "relative min-h-9 flex-1 rounded-full px-3.5 text-[0.8rem] font-medium transition-colors duration-300 md:flex-none",
                  vue === v.id ? "text-black" : "text-cendre hover:text-white",
                )}
              >
                {/* La pastille blanche glisse d'une vue à l'autre. */}
                {vue === v.id && (
                  <motion.span
                    layoutId={`vue-active-${idVues}`}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-white"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.5 }}
                  />
                )}
                <span className="relative">{v.libelle}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setFiltresOuverts((o) => !o)}
            aria-expanded={filtresOuverts}
            className={clsx(
              "relative flex size-11 shrink-0 items-center justify-center rounded-full border transition",
              filtresOuverts || nbFiltres ? "border-white/30 bg-white/[0.06] text-white" : "border-white/10 text-cendre hover:text-white",
            )}
            aria-label="Filtres"
          >
            <Filter className="size-4" />
            {nbFiltres > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex size-4.5 items-center justify-center rounded-full bg-iris text-[0.6rem] font-bold text-white">{nbFiltres}</span>
            )}
          </button>
        </div>
      </div>

      {/* Filtres */}
      {filtresOuverts && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[20px] border border-white/[0.07] bg-white/[0.02] p-2 animate-fondu">
          {encadrement && (
            <div className="flex rounded-full bg-white/[0.04] p-1">
              {(["toutes", "mes"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setFiltres((f) => ({ ...f, portee: p }))}
                  className={clsx(
                    "min-h-8 rounded-full px-3.5 text-[0.78rem] transition",
                    filtres.portee === p ? "bg-white/90 font-medium text-black" : "text-cendre hover:text-white",
                  )}
                >
                  {p === "toutes" ? "Toutes les tâches" : "Mes tâches"}
                </button>
              ))}
            </div>
          )}
          {encadrement && (
            <label className="relative">
              <span className="sr-only">Personne assignée</span>
              <select
                value={filtres.assignee ?? ""}
                onChange={(e) => setFiltres((f) => ({ ...f, assignee: e.target.value || null }))}
                className="min-h-10 appearance-none rounded-full border border-white/10 bg-nuit-2 py-2 pl-4 pr-9 text-[0.82rem] text-white focus:border-iris focus:outline-none"
              >
                <option value="">Tout le monde</option>
                <option value="aucun">Non assignées</option>
                {assignables.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id === ctx.moi.id ? "Moi" : nomAffiche(p)}
                  </option>
                ))}
              </select>
              <ChevronRight className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 rotate-90 text-cendre" />
            </label>
          )}
          <button
            type="button"
            onClick={() => setFiltres((f) => ({ ...f, masquerTerminees: !f.masquerTerminees }))}
            aria-pressed={filtres.masquerTerminees}
            className={clsx(
              "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-[0.82rem] transition",
              filtres.masquerTerminees ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-cendre hover:text-white",
            )}
          >
            <EyeOff className="size-3.5" />
            Masquer terminées et annulées
          </button>
          {nbFiltres > 0 && (
            <button type="button" onClick={() => setFiltres({ portee: "toutes", assignee: null, masquerTerminees: false })} className="bouton-fantome text-[0.8rem]">
              Réinitialiser
            </button>
          )}
          {!encadrement && <span className="px-2 text-xs text-cendre">Vous voyez les tâches qui vous sont assignées et celles que vous avez créées.</span>}
        </div>
      )}

      {/* Calendrier */}
      <div
        ref={refGrille}
        className={clsx("mt-4 overflow-hidden rounded-[24px] border border-white/[0.07] bg-nuit-1/80 md:mt-5", grille && "pt-1")}
        onPointerDownCapture={surPointeurBas}
        onPointerMove={surPointeurBouge}
        onPointerUp={() => (essai.current = null)}
        onPointerCancel={() => (essai.current = null)}
      >
        <FullCalendar
            ref={refCal}
            plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin, formaPlugin]}
            locale={frLocale}
            timeZone={FUSEAU}
            colorScheme="dark"
            initialView={vue}
            headerToolbar={false}
            firstDay={1}
            nowIndicator
            allDaySlot={false}
            slotMinTime="00:00:00"
            slotMaxTime="24:00:00"
            scrollTime="06:00:00"
            slotDuration="00:30:00"
            slotHeaderFormat={{ hour: "2-digit", minute: "2-digit" }}
            eventTimeFormat={{ hour: "2-digit", minute: "2-digit" }}
            height={grille ? (mobile ? "calc(100dvh - 300px)" : "max(560px, calc(100dvh - 330px))") : "auto"}
            expandRows
            dayMaxEvents={3}
            moreLinkText={(n: number) => `+ ${n} autre${n > 1 ? "s" : ""}`}
            noEventsText="Aucune tâche sur cette période."
            navLinks
            editable
            eventDurationEditable
            selectable
            selectMirror
            longPressDelay={350}
            eventLongPressDelay={350}
            selectLongPressDelay={500}
            events={source}
            eventContent={contenu}
            listDayClass="jour-liste"
            listDayHeaderClass="entete-jour-liste"
            listDayFormat={mobile ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "long" }}
            listDayAltFormat={mobile ? false : { day: "numeric", month: "long", year: "numeric" }}
            loading={(l) => differer(() => setChargement(l))}
            datesSet={(info) => {
              cacherApercu();
              const type = info.view.type as Vue;
              const t = titrePeriode(type, info.view.currentStart, info.view.currentEnd, estMobile());
              // Période suivante : la grille arrive par la droite ; précédente : par la gauche ;
              // autre vue : simple fondu.
              const avant = periodePrecedente.current;
              const debut = info.view.currentStart.getTime();
              const sens = avant && avant.type === type && avant.debut !== debut ? (debut > avant.debut ? 1 : -1) : 0;
              periodePrecedente.current = { type, debut };
              if (avant && refGrille.current && !mouvementReduit()) {
                animate(
                  refGrille.current,
                  sens ? { opacity: [0.4, 1], x: [sens * 22, 0] } : { opacity: [0.35, 1], scale: [0.992, 1] },
                  { duration: 0.38, ease: DOUX },
                );
              }
              differer(() => {
                setTitre(t);
                setSensPeriode(sens);
                setVue(type);
              });
            }}
            eventDidMount={(info) => {
              // Cascade : chaque tâche apparaît un instant après la précédente.
              if (info.isMirror || performance.now() > finCascade.current || mouvementReduit()) return;
              const rang = rangCascade.current++;
              animate(info.el, { opacity: [0, 1], y: [8, 0] }, { duration: 0.4, delay: Math.min(rang, 16) * 0.028, ease: DOUX });
            }}
            eventClick={(info) => {
              info.jsEvent.preventDefault();
              cacherApercu();
              ouvrir(info.event.extendedProps.tache as Tache);
            }}
            eventMouseEnter={(info) => {
              const tache = info.event.extendedProps.tache as Tache | undefined;
              if (!survol || !tache || info.view.type.startsWith("list")) return;
              window.clearTimeout(minuterieApercu.current);
              const el = info.el;
              // Petit délai : pas d'aperçu qui clignote quand la souris ne fait que passer.
              minuterieApercu.current = window.setTimeout(() => setApercu({ tache, ancre: el.getBoundingClientRect() }), 280);
            }}
            eventMouseLeave={cacherApercu}
            eventDragStart={cacherApercu}
            eventResizeStart={cacherApercu}
            select={(info) => {
              cacherApercu();
              api()?.unselect();
              const debut = info.start.toISOString();
              const duree = info.end.getTime() - info.start.getTime();
              if (info.allDay) {
                // Clic sur un jour (vue Mois) : on propose 8 h ce jour-là.
                const jour = versParis(info.startStr.slice(0, 10)).set({ hour: 8 });
                creer({ sectionId: sectionCreation, debut: jour.toUTC().toISO()! });
              } else {
                creer({ sectionId: sectionCreation, debut, fin: duree > 30 * 60_000 ? info.end.toISOString() : null });
              }
            }}
            eventDrop={(info) => deplacer(info, "déplacée au")}
            eventResize={(info) => deplacer(info, "se termine désormais le")}
          />
      </div>

      {apercu && (
        <ApercuTache tache={apercu.tache} ancre={apercu.ancre} moiId={ctx.moi.id} deplacable={peutModifierEntierement(ctx, apercu.tache)} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Rendu d'une tâche dans le calendrier                                */
/* ------------------------------------------------------------------ */

function ContenuEvenement({ arg, moiId, categorie, eclair = false }: { arg: EventDisplayInfo; moiId: string; categorie?: Categorie; eclair?: boolean }) {
  const t = arg.event.extendedProps.tache as Tache | undefined;
  // Aperçu pendant une sélection de créneau : pas encore de tâche derrière.
  if (!t) {
    return <span className="block px-2 py-1 text-[0.72rem] font-medium tabular-nums">{arg.timeText || "Nouvelle tâche"}</span>;
  }
  const liste = arg.view.type.startsWith("list");
  const mois = arg.view.type === "dayGridMonth";
  const close = t.statut === "terminee" || t.statut === "annulee";
  const urgente = t.urgente && !close;
  const manquee = estManquee(t);
  const employe = t.origine === "employe";
  // Pendant un glisser-déposer : la copie qui suit le pointeur, et la place d'origine.
  const etat = clsx(arg.isMirror && "evt-miroir", arg.isDragging && !arg.isMirror && "evt-glisse", eclair && "evt-eclair");

  if (liste) {
    return (
      <span className="evt-liste flex min-w-0 items-center gap-3">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: close ? "#4a4a52" : couleurSection(t.section) }} aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {(urgente || manquee || categorie || employe) && (
            <span className="flex min-w-0 items-center gap-1.5">
              {urgente && <span className="evt-badge-urgent">Urgent</span>}
              {manquee && <span className="evt-badge-manquee">Manquée</span>}
              {categorie && <BadgeCategorie categorie={categorie} />}
              {employe && <IconeEmploye />}
            </span>
          )}
          <span className={clsx("truncate text-[0.95rem]", close && "text-cendre line-through")}>{t.titre}</span>
          {(t.client || t.vehicule || t.adresse) && (
            <span className="truncate text-xs text-cendre">{[t.client, t.vehicule, t.adresse].filter(Boolean).join(" · ")}</span>
          )}
        </span>
        <span className="hidden shrink-0 items-center gap-2 text-xs text-cendre sm:flex">
          {t.assignee ? (t.assignee.id === moiId ? "Moi" : nomAffiche(t.assignee)) : "Non assignée"}
        </span>
        <Avatar personne={t.assignee} taille="xs" />
      </span>
    );
  }

  if (mois) {
    return (
      <span className={clsx("evt-mois flex min-w-0 items-center gap-1.5 px-1.5", close && "line-through opacity-70", etat)}>
        {urgente && <span className="evt-badge-urgent evt-badge-mini">Urgent</span>}
        {employe && <IconeEmploye />}
        <span className="evt-heure shrink-0 tabular-nums opacity-80">{arg.timeText}</span>
        <span className="truncate font-medium">{t.titre}</span>
      </span>
    );
  }

  // Vues Jour / Semaine
  return (
    <span className={clsx("evt-bloc flex h-full min-w-0 flex-col overflow-hidden px-2 py-1", arg.isShort && "flex-row items-center gap-1.5", etat)}>
      <span className="flex min-w-0 items-center gap-1.5">
        {urgente && <span className="evt-badge-urgent">Urgent</span>}
        {manquee && !urgente && <span className="evt-badge-manquee">Manquée</span>}
        {employe && <IconeEmploye />}
        <span className="evt-heure shrink-0 text-[0.7rem] tabular-nums opacity-80">{arg.timeText}</span>
      </span>
      <span className={clsx("min-w-0 font-medium leading-tight", arg.isShort ? "truncate" : "line-clamp-3", close && "line-through")}>{t.titre}</span>
      {!arg.isShort && (categorie || t.client || t.vehicule) && (
        <span className="truncate text-[0.7rem]">
          {categorie && <span className="font-semibold">{categorie.nom}</span>}
          {categorie && (t.client || t.vehicule) && <span className="opacity-75"> · </span>}
          <span className="opacity-75">{[t.client, t.vehicule].filter(Boolean).join(" · ")}</span>
        </span>
      )}
      {!arg.isShort && t.assignee && (
        <span className="mt-auto flex items-center gap-1 pt-1 text-[0.68rem] opacity-80">
          <Avatar personne={t.assignee} taille="xs" className="ring-1 ring-black/20" />
          <span className="truncate">{t.assignee.id === moiId ? "Moi" : nomAffiche(t.assignee)}</span>
        </span>
      )}
    </span>
  );
}

/** L'icône « créée par un employé » dans une tâche (la bordure en pointillés est posée par le CSS). */
function IconeEmploye() {
  return (
    <span className="evt-icone-employe" title={ORIGINES.employe.legende} aria-label={ORIGINES.employe.legende} role="img">
      <UserRound className="size-2.5" strokeWidth={2.6} aria-hidden="true" />
    </span>
  );
}

function BadgeCategorie({ categorie }: { categorie: Categorie }) {
  return (
    <span className="evt-categorie" title={categorie.nom}>
      <i style={{ background: categorie.teinte }} aria-hidden="true" />
      {categorie.nom}
    </span>
  );
}
