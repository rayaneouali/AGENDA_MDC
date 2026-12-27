"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { Check, ChevronLeft, ChevronRight, CopyCheck, HardHat, UserRoundPlus } from "lucide-react";
import { Rubrique } from "@/components/taches/EditeurTache";
import { useChangementsTaches } from "@/components/taches/useChangementsTaches";
import { Rotor } from "@/components/ui/Chargement";
import { jourLong, maintenant } from "@/lib/domaine/dates";
import { jourDe, versDate } from "@/lib/domaine/dossiers";
import { messageErreur } from "@/lib/domaine/erreurs";
import { choisirChef, cocher, decocher } from "@/lib/domaine/mutations";
import { garsDuJour, joursACocher, questionVeille, semaineDe, semaineVoisine, texteJours, veilleDe } from "@/lib/domaine/pointage";
import { joursTravailles, tousLesEquipiers } from "@/lib/domaine/requetes";
import type { Dossier, Equipier, JourTravaille } from "@/lib/domaine/types";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { AjoutGars } from "./AjoutGars";

type Donnees = { equipiers: Equipier[]; jours: JourTravaille[] };

/**
 * Qui travaille sur ce dossier, jour par jour. Chaque clic est enregistré tout
 * de suite : pas de bouton « Enregistrer » à oublier sur un chantier.
 */
export function Pointage({ dossier, dossiers, onModifie }: { dossier: Dossier; dossiers: Dossier[]; onModifie: (dossier: Dossier) => void }) {
  const [auj] = useState(() => maintenant());
  const limites = joursACocher(dossier, auj);
  const [jourChoisi, setJour] = useState<string | null>(null);
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  /** Ce que « Les mêmes » vient de cocher, pour pouvoir l'annuler. */
  const [repris, setRepris] = useState<string[]>([]);

  // Les écritures partent l'une après l'autre, dans l'ordre des clics. Une
  // relecture commencée avant un clic ne doit pas effacer ce clic à l'écran.
  const file = useRef<Promise<unknown>>(Promise.resolve());
  const enAttente = useRef(0);
  const clics = useRef(0);

  const charger = useCallback(async () => {
    if (enAttente.current) return;
    const depart = clics.current;
    const supabase = supabaseNavigateur();
    try {
      const [equipiers, jours] = await Promise.all([tousLesEquipiers(supabase), joursTravailles(supabase, dossier.debut, dossier.fin)]);
      if (depart === clics.current) setDonnees({ equipiers, jours });
    } catch (e) {
      setErreur(messageErreur(e));
    }
  }, [dossier.debut, dossier.fin]);

  useEffect(() => {
    // La lecture se termine plus tard : rien ne change pendant l'effet lui-même.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void charger();
  }, [charger]);
  useChangementsTaches(charger, "jours_travailles", "dossiers");

  const jour = !limites ? null : jourChoisi && jourChoisi >= limites.debut && jourChoisi <= limites.fin ? jourChoisi : limites.fin;
  const ici = useMemo(() => (donnees?.jours ?? []).filter((j) => j.dossier_id === dossier.id), [donnees, dossier.id]);
  const gars = useMemo(() => (donnees && jour ? garsDuJour(donnees.equipiers, ici, jour, dossier.chef_id) : []), [donnees, ici, jour, dossier.chef_id]);

  if (!donnees) {
    return erreur ? (
      <Erreur texte={erreur} />
    ) : (
      <p className="flex items-center gap-3 py-10 text-sm text-cendre">
        <Rotor /> Chargement…
      </p>
    );
  }

  const chef = (
    <ChoixChef dossier={dossier} equipiers={donnees.equipiers} onModifie={onModifie} setErreur={setErreur} />
  );

  if (!donnees.equipiers.some((e) => e.actif) && !ici.length) {
    return (
      <Rubrique libelle="Vos gars" icone={<UserRoundPlus className="size-3.5" />}>
        <p className="mb-3 text-brume">Commencez par noter vos gars, une seule fois. Ils seront proposés dans tous les dossiers.</p>
        <AjoutGars equipiers={donnees.equipiers} ajoute={charger} premier />
      </Rubrique>
    );
  }

  if (!limites || !jour) {
    return (
      <>
        {erreur && <Erreur texte={erreur} />}
        {chef}
        <Rubrique libelle="Qui est là ?">
          <p className="text-sm text-cendre">Le dossier commence le {jourDe(dossier.debut).toFormat("d LLLL")}. Vous cocherez les gars à partir de ce jour.</p>
        </Rubrique>
      </>
    );
  }

  const presents = new Set(ici.filter((j) => j.jour === jour).map((j) => j.equipier_id));
  const totaux = new Map<string, number>();
  for (const j of ici) totaux.set(j.equipier_id, (totaux.get(j.equipier_id) ?? 0) + 1);
  const ailleurs = new Map<string, string>();
  for (const j of donnees.jours) {
    if (j.jour === jour && j.dossier_id !== dossier.id) ailleurs.set(j.equipier_id, dossiers.find((d) => d.id === j.dossier_id)?.nom ?? "un autre dossier");
  }

  // « Les mêmes » : seulement tant que personne n'est coché, sans ceux qui sont déjà ailleurs ce jour-là.
  const veille = presents.size ? null : veilleDe(ici, jour);
  const memes = veille ? gars.filter((g) => g.actif && veille.equipiers.includes(g.id) && !ailleurs.has(g.id)) : [];

  async function changer(ids: string[], present: boolean) {
    const ceJour = jour!;
    clics.current++;
    enAttente.current++;
    setErreur(null);
    // Le résultat se voit tout de suite ; la relecture qui suit remet l'écran d'accord avec la base.
    setDonnees((d) => {
      if (!d) return d;
      const autres = d.jours.filter((j) => j.dossier_id !== dossier.id || j.jour !== ceJour || !ids.includes(j.equipier_id));
      return { ...d, jours: present ? [...autres, ...ids.map((equipier_id) => ({ dossier_id: dossier.id, equipier_id, jour: ceJour }))] : autres };
    });
    const ecriture = file.current.then(() => (present ? cocher : decocher)(dossier.id, ceJour, ids));
    file.current = ecriture.catch(() => undefined);
    const r = await ecriture.catch((e: unknown) => ({ ok: false as const, erreur: messageErreur(e) }));
    enAttente.current--;
    if (!r.ok) setErreur(r.erreur);
    void charger();
  }

  function aller(nouveau: string) {
    setRepris([]);
    setErreur(null);
    setJour(nouveau);
  }

  const estAuj = jour === versDate(auj);

  return (
    <>
      <div className="sticky top-0 z-10 -mx-5 border-b border-white/[0.06] bg-nuit-1 px-5 pb-3 pt-2 md:-mx-8 md:px-8">
        <div className="flex min-h-10 items-center justify-between gap-3">
          <h3 aria-live="polite" className="min-w-0 truncate text-lg font-light first-letter:uppercase">
            {estAuj ? "Aujourd'hui" : jourLong(jourDe(jour))}
          </h3>
          <span className="shrink-0 text-sm tabular-nums text-cendre">
            <strong className="font-medium text-white">{presents.size}</strong> gars
          </span>
        </div>
        <Semaine
          jour={jour}
          limites={limites}
          auj={versDate(auj)}
          nombre={(j) => ici.filter((x) => x.jour === j).length}
          aller={aller}
        />
      </div>

      {erreur && <Erreur texte={erreur} />}

      {memes.length > 0 && (
        <button
          type="button"
          onClick={() => {
            const ids = memes.map((g) => g.id);
            setRepris(ids);
            void changer(ids, true);
          }}
          className="mt-4 flex w-full items-center gap-3.5 rounded-[18px] bg-white px-4 py-3.5 text-left text-black transition active:scale-[0.985]"
        >
          <CopyCheck className="size-5 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{questionVeille(veille!.jour, jour, auj)}</span>
            <span className="block truncate text-sm text-black/60">{memes.map((g) => g.nom).join(", ")}</span>
          </span>
        </button>
      )}
      {repris.length > 0 && presents.size > 0 && (
        <p role="status" className="mt-4 flex items-center justify-between gap-3 text-sm text-brume animate-fondu">
          {repris.length > 1 ? `${repris.length} gars cochés. Un absent ? Décochez-le.` : "1 gars coché."}
          <button
            type="button"
            onClick={() => {
              setRepris([]);
              void changer(repris, false);
            }}
            className="bouton-fantome min-h-10 shrink-0"
          >
            Annuler
          </button>
        </p>
      )}

      <ul aria-label="Qui est là ?" className="mt-3 space-y-1.5">
        {gars.map((g) => {
          const present = presents.has(g.id);
          const autre = ailleurs.get(g.id);
          return (
            <li key={g.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={present}
                onClick={() => {
                  setRepris([]);
                  void changer([g.id], !present);
                }}
                className={clsx(
                  "flex min-h-14 w-full items-center gap-3.5 rounded-[16px] border px-3.5 py-2 text-left transition-[background-color,border-color,scale] duration-200 active:scale-[0.985]",
                  present ? "border-white/20 bg-white/[0.08]" : "border-white/[0.07] bg-white/[0.02] hover:border-white/20",
                )}
              >
                <span
                  className={clsx("flex size-7 shrink-0 items-center justify-center rounded-[9px] border transition-colors duration-200", present ? "border-transparent" : "border-white/25")}
                  style={present ? { background: dossier.couleur } : undefined}
                >
                  {present && <Check className="size-4 text-black" strokeWidth={3.2} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={clsx("flex items-center gap-2", present ? "text-white" : "text-brume")}>
                    <span className="truncate">{g.nom}</span>
                    {g.id === dossier.chef_id && <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[0.68rem] text-cendre">Chef</span>}
                  </span>
                  {autre && <span className="block text-xs leading-snug text-safran">{present ? `Aussi sur ${autre} : compte pour un seul jour` : `Déjà sur ${autre} ce jour-là`}</span>}
                </span>
                {(totaux.get(g.id) ?? 0) > 0 && (
                  <span aria-label={`${texteJours(totaux.get(g.id)!)} sur ce dossier`} className="shrink-0 text-sm tabular-nums text-cendre">
                    {totaux.get(g.id)} j
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2.5 text-xs text-cendre">Enregistré à chaque clic. À droite : ses jours sur ce dossier.</p>

      {chef}

      <Rubrique libelle="Un nouveau gars ?" icone={<UserRoundPlus className="size-3.5" />}>
        <AjoutGars equipiers={donnees.equipiers} ajoute={charger} />
      </Rubrique>
    </>
  );
}

function Erreur({ texte }: { texte: string }) {
  return (
    <p role="alert" className="mt-4 rounded-2xl border border-corail/30 bg-corail/10 px-4 py-2.5 text-sm text-[#ffb3ba] animate-fondu">
      {texte}
    </p>
  );
}

/** Les 7 jours de la semaine, avec le nombre de gars cochés : un jour oublié se voit. */
function Semaine({
  jour,
  limites,
  auj,
  nombre,
  aller,
}: {
  jour: string;
  limites: { debut: string; fin: string };
  auj: string;
  nombre: (jour: string) => number;
  aller: (jour: string) => void;
}) {
  const jours = semaineDe(jour);
  const fleche = "flex h-13 w-8 shrink-0 items-center justify-center rounded-xl text-brume transition hover:bg-white/5 hover:text-white disabled:opacity-20";
  return (
    <div className="mt-1.5 flex items-center gap-0.5">
      <button type="button" aria-label="Semaine précédente" disabled={jours[0] <= limites.debut} onClick={() => aller(semaineVoisine(jour, -1, limites))} className={clsx(fleche, "-ml-2")}>
        <ChevronLeft className="size-5" />
      </button>
      <div className="grid flex-1 grid-cols-7 gap-1">
        {jours.map((j) => {
          const d = jourDe(j);
          const possible = j >= limites.debut && j <= limites.fin;
          const n = nombre(j);
          const actif = j === jour;
          return (
            <button
              key={j}
              type="button"
              disabled={!possible}
              aria-pressed={actif}
              aria-label={`${jourLong(d)}${possible ? `, ${n} gars` : ""}`}
              onClick={() => aller(j)}
              className={clsx(
                "flex h-13 flex-col items-center justify-center rounded-xl leading-none transition-colors duration-200",
                actif ? "bg-white text-black" : possible ? "bg-white/[0.04] text-brume hover:bg-white/10 hover:text-white" : "text-[#4a4a52]",
              )}
            >
              <span className={clsx("text-[0.64rem] uppercase", actif ? "text-black/60" : j === auj ? "font-semibold text-white" : possible && "text-cendre")}>{d.toFormat("ccc").replace(".", "")}</span>
              <span className="mt-1 text-[0.95rem] tabular-nums">{d.day}</span>
              <span className={clsx("mt-1 h-3 text-[0.66rem] tabular-nums", actif ? "text-black/70" : n ? "font-medium text-white" : "text-[#6b6b73]")}>{possible ? (n ? `${n} gars` : "–") : ""}</span>
            </button>
          );
        })}
      </div>
      <button type="button" aria-label="Semaine suivante" disabled={jours[6] >= limites.fin} onClick={() => aller(semaineVoisine(jour, 1, limites))} className={clsx(fleche, "-mr-2")}>
        <ChevronRight className="size-5" />
      </button>
    </div>
  );
}

function ChoixChef({
  dossier,
  equipiers,
  onModifie,
  setErreur,
}: {
  dossier: Dossier;
  equipiers: Equipier[];
  onModifie: (dossier: Dossier) => void;
  setErreur: (erreur: string | null) => void;
}) {
  async function choisir(id: string | null) {
    const avant = dossier;
    setErreur(null);
    onModifie({ ...dossier, chef_id: id, chef: equipiers.find((e) => e.id === id) ?? null });
    const r = await choisirChef(dossier.id, id);
    onModifie(r.ok ? r.valeur : avant);
    if (!r.ok) setErreur(r.erreur);
  }

  return (
    <Rubrique libelle="Chef d'équipe" icone={<HardHat className="size-3.5" />}>
      <span className="relative block">
        <select aria-label="Chef d'équipe" value={dossier.chef_id ?? ""} onChange={(e) => choisir(e.target.value || null)} className="champ appearance-none pr-11">
          <option value="">Choisir dans la liste</option>
          {equipiers
            .filter((e) => e.actif || e.id === dossier.chef_id)
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.nom}
              </option>
            ))}
        </select>
        <ChevronRight className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 rotate-90 text-cendre" />
      </span>
    </Rubrique>
  );
}
