"use client";

import { createContext, use, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { CalendarClock, Car, Check, ExternalLink, HardHat, MapPin, Navigation, NotebookPen, Trash2, UserRound, X, Zap } from "lucide-react";
import { aChefEquipe } from "@/lib/domaine/chef-equipe";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { Avatar } from "@/components/ui/Avatar";
import { Rotor } from "@/components/ui/Chargement";
import { EnTetePanneau, Panneau } from "@/components/ui/Panneau";
import { BadgeManquee, BadgeUrgent, MarqueurEmploye, PastilleStatut } from "./Marqueurs";
import { SelecteurStatut } from "./SelecteurStatut";
import { changerStatut, creerTache, modifierTache, supprimerTache } from "@/lib/domaine/mutations";
import { estManquee } from "@/lib/domaine/requetes";
import { depuisChamps, heure, jourLong, jourRelatif, maintenant, plageHoraire, relatif, versChamps, versParis } from "@/lib/domaine/dates";
import { libelleStatut, nomAffiche, ORIGINES, ROLES } from "@/lib/domaine/libelles";
import {
  assignablesDans,
  estEncadrement,
  sectionParDefaut,
  sectionsCreables,
  sectionsEncadrees,
  peutChangerStatut,
  peutModifierEntierement,
  peutSupprimer,
} from "@/lib/domaine/regles";
import type { Contexte, SaisieTache, Statut, Tache } from "@/lib/domaine/types";

/* ------------------------------------------------------------------ */
/* API publique : creer() / ouvrir()                                   */
/* ------------------------------------------------------------------ */

type OptionsCreation = { sectionId?: string; debut?: string; fin?: string | null };
type Ouverture = { mode: "creation"; options: OptionsCreation; cle: number } | { mode: "edition"; tache: Tache; cle: number };

type Api = {
  creer: (options?: OptionsCreation) => void;
  ouvrir: (tache: Tache) => void;
};

const ContexteEditeur = createContext<Api | null>(null);

export function useEditeurTache() {
  const api = use(ContexteEditeur);
  if (!api) throw new Error("useEditeurTache doit être utilisé dans <FournisseurEditeurTache>.");
  return api;
}

export function FournisseurEditeurTache({ children }: { children: React.ReactNode }) {
  const [ouverture, setOuverture] = useState<Ouverture | null>(null);
  const compteur = useRef(0);

  const api = useMemo<Api>(
    () => ({
      creer: (options = {}) => setOuverture({ mode: "creation", options, cle: ++compteur.current }),
      ouvrir: (tache) => setOuverture({ mode: "edition", tache, cle: ++compteur.current }),
    }),
    [],
  );

  return (
    <ContexteEditeur value={api}>
      {children}
      {ouverture && <PanneauTache key={ouverture.cle} ouverture={ouverture} fermer={() => setOuverture(null)} />}
    </ContexteEditeur>
  );
}

/* ------------------------------------------------------------------ */
/* Panneau (tiroir à droite sur ordinateur, feuille en bas sur mobile) */
/* ------------------------------------------------------------------ */

function PanneauTache({ ouverture, fermer }: { ouverture: Ouverture; fermer: () => void }) {
  const ctx = useContexte();
  const [tache, setTache] = useState<Tache | null>(ouverture.mode === "edition" ? ouverture.tache : null);
  const complet = tache === null || peutModifierEntierement(ctx, tache);

  return (
    <Panneau fermer={fermer} focusPanneau={ouverture.mode === "edition"}>
      {({ fermer: demanderFermeture, marquerSale }) =>
        complet ? (
          <Formulaire ouverture={ouverture} tache={tache} ctx={ctx} fermer={demanderFermeture} marquerSale={marquerSale} />
        ) : (
          <Lecture tache={tache!} ctx={ctx} fermer={demanderFermeture} surChangement={setTache} />
        )
      }
    </Panneau>
  );
}

/* ------------------------------------------------------------------ */
/* Formulaire complet (création ou modification)                       */
/* ------------------------------------------------------------------ */

type Valeurs = {
  sectionId: string;
  titre: string;
  date: string;
  heureDebut: string;
  avecFin: boolean;
  dateFin: string;
  heureFin: string;
  vehicule: string;
  client: string;
  adresse: string;
  chefEquipe: string;
  observations: string;
  statut: Statut;
  urgente: boolean;
  assigneeId: string;
};

function prochainCreneau() {
  const m = maintenant();
  const arrondi = m.minute < 30 ? m.set({ minute: 30 }) : m.plus({ hours: 1 }).set({ minute: 0 });
  return arrondi.set({ second: 0, millisecond: 0 });
}

function valeursInitiales(ouverture: Ouverture, ctx: Contexte, sectionCourante: string | null): Valeurs {
  if (ouverture.mode === "edition") {
    const t = ouverture.tache;
    const d = versChamps(t.debut);
    const f = t.fin ? versChamps(t.fin) : { date: d.date, heure: versParis(t.debut).plus({ hours: 1 }).toFormat("HH:mm") };
    return {
      sectionId: t.section_id,
      titre: t.titre,
      date: d.date,
      heureDebut: d.heure,
      avecFin: t.fin !== null,
      dateFin: f.date,
      heureFin: f.heure,
      vehicule: t.vehicule ?? "",
      client: t.client ?? "",
      adresse: t.adresse ?? "",
      chefEquipe: t.chef_equipe ?? "",
      observations: t.observations ?? "",
      statut: t.statut,
      urgente: t.urgente,
      assigneeId: t.assignee_id ?? "",
    };
  }

  const creables = sectionsCreables(ctx);
  const sectionId =
    [ouverture.options.sectionId, sectionCourante].find((id) => id && creables.some((s) => s.id === id)) ?? creables[0]?.id ?? "";
  const debut = ouverture.options.debut ? versParis(ouverture.options.debut) : prochainCreneau();
  const fin = ouverture.options.fin ? versParis(ouverture.options.fin) : null;
  const finParDefaut = fin ?? debut.plus({ hours: 1 });
  return {
    sectionId,
    titre: "",
    date: debut.toFormat("yyyy-LL-dd"),
    heureDebut: debut.toFormat("HH:mm"),
    avecFin: fin !== null,
    dateFin: finParDefaut.toFormat("yyyy-LL-dd"),
    heureFin: finParDefaut.toFormat("HH:mm"),
    vehicule: "",
    client: "",
    adresse: "",
    chefEquipe: "",
    observations: "",
    statut: "a_faire",
    urgente: false,
    // Un employé crée d'abord pour lui-même ; l'encadrement choisit.
    assigneeId: sectionId && !estEncadrement(ctx, sectionId) ? ctx.moi.id : "",
  };
}

function Formulaire({
  ouverture,
  tache,
  ctx,
  fermer,
  marquerSale,
}: {
  ouverture: Ouverture;
  tache: Tache | null;
  ctx: Contexte;
  fermer: (forcer?: boolean) => void;
  marquerSale: (sale: boolean) => void;
}) {
  const { notifier } = useNotifications();
  const chemin = usePathname();
  // Section proposée : celle du calendrier ouvert (/section/<slug>), sinon la première où je peux créer.
  const sectionCourante = useMemo(() => sectionParDefaut(ctx, chemin.match(/^\/section\/([^/]+)/)?.[1] ?? null), [chemin, ctx]);

  const initiales = useMemo(() => valeursInitiales(ouverture, ctx, sectionCourante), [ouverture, ctx, sectionCourante]);
  const [v, setV] = useState<Valeurs>(initiales);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [confirmerSuppression, setConfirmerSuppression] = useState(false);
  const refTitre = useRef<HTMLTextAreaElement>(null);

  const creation = ouverture.mode === "creation";

  useEffect(() => {
    marquerSale(JSON.stringify(v) !== JSON.stringify(initiales));
  }, [v, initiales, marquerSale]);

  useEffect(() => {
    if (creation) window.setTimeout(() => refTitre.current?.focus(), 60);
  }, [creation]);

  const maj = <K extends keyof Valeurs>(cle: K, valeur: Valeurs[K]) => {
    setErreur(null);
    setV((p) => ({ ...p, [cle]: valeur }));
  };

  // Sections proposées : à la création, celles où je peux créer ; en modification,
  // l'encadrement peut déplacer une tâche vers une autre section qu'il encadre.
  const sectionsProposees = creation
    ? sectionsCreables(ctx)
    : estEncadrement(ctx, v.sectionId) || estEncadrement(ctx, initiales.sectionId)
      ? sectionsEncadrees(ctx)
      : ctx.sections.filter((s) => s.id === v.sectionId);

  const assignables = v.sectionId ? assignablesDans(ctx, v.sectionId) : [];
  const encadrement = v.sectionId ? estEncadrement(ctx, v.sectionId) : false;

  const changerSection = (id: string) => {
    setErreur(null);
    setV((p) => {
      const dispo = assignablesDans(ctx, id).some((x) => x.id === p.assigneeId);
      return { ...p, sectionId: id, assigneeId: dispo ? p.assigneeId : estEncadrement(ctx, id) ? "" : ctx.moi.id };
    });
  };

  const changerDate = (date: string) => {
    setErreur(null);
    setV((p) => ({ ...p, date, dateFin: !p.dateFin || p.dateFin < date || p.dateFin === p.date ? date : p.dateFin }));
  };

  async function enregistrer(e?: React.FormEvent) {
    e?.preventDefault();
    if (envoi) return;
    const titre = v.titre.trim();
    if (!titre) {
      setErreur("Donnez un titre à la tâche.");
      refTitre.current?.focus();
      return;
    }
    if (!v.sectionId) return setErreur("Choisissez une section.");
    const debut = depuisChamps(v.date, v.heureDebut);
    if (!debut) return setErreur("La date ou l'heure de début n'est pas valide.");
    let fin: string | null = null;
    if (v.avecFin) {
      fin = depuisChamps(v.dateFin || v.date, v.heureFin);
      if (!fin) return setErreur("La date ou l'heure de fin n'est pas valide.");
      if (new Date(fin) < new Date(debut)) return setErreur("La fin doit être après le début.");
    }

    const saisie: SaisieTache = {
      section_id: v.sectionId,
      titre,
      debut,
      fin,
      vehicule: v.vehicule.trim() || null,
      client: v.client.trim() || null,
      adresse: v.adresse.trim() || null,
      // Seulement dans Opérationnel : ailleurs (ou si la tâche change de section), la case est vidée.
      observations: v.observations.trim() || null,
      chef_equipe: aChefEquipe(ctx.sections.find((s) => s.id === v.sectionId)) ? v.chefEquipe.trim() || null : null,
      statut: v.statut,
      urgente: v.urgente,
      assignee_id: v.assigneeId || null,
    };

    setEnvoi(true);
    const resultat = creation ? await creerTache(saisie) : await modifierTache(tache!.id, saisie);
    setEnvoi(false);
    if (!resultat.ok) return setErreur(resultat.erreur);
    marquerSale(false);
    notifier(creation ? "Tâche ajoutée à l'agenda." : "Modifications enregistrées.");
    fermer(true);
  }

  async function supprimer() {
    if (!tache) return;
    setEnvoi(true);
    const r = await supprimerTache(tache.id);
    setEnvoi(false);
    if (!r.ok) return setErreur(r.erreur);
    marquerSale(false);
    notifier("Tâche supprimée.");
    fermer(true);
  }

  const sectionChoisie = ctx.sections.find((s) => s.id === v.sectionId);
  const nomSection = sectionChoisie?.nom ?? "";
  const manquee = tache ? estManquee({ debut: tache.debut, statut: v.statut }) : false;

  return (
    <form
      onSubmit={enregistrer}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) enregistrer();
      }}
      className="flex min-h-0 flex-1 flex-col"
      noValidate
    >
      <EnTetePanneau
        surtitre={creation ? `Nouvelle tâche${nomSection ? ` · ${nomSection}` : ""}` : nomSection}
        teinte={sectionChoisie?.couleur}
        fermer={() => fermer()}
      >
        {v.urgente && <BadgeUrgent />}
        {manquee && <BadgeManquee />}
      </EnTetePanneau>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 md:px-8">
        {/* Titre */}
        <label className="sr-only" htmlFor="titre-tache">
          Titre
        </label>
        <textarea
          id="titre-tache"
          ref={refTitre}
          rows={1}
          value={v.titre}
          maxLength={200}
          onChange={(e) => maj("titre", e.target.value.replace(/\n/g, " "))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) e.preventDefault();
          }}
          placeholder="Que faut-il faire ?"
          className="field-sizing-content mt-1 w-full resize-none bg-transparent text-[clamp(1.75rem,4.2vw,2.4rem)] font-light leading-[1.1] tracking-[-0.02em] text-white placeholder:text-[#4a4a52] focus:outline-none"
        />

        {/* Section */}
        {sectionsProposees.length > 1 && (
          <Rubrique libelle="Section">
            <div className="flex flex-wrap gap-2">
              {sectionsProposees.map((s) => {
                const actif = s.id === v.sectionId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => changerSection(s.id)}
                    aria-pressed={actif}
                    className={clsx(
                      "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm transition-all duration-300",
                      actif ? "text-white" : "border-white/10 text-brume hover:border-white/25 hover:text-white",
                    )}
                    style={actif ? { borderColor: s.couleur, background: `${s.couleur}2e` } : undefined}
                  >
                    <span className="size-2 rounded-full" style={{ background: s.couleur }} />
                    {s.nom}
                  </button>
                );
              })}
            </div>
          </Rubrique>
        )}

        {/* Quand */}
        <Rubrique libelle="Quand" icone={<CalendarClock className="size-3.5" />}>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <input type="date" required aria-label="Date de début" value={v.date} onChange={(e) => changerDate(e.target.value)} className="champ" />
            <input
              type="time"
              required
              aria-label="Heure de début"
              value={v.heureDebut}
              onChange={(e) => maj("heureDebut", e.target.value)}
              className="champ w-[8.75rem] tabular-nums"
            />
          </div>
          {v.avecFin ? (
            <div className="mt-2 flex items-center gap-2 animate-fondu">
              <span className="w-6 shrink-0 text-center text-cendre">→</span>
              <div className="grid flex-1 grid-cols-[1fr_auto] gap-2">
                <input
                  type="date"
                  aria-label="Date de fin"
                  value={v.dateFin}
                  min={v.date}
                  onChange={(e) => maj("dateFin", e.target.value)}
                  className="champ"
                />
                <input
                  type="time"
                  aria-label="Heure de fin"
                  value={v.heureFin}
                  onChange={(e) => maj("heureFin", e.target.value)}
                  className="champ w-[8.75rem] tabular-nums"
                />
              </div>
              <button type="button" onClick={() => maj("avecFin", false)} aria-label="Retirer la fin" className="rounded-full p-2 text-cendre hover:bg-white/5 hover:text-white">
                <X className="size-4" />
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => maj("avecFin", true)} className="bouton-fantome -ml-3 mt-1">
              + Ajouter une heure de fin
            </button>
          )}
        </Rubrique>

        {/* Urgence */}
        <button
          type="button"
          role="switch"
          aria-checked={v.urgente}
          onClick={() => maj("urgente", !v.urgente)}
          className={clsx(
            "mt-6 flex w-full items-center gap-4 rounded-[18px] border px-4 py-3.5 text-left transition-all duration-300",
            v.urgente ? "border-corail/60 bg-corail/10" : "border-white/[0.07] bg-white/[0.02] hover:border-white/15",
          )}
        >
          <span
            className={clsx(
              "flex size-9 shrink-0 items-center justify-center rounded-full transition-colors",
              v.urgente ? "bg-corail text-white" : "bg-white/5 text-cendre",
            )}
          >
            <Zap className="size-4" fill={v.urgente ? "currentColor" : "none"} />
          </span>
          <span className="flex-1">
            <span className="block text-[0.95rem] font-normal text-white">Tâche urgente</span>
            <span className="block text-xs text-cendre">Affichée en tête de l&apos;accueil avec le badge URGENT, et rappel 24 h puis 1 h avant à la personne assignée (notification, ou SMS en secours).</span>
          </span>
          <span className={clsx("relative h-6 w-11 shrink-0 rounded-full transition-colors duration-300", v.urgente ? "bg-corail" : "bg-white/15")}>
            <span
              className={clsx(
                "absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform duration-300 ease-[var(--ease-ressort)]",
                v.urgente ? "translate-x-[22px]" : "translate-x-0.5",
              )}
            />
          </span>
        </button>

        {/* Statut */}
        <Rubrique libelle="Statut">
          <SelecteurStatut valeur={v.statut} onChange={(s) => maj("statut", s)} />
        </Rubrique>

        {/* Assignation */}
        <Rubrique libelle="Assignée à" icone={<UserRound className="size-3.5" />}>
          <div className="flex flex-wrap gap-2">
            <PastillePersonne actif={v.assigneeId === ""} onClick={() => maj("assigneeId", "")} personne={null} libelle="Personne" />
            {assignables.map((p) => {
              const acces = ctx.acces.find((a) => a.profil_id === p.id && a.section_id === v.sectionId);
              return (
                <PastillePersonne
                  key={p.id}
                  actif={v.assigneeId === p.id}
                  onClick={() => maj("assigneeId", p.id)}
                  personne={p}
                  libelle={p.id === ctx.moi.id ? "Moi" : nomAffiche(p)}
                  detail={encadrement && acces ? ROLES[acces.role] : undefined}
                />
              );
            })}
          </div>
          {!encadrement && (
            <p className="mt-2 text-xs text-cendre">Vous pouvez créer des tâches pour vous-même. Votre responsable peut les réassigner.</p>
          )}
        </Rubrique>

        {/* Détails */}
        <Rubrique libelle="Détails">
          <div className="grid gap-2 sm:grid-cols-2">
            <ChampIcone icone={<Car className="size-4" />} libelle="Véhicule" valeur={v.vehicule} onChange={(x) => maj("vehicule", x)} placeholder="Véhicule (ex. Camion 2)" />
            <ChampIcone icone={<UserRound className="size-4" />} libelle="Client" valeur={v.client} onChange={(x) => maj("client", x)} placeholder="Client" />
          </div>
          {aChefEquipe(sectionChoisie) && (
            <div className="mt-2">
              <ChampIcone icone={<HardHat className="size-4" />} libelle="Chef d'équipe" valeur={v.chefEquipe} onChange={(x) => maj("chefEquipe", x)} placeholder="Chef d'équipe" />
            </div>
          )}
          <div className="mt-2">
            <ChampIcone icone={<MapPin className="size-4" />} libelle="Adresse" valeur={v.adresse} onChange={(x) => maj("adresse", x)} placeholder="Adresse" />
            {v.adresse.trim() && <LienItineraire adresse={v.adresse} className="mt-2" />}
          </div>
          <label className="relative mt-2 block">
            <span className="sr-only">Observations</span>
            <span className="pointer-events-none absolute left-4 top-[1.05rem] text-cendre">
              <NotebookPen className="size-4" />
            </span>
            <textarea
              value={v.observations}
              onChange={(e) => maj("observations", e.target.value)}
              placeholder="Observations"
              maxLength={2000}
              rows={4}
              className="champ min-h-28 resize-y py-3.5 pl-11 leading-relaxed"
            />
          </label>
        </Rubrique>

        {tache && <MetaTache tache={tache} />}

        {/* Suppression */}
        {tache && peutSupprimer(ctx, tache) && (
          <div className="mt-8 border-t border-white/[0.06] pt-5">
            {confirmerSuppression ? (
              <div className="flex flex-wrap items-center gap-3 animate-fondu">
                <span className="text-sm text-brume">Supprimer définitivement cette tâche ?</span>
                <button type="button" onClick={supprimer} disabled={envoi} className="bouton-contour border-corail/60 text-[#ff8f9a] hover:bg-corail/10">
                  Oui, supprimer
                </button>
                <button type="button" onClick={() => setConfirmerSuppression(false)} className="bouton-fantome">
                  Non
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmerSuppression(true)} className="bouton-fantome -ml-3 text-[#ff8f9a] hover:text-[#ffb3ba]">
                <Trash2 className="size-4" />
                Supprimer la tâche
              </button>
            )}
          </div>
        )}
      </div>

      {/* Pied fixe */}
      <div className="border-t border-white/[0.06] bg-nuit-1/95 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur md:px-8 md:pb-6 md:pt-4">
        {erreur && (
          <p role="alert" className="mb-3 rounded-2xl border border-corail/30 bg-corail/10 px-4 py-2.5 text-sm text-[#ffb3ba] animate-fondu">
            {erreur}
          </p>
        )}
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => fermer()} className="bouton-contour flex-1 md:flex-none">
            Annuler
          </button>
          <button type="submit" disabled={envoi} className="bouton-principal flex-[2] md:ml-auto md:flex-none md:px-8">
            {envoi && <Rotor />}
            {creation ? "Ajouter la tâche" : "Enregistrer"}
          </button>
        </div>
        <p className="mt-2 hidden text-right text-[0.7rem] text-[#5f5f66] md:block">Ctrl + Entrée pour enregistrer</p>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Vue en lecture (employé sur une tâche assignée par quelqu'un d'autre) */
/* ------------------------------------------------------------------ */

function Lecture({
  tache,
  ctx,
  fermer,
  surChangement,
}: {
  tache: Tache;
  ctx: Contexte;
  fermer: () => void;
  surChangement: (t: Tache) => void;
}) {
  const [envoi, setEnvoi] = useState<Statut | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [confirme, setConfirme] = useState<string | null>(null);
  const statutModifiable = peutChangerStatut(ctx, tache);
  const sectionTache = ctx.sections.find((s) => s.id === tache.section_id);
  const manquee = estManquee(tache);

  async function choisir(s: Statut) {
    setEnvoi(s);
    setErreur(null);
    setConfirme(null);
    const precedent = tache.statut;
    surChangement({ ...tache, statut: s });
    const r = await changerStatut(tache.id, s);
    setEnvoi(null);
    if (!r.ok) {
      surChangement({ ...tache, statut: precedent });
      setErreur(r.erreur);
      return;
    }
    surChangement(r.valeur);
    // Le panneau est modal : la confirmation s'affiche dans le panneau, pas en notification.
    setConfirme(`Enregistré : ${libelleStatut(s)}.`);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EnTetePanneau
        surtitre={sectionTache?.nom ?? tache.section?.nom ?? ""}
        teinte={sectionTache?.couleur ?? tache.section?.couleur}
        fermer={fermer}
      >
        {tache.urgente && <BadgeUrgent />}
        {manquee && <BadgeManquee />}
      </EnTetePanneau>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 md:px-8">
        <h2
          className={clsx(
            "mt-1 text-[clamp(1.75rem,4.2vw,2.4rem)] font-light leading-[1.1] tracking-[-0.02em]",
            (tache.statut === "terminee" || tache.statut === "annulee") && "text-cendre line-through decoration-1",
          )}
        >
          {tache.titre}
        </h2>

        <div className="mt-5 flex items-center gap-3 text-lg font-light text-white">
          <CalendarClock className="size-5 text-cendre" />
          <span>
            <span className="first-letter:uppercase">{jourRelatif(tache.debut)}</span>
            <span className="text-cendre"> · </span>
            <span className="tabular-nums">{plageHoraire(tache.debut, tache.fin)}</span>
          </span>
        </div>
        <p className="ml-8 text-sm text-cendre">{jourLong(tache.debut)}</p>

        <Rubrique libelle={statutModifiable ? "Où en êtes-vous ?" : "Statut"}>
          {statutModifiable ? (
            <SelecteurStatut valeur={tache.statut} onChange={choisir} disabled={envoi !== null} />
          ) : (
            <PastilleStatut statut={tache.statut} className="text-base" />
          )}
          {erreur && (
            <p role="alert" className="mt-3 text-sm text-[#ffb3ba]">
              {erreur}
            </p>
          )}
          {confirme && (
            <p role="status" key={confirme} className="mt-3 flex items-center gap-2 text-sm text-menthe animate-fondu">
              <Check className="size-4" />
              {confirme}
            </p>
          )}
        </Rubrique>

        {(tache.vehicule || tache.client || tache.adresse || tache.chef_equipe || tache.observations) && (
          <Rubrique libelle="Détails">
            <dl className="divide-y divide-white/[0.06] rounded-[18px] border border-white/[0.07] bg-white/[0.02]">
              {tache.vehicule && <LigneDetail icone={<Car className="size-4" />} libelle="Véhicule" valeur={tache.vehicule} />}
              {tache.client && <LigneDetail icone={<UserRound className="size-4" />} libelle="Client" valeur={tache.client} />}
              {tache.chef_equipe && <LigneDetail icone={<HardHat className="size-4" />} libelle="Chef d'équipe" valeur={tache.chef_equipe} />}
              {tache.adresse && (
                <LigneDetail icone={<MapPin className="size-4" />} libelle="Adresse" valeur={tache.adresse}>
                  <LienItineraire adresse={tache.adresse} className="mt-2" />
                </LigneDetail>
              )}
              {tache.observations && (
                <LigneDetail icone={<NotebookPen className="size-4" />} libelle="Observations" valeur={tache.observations} multiligne />
              )}
            </dl>
          </Rubrique>
        )}

        <Rubrique libelle="Assignée à">
          <div className="flex items-center gap-3">
            <Avatar personne={tache.assignee} />
            <span className="text-[0.95rem]">{tache.assignee ? (tache.assignee.id === ctx.moi.id ? "Vous" : nomAffiche(tache.assignee)) : "Personne"}</span>
          </div>
        </Rubrique>

        <MetaTache tache={tache} />

        {!statutModifiable && (
          <p className="mt-6 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-sm text-cendre">
            Cette tâche est assignée à quelqu&apos;un d&apos;autre : vous pouvez la consulter, pas la modifier.
          </p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Petits éléments                                                     */
/* ------------------------------------------------------------------ */

export function Rubrique({ libelle, icone, children }: { libelle: string; icone?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="etiquette mb-2.5 flex items-center gap-1.5 text-[0.68rem] text-cendre">
        {icone}
        {libelle}
      </h3>
      {children}
    </section>
  );
}

export function ChampIcone({
  icone,
  libelle,
  valeur,
  onChange,
  placeholder,
}: {
  icone: React.ReactNode;
  libelle: string;
  valeur: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="relative block">
      <span className="sr-only">{libelle}</span>
      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-cendre">{icone}</span>
      <input value={valeur} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={300} className="champ pl-11" />
    </label>
  );
}

function PastillePersonne({
  actif,
  onClick,
  personne,
  libelle,
  detail,
}: {
  actif: boolean;
  onClick: () => void;
  personne: { id: string; nom: string | null; email: string } | null;
  libelle: string;
  detail?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={actif}
      className={clsx(
        "inline-flex min-h-11 items-center gap-2.5 rounded-full border py-1 pl-1 pr-4 text-sm transition-all duration-300",
        actif ? "border-iris bg-iris/15 text-white shadow-[0_0_0_3px_rgb(128_82_255/0.18)]" : "border-white/10 text-brume hover:border-white/25 hover:text-white",
      )}
    >
      <Avatar personne={personne} taille="sm" />
      <span className="flex flex-col items-start leading-tight">
        <span>{libelle}</span>
        {detail && <span className="text-[0.66rem] text-cendre">{detail}</span>}
      </span>
    </button>
  );
}

export function LigneDetail({
  icone,
  libelle,
  valeur,
  multiligne = false,
  children,
}: {
  icone: React.ReactNode;
  libelle: string;
  valeur: string;
  /** Garde les retours à la ligne (observations). */
  multiligne?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex gap-3 px-4 py-3">
      <span className="mt-0.5 text-cendre">{icone}</span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-cendre">{libelle}</dt>
        <dd className={clsx("break-words text-[0.95rem]", multiligne && "whitespace-pre-line leading-relaxed")}>{valeur}</dd>
        {children}
      </div>
    </div>
  );
}

export function LienItineraire({ adresse, className }: { adresse: string; className?: string }) {
  return (
    <a
      href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(adresse.trim())}`}
      target="_blank"
      rel="noopener noreferrer"
      className={clsx("inline-flex items-center gap-1.5 text-sm font-medium text-menthe hover:underline", className)}
    >
      <Navigation className="size-3.5" />
      Itinéraire
      <ExternalLink className="size-3" />
    </a>
  );
}

function MetaTache({ tache }: { tache: Tache }) {
  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-cendre">
      <span className={clsx("inline-flex items-center gap-2", tache.origine === "employe" && "text-brume")}>
        {tache.origine === "employe" ? (
          <MarqueurEmploye taille="sm" />
        ) : (
          <span className="size-1.5 rounded-full bg-cendre" aria-hidden="true" />
        )}
        {ORIGINES[tache.origine].legende}
      </span>
      <span aria-hidden="true">·</span>
      <span>
        par {nomAffiche(tache.createur)}, le {versParis(tache.cree_le).toFormat("d LLL")} à {heure(tache.cree_le)}
      </span>
      {tache.modifie_le !== tache.cree_le && (
        <>
          <span aria-hidden="true">·</span>
          <span>modifiée {relatif(tache.modifie_le)}</span>
        </>
      )}
    </div>
  );
}
