"use client";

import { useCallback, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { DateTime } from "luxon";
import { motion } from "motion/react";
import { clsx } from "clsx";
import { ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { useChangementsTaches } from "@/components/taches/useChangementsTaches";
import { Rotor } from "@/components/ui/Chargement";
import { EnTetePanneau, Panneau } from "@/components/ui/Panneau";
import { jourLong, maintenant } from "@/lib/domaine/dates";
import { versDate } from "@/lib/domaine/dossiers";
import { messageErreur } from "@/lib/domaine/erreurs";
import { modifierGars } from "@/lib/domaine/mutations";
import { joursDuMois, nomPropre, recapituler, texteJours, type LigneRecap } from "@/lib/domaine/pointage";
import { joursTravailles, tousLesDossiers, tousLesEquipiers } from "@/lib/domaine/requetes";
import type { Dossier, Equipier, JourTravaille } from "@/lib/domaine/types";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { AjoutGars } from "./AjoutGars";

type Vue = "mois" | "annee";
type Donnees = { equipiers: Equipier[]; dossiers: Dossier[]; jours: JourTravaille[] };
type Periode = { vue: Vue; debut: DateTime };

const VUES: { id: Vue; libelle: string }[] = [
  { id: "mois", libelle: "Mois" },
  { id: "annee", libelle: "Année" },
];
const COLONNES = "md:grid md:grid-cols-[19rem_minmax(0,1fr)] md:gap-6";
const GRIS = "#9a9aa2";

const periode = (vue: Vue, ref: DateTime): Periode => ({ vue, debut: ref.startOf(vue === "mois" ? "month" : "year") });
const finDe = (p: Periode) => p.debut.endOf(p.vue === "mois" ? "month" : "year");

/**
 * La liste des gars, et les jours de chacun sur un mois ou une année :
 * chaque case est un jour, dans la couleur du dossier.
 */
export function NosGars({ initiaux }: { initiaux: Donnees }) {
  const { notifier } = useNotifications();
  const idVues = useId();
  const [auj] = useState(() => maintenant());
  const [p, setP] = useState<Periode>(() => periode("mois", auj));
  const [donnees, setDonnees] = useState(initiaux);
  const [attente, setAttente] = useState(false);
  const [fiche, setFiche] = useState<string | null>(null);
  const derniere = useRef(0);
  /** La période demandée en dernier : une relecture en direct ne doit pas ramener à la précédente. */
  const cible = useRef(p);

  // Seule la dernière demande compte, même si une plus ancienne répond après elle.
  const lire = useCallback(async (voulue: Periode) => {
    const numero = ++derniere.current;
    const supabase = supabaseNavigateur();
    const [equipiers, dossiers, jours] = await Promise.all([
      tousLesEquipiers(supabase),
      tousLesDossiers(supabase),
      joursTravailles(supabase, versDate(voulue.debut), versDate(finDe(voulue))),
    ]);
    if (numero !== derniere.current) return;
    setDonnees({ equipiers, dossiers, jours });
    setP(voulue);
    setAttente(false);
  }, []);

  async function aller(vue: Vue, ref: DateTime) {
    setAttente(true);
    cible.current = periode(vue, ref);
    try {
      await lire(cible.current);
    } catch (e) {
      cible.current = p;
      setAttente(false);
      notifier(messageErreur(e), "erreur");
    }
  }

  /** À partir de la période demandée, pas de celle affichée : deux clics rapides avancent de deux mois. */
  function voisine(sens: 1 | -1) {
    const { vue, debut } = cible.current;
    void aller(vue, debut.plus(vue === "mois" ? { months: sens } : { years: sens }));
  }

  const relire = () => lire(cible.current);
  useChangementsTaches(() => void relire().catch(() => undefined), "jours_travailles", "dossiers");

  const lignes = useMemo(() => recapituler(donnees.equipiers, donnees.jours), [donnees]);
  const dossiers = useMemo(() => new Map(donnees.dossiers.map((d) => [d.id, d])), [donnees]);
  const actifs = donnees.equipiers.some((e) => e.actif);
  const titre = p.debut.toFormat(p.vue === "mois" ? "LLLL yyyy" : "yyyy");
  const ligneFiche = lignes.find((l) => l.equipier.id === fiche);

  return (
    <div>
      <div className={clsx("rounded-[24px] border border-white/[0.07] bg-nuit-1/85 p-4 md:p-6", actifs ? "mb-7" : "max-w-2xl")}>
        {!actifs && (
          <>
            <h2 className="text-xl font-light">Notez vos gars, une seule fois</h2>
            <p className="mb-4 mt-1.5 text-sm text-cendre">Ensuite, dans chaque dossier, vous cochez qui est là. Leurs jours se comptent ici tout seuls.</p>
          </>
        )}
        <AjoutGars equipiers={donnees.equipiers} ajoute={relire} premier={!actifs} />
      </div>

      {(actifs || lignes.length > 0) && (
        <>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => aller(p.vue, auj)} className="bouton-contour min-h-10 px-4 py-2">
                Aujourd&apos;hui
              </button>
              <div className="flex items-center">
                <button type="button" aria-label="Période précédente" onClick={() => voisine(-1)} className="rounded-full p-2.5 text-brume transition hover:bg-white/5 hover:text-white">
                  <ChevronLeft className="size-5" />
                </button>
                <button type="button" aria-label="Période suivante" onClick={() => voisine(1)} className="rounded-full p-2.5 text-brume transition hover:bg-white/5 hover:text-white">
                  <ChevronRight className="size-5" />
                </button>
              </div>
              <h2 className="min-w-0 truncate text-base font-light tracking-[-0.01em] text-white first-letter:uppercase md:text-[1.35rem]" aria-live="polite">
                {titre}
              </h2>
              {attente && <Rotor />}
            </div>
            <div role="tablist" aria-label="Période" className="flex rounded-full border border-white/[0.07] bg-white/[0.03] p-1">
              {VUES.map((v) => (
                <button
                  key={v.id}
                  role="tab"
                  type="button"
                  aria-selected={p.vue === v.id}
                  // De l'année au mois : le mois en cours si c'est cette année, sinon janvier.
                  onClick={() => aller(v.id, v.id === "mois" && p.debut.hasSame(auj, "year") ? auj : p.debut)}
                  className={clsx("relative min-h-9 flex-1 rounded-full px-5 text-[0.8rem] font-medium transition-colors duration-300 md:flex-none", p.vue === v.id ? "text-black" : "text-cendre hover:text-white")}
                >
                  {p.vue === v.id && (
                    <motion.span layoutId={`jours-vue-${idVues}`} aria-hidden="true" className="absolute inset-0 rounded-full bg-white" transition={{ type: "spring", bounce: 0.2, duration: 0.5 }} />
                  )}
                  <span className="relative">{v.libelle}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={clsx("mt-4 rounded-[24px] border border-white/[0.07] bg-nuit-1/85 transition-opacity duration-300", attente && "opacity-60")}>
            {p.vue === "mois" && <Jours debut={p.debut} auj={versDate(auj)} />}
            <ul>
              {lignes.map((l) => (
                <li key={l.equipier.id} className={clsx(COLONNES, "border-b border-white/[0.045] px-4 py-3.5 last:border-b-0 md:items-start md:px-6")}>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => setFiche(l.equipier.id)} aria-label={`Modifier ${l.equipier.nom}`} className="group flex min-h-9 min-w-0 flex-1 items-center gap-2 text-left">
                      <span className={clsx("truncate", l.total ? "text-white" : "text-cendre")}>{l.equipier.nom}</span>
                      <Pencil aria-hidden="true" className="size-3.5 shrink-0 text-[#6b6b73] transition group-hover:text-white" />
                    </button>
                    <span className={clsx("shrink-0 tabular-nums", l.total ? "text-white" : "text-[#6b6b73]")}>
                      <strong className="text-2xl font-light">{l.total}</strong> <span className="text-sm text-cendre">jour{l.total > 1 ? "s" : ""}</span>
                    </span>
                  </div>
                  <div className="mt-1.5 min-w-0 md:mt-0">
                    {p.vue === "mois" ? <BandeMois ligne={l} debut={p.debut} dossiers={dossiers} auj={versDate(auj)} /> : <BandeAnnee ligne={l} debut={p.debut} ouvrir={(m) => aller("mois", m)} />}
                    <ParDossier ligne={l} dossiers={dossiers} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {ligneFiche && (
        <FichePersonne
          key={ligneFiche.equipier.id}
          equipier={ligneFiche.equipier}
          fermer={() => setFiche(null)}
          change={() => void relire().catch(() => undefined)}
        />
      )}
    </div>
  );
}

const CASES = "grid gap-[2px] md:gap-1";
const colonnes = (n: number) => ({ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` });
const joursDe = (debut: DateTime) => Array.from({ length: debut.daysInMonth! }, (_, i) => debut.plus({ days: i }));

/** Les numéros des jours, une fois pour toutes les lignes. */
function Jours({ debut, auj }: { debut: DateTime; auj: string }) {
  const jours = joursDe(debut);
  return (
    <div aria-hidden="true" className={clsx(COLONNES, "sticky top-[calc(4rem+env(safe-area-inset-top))] z-20 rounded-t-[24px] border-b border-white/[0.08] bg-nuit-1/95 px-4 py-2 backdrop-blur md:top-[calc(5rem+env(safe-area-inset-top))] md:px-6")}>
      <span className="etiquette hidden self-end text-[0.66rem] text-cendre md:block">Nos gars</span>
      <div className={CASES} style={colonnes(jours.length)}>
        {jours.map((j) => (
          <span key={j.day} className={clsx("flex flex-col items-center text-[0.7rem] tabular-nums", j.weekday > 5 ? "text-[#6b6b73]" : "text-brume")}>
            <span className={clsx("text-[0.62rem] uppercase text-cendre", j.weekday !== 1 && "hidden md:inline")}>{j.toFormat("ccccc")}</span>
            <span className={clsx("h-5 min-w-5 items-center justify-center", j.weekday === 1 ? "flex" : "hidden md:flex", versDate(j) === auj && "rounded-full bg-white font-semibold text-black")}>{j.day}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function BandeMois({ ligne, debut, dossiers, auj }: { ligne: LigneRecap; debut: DateTime; dossiers: Map<string, Dossier>; auj: string }) {
  const jours = joursDe(debut);
  return (
    <div role="img" aria-label={`${ligne.equipier.nom} : ${texteJours(ligne.total)} en ${debut.toFormat("LLLL")}`} className={CASES} style={colonnes(jours.length)}>
      {jours.map((j) => {
        const date = versDate(j);
        const ids = ligne.parJour.get(date);
        const couleurs = ids?.map((id) => dossiers.get(id)?.couleur ?? GRIS);
        return (
          <span
            key={date}
            title={ids ? `${jourLong(j)} : ${ids.map((id) => dossiers.get(id)?.nom ?? "Dossier").join(" + ")}` : undefined}
            className={clsx("h-6 rounded-[3px] md:h-7 md:rounded-[7px]", !ids && (date > auj ? "bg-white/[0.015]" : j.weekday > 5 ? "bg-white/[0.025]" : "bg-white/[0.07]"))}
            style={couleurs && { background: couleurs.length > 1 ? `linear-gradient(135deg, ${couleurs[0]} 50%, ${couleurs[1]} 50%)` : couleurs[0] }}
          />
        );
      })}
    </div>
  );
}

/** Une case par mois, avec le nombre de jours ; un clic ouvre ce mois. */
function BandeAnnee({ ligne, debut, ouvrir }: { ligne: LigneRecap; debut: DateTime; ouvrir: (mois: DateTime) => void }) {
  return (
    <div className="grid grid-cols-6 gap-1 md:grid-cols-12">
      {Array.from({ length: 12 }, (_, i) => debut.plus({ months: i })).map((m) => {
        const n = joursDuMois(ligne, m.toFormat("yyyy-LL"));
        return (
          <button
            key={m.month}
            type="button"
            onClick={() => ouvrir(m)}
            aria-label={`${m.toFormat("LLLL")} : ${texteJours(n)}`}
            className={clsx("flex min-h-11 flex-col items-center justify-center rounded-[10px] leading-tight transition hover:bg-white/[0.14]", n ? "text-white" : "text-[#6b6b73]")}
            style={{ backgroundColor: `rgb(255 255 255 / ${n ? 0.06 + Math.min(n, 23) * 0.004 : 0.02})` }}
          >
            <span className="text-[0.66rem] text-cendre">{m.toFormat("LLL")}</span>
            <span className="text-sm tabular-nums">{n || "–"}</span>
          </button>
        );
      })}
    </div>
  );
}

/** « Entrepôt de Corbas 9 j » : un clic ouvre le dossier, pour corriger. */
function ParDossier({ ligne, dossiers }: { ligne: LigneRecap; dossiers: Map<string, Dossier> }) {
  if (!ligne.dossiers.length) return null;
  const double = ligne.dossiers.reduce((t, d) => t + d.jours, 0) - ligne.total;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.82rem]">
      {ligne.dossiers.map(({ dossierId, jours }) => {
        const d = dossiers.get(dossierId);
        return (
          <Link key={dossierId} href={`/dossiers?dossier=${dossierId}`} className="flex min-h-8 min-w-0 items-center gap-2 text-brume transition hover:text-white">
            <span className="size-2 shrink-0 rounded-full" style={{ background: d?.couleur ?? GRIS }} />
            <span className="truncate">{d?.nom ?? "Dossier"}</span>
            <span className="shrink-0 tabular-nums text-white">{jours} j</span>
          </Link>
        );
      })}
      {double > 0 && <span className="text-xs text-cendre">{texteJours(double)} sur deux dossiers, compté{double > 1 ? "s" : ""} une seule fois</span>}
    </div>
  );
}

/** Corriger un nom, ou ne plus proposer quelqu'un qui est parti. */
function FichePersonne({ equipier, fermer, change }: { equipier: Equipier; fermer: () => void; change: () => void }) {
  return (
    <Panneau fermer={fermer}>
      {({ fermer: demanderFermeture, marquerSale }) => <FormulairePersonne equipier={equipier} fermer={demanderFermeture} marquerSale={marquerSale} change={change} />}
    </Panneau>
  );
}

function FormulairePersonne({ equipier, fermer, marquerSale, change }: { equipier: Equipier; fermer: (forcer?: boolean) => void; marquerSale: (sale: boolean) => void; change: () => void }) {
  const { notifier } = useNotifications();
  const [nom, setNom] = useState(equipier.nom);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function enregistrer(champs: Partial<Pick<Equipier, "nom" | "actif">>, message: string) {
    setEnvoi(true);
    const r = await modifierGars(equipier.id, champs);
    setEnvoi(false);
    if (!r.ok) return setErreur(r.erreur);
    marquerSale(false);
    change();
    notifier(message);
    fermer(true);
  }

  return (
    <form
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (!nom.trim()) return setErreur("Donnez un nom.");
        void enregistrer({ nom: nomPropre(nom) }, "Nom enregistré.");
      }}
    >
      <EnTetePanneau surtitre="Nos gars" fermer={() => fermer()} />
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-8 md:px-8">
        <label className="mt-3 block">
          <span className="mb-1.5 block text-xs text-cendre">Nom</span>
          <input
            type="text"
            value={nom}
            maxLength={80}
            autoComplete="off"
            onChange={(e) => {
              setErreur(null);
              setNom(e.target.value);
              marquerSale(e.target.value !== equipier.nom);
            }}
            className="champ"
          />
        </label>
        <div className="mt-8 border-t border-white/[0.06] pt-5">
          <p className="text-sm text-cendre">
            {equipier.actif ? "Il ne travaille plus avec vous ? Il ne sera plus proposé dans les dossiers. Ses jours passés restent comptés." : "Il n'est plus proposé dans les dossiers."}
          </p>
          <button
            type="button"
            disabled={envoi}
            onClick={() => enregistrer({ actif: !equipier.actif }, equipier.actif ? `${equipier.nom} n'est plus proposé dans les dossiers.` : `${equipier.nom} est de nouveau proposé.`)}
            className="bouton-contour mt-3"
          >
            {equipier.actif ? "Ne plus proposer" : "Proposer de nouveau"}
          </button>
        </div>
      </div>
      <div className="border-t border-white/[0.06] bg-nuit-1/95 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 md:px-8 md:pb-6 md:pt-4">
        {erreur && (
          <p role="alert" className="mb-3 rounded-2xl border border-corail/30 bg-corail/10 px-4 py-2.5 text-sm text-[#ffb3ba] animate-fondu">
            {erreur}
          </p>
        )}
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => fermer()} className="bouton-contour flex-1 md:flex-none">
            Annuler
          </button>
          <button type="submit" disabled={envoi || nom.trim() === equipier.nom} className="bouton-principal flex-[2] md:ml-auto md:flex-none md:px-8">
            {envoi && <Rotor />}
            Enregistrer le nom
          </button>
        </div>
      </div>
    </form>
  );
}
