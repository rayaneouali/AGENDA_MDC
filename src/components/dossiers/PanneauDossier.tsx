"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { CalendarRange, Check, HardHat, Layers, NotebookPen, Trash2, UserRound } from "lucide-react";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { ChampIcone, LigneDetail, Rubrique } from "@/components/taches/EditeurTache";
import { Rotor } from "@/components/ui/Chargement";
import { EnTetePanneau, Panneau } from "@/components/ui/Panneau";
import { maintenant, relatif, versParis } from "@/lib/domaine/dates";
import { COULEURS_DOSSIER, couleurProposee, DUREES, dureeJours, echeance, enMemeTemps, etatDossier, finApres, garderLaDuree, jourDe, joursDeTravail, texteDates, versDate, type Dates } from "@/lib/domaine/dossiers";
import { messageErreur } from "@/lib/domaine/erreurs";
import { nomAffiche } from "@/lib/domaine/libelles";
import { creerDossier, modifierDossier, supprimerDossier, type Resultat } from "@/lib/domaine/mutations";
import { nombreDeJours } from "@/lib/domaine/requetes";
import { texteJours } from "@/lib/domaine/pointage";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import type { Dossier, Section } from "@/lib/domaine/types";
import { Pointage, type EnFile } from "./Pointage";

type Props = {
  section: Section;
  /** null = nouveau dossier. */
  dossier: Dossier | null;
  /** Tous les dossiers, pour dire lesquels sont en même temps. */
  dossiers: Dossier[];
  gerer: boolean;
  fermer: () => void;
};

export function PanneauDossier({ fermer, dossier: ouvert, ...props }: Props) {
  // Un dossier qu'on vient de créer reste ouvert, pour choisir tout de suite le chef et cocher les gars.
  const [dossier, setDossier] = useState(ouvert);
  const [onglet, setOnglet] = useState<"gars" | "infos">("gars");
  const idOnglets = useId();
  const { section, dossiers, gerer } = props;

  // Les clics sur l'équipe partent l'un après l'autre, dans l'ordre. « Enregistrer » attend le dernier ;
  // false = l'un d'eux a été refusé entre-temps.
  const file = useRef<Promise<boolean>>(Promise.resolve(true));
  const enFile: EnFile = <T,>(ecrire: () => Promise<Resultat<T>>) => {
    const avant = file.current;
    const ecriture = avant.then(ecrire).catch((e: unknown): Resultat<T> => ({ ok: false, erreur: messageErreur(e) }));
    const suite = Promise.all([avant, ecriture]).then(([ok, r]) => ok && r.ok);
    file.current = suite;
    void suite.then(() => {
      if (file.current === suite) file.current = Promise.resolve(true);
    });
    return ecriture;
  };

  return (
    <Panneau fermer={fermer} focusPanneau={ouvert !== null}>
      {({ fermer: demanderFermeture, marquerSale }) =>
        !gerer ? (
          <Lecture section={section} dossiers={dossiers} dossier={dossier!} fermer={demanderFermeture} />
        ) : !dossier ? (
          <Formulaire
            section={section}
            dossiers={dossiers}
            dossier={null}
            fermer={demanderFermeture}
            marquerSale={marquerSale}
            onCree={(d) => {
              setDossier(d);
              setOnglet("gars");
            }}
          />
        ) : (
          <>
            <EnTetePanneau surtitre={section.nom} teinte={dossier.couleur} fermer={() => demanderFermeture()} />
            <div className="px-5 pb-3 md:px-8">
              <h2 className="truncate text-2xl font-light tracking-[-0.015em]">{dossier.nom}</h2>
              <p className="mt-0.5 text-sm tabular-nums text-cendre">
                {texteDates(dossier)} · {echeance(dossier)}
              </p>
              <div role="tablist" aria-label="Dossier" className="mt-4 flex rounded-full border border-white/[0.07] bg-white/[0.03] p-1">
                {[
                  { id: "gars" as const, libelle: etatDossier(dossier) === "a_venir" ? "L'équipe" : "Qui est là ?" },
                  { id: "infos" as const, libelle: "Infos du dossier" },
                ].map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    role="tab"
                    id={`${idOnglets}-${o.id}`}
                    aria-selected={onglet === o.id}
                    aria-controls={`${idOnglets}-${o.id}-contenu`}
                    onClick={() => setOnglet(o.id)}
                    className={clsx(
                      "min-h-10 flex-1 rounded-full px-4 text-[0.84rem] font-medium transition-colors duration-300",
                      onglet === o.id ? "bg-white text-black" : "text-cendre hover:text-white",
                    )}
                  >
                    {o.libelle}
                  </button>
                ))}
              </div>
            </div>
            {/* Les deux onglets restent montés : une saisie en cours n'est pas perdue quand on change d'onglet. */}
            <Formulaire
              section={section}
              dossiers={dossiers}
              dossier={dossier}
              fermer={demanderFermeture}
              marquerSale={marquerSale}
              cadre={{ role: "tabpanel", id: `${idOnglets}-infos-contenu`, "aria-labelledby": `${idOnglets}-infos` }}
              equipe={{
                affichee: onglet === "gars",
                clicsTermines: () => file.current,
                montrerInfos: () => setOnglet("infos"),
                contenu: (
                  <div
                    role="tabpanel"
                    id={`${idOnglets}-gars-contenu`}
                    aria-labelledby={`${idOnglets}-gars`}
                    className={clsx("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 md:px-8", onglet !== "gars" && "hidden")}
                  >
                    <Pointage dossier={dossier} dossiers={dossiers} enFile={enFile} onModifie={setDossier} />
                  </div>
                ),
              }}
            />
          </>
        )
      }
    </Panneau>
  );
}

function valeursInitiales(dossier: Dossier | null, dossiers: Dossier[]) {
  if (dossier) {
    const { nom, client, debut, fin, couleur, observations } = dossier;
    return { nom, client: client ?? "", debut, fin, couleur, observations: observations ?? "" };
  }
  const debut = versDate(maintenant());
  return { nom: "", client: "", debut, fin: finApres(debut, { months: 1 }), couleur: couleurProposee(dossiers) as string, observations: "" };
}

function Formulaire({
  section,
  dossier,
  dossiers,
  fermer,
  marquerSale,
  onCree,
  cadre,
  equipe,
}: Omit<Props, "gerer" | "fermer"> & {
  fermer: (forcer?: boolean) => void;
  marquerSale: (sale: boolean) => void;
  onCree?: (dossier: Dossier) => void;
  cadre?: React.ComponentProps<"div">;
  /** L'autre onglet : « Enregistrer » est commun aux deux, on valide depuis celui où on se trouve. */
  equipe?: { affichee: boolean; clicsTermines: () => Promise<boolean>; montrerInfos: () => void; contenu: React.ReactNode };
}) {
  const idForm = useId();
  const { notifier } = useNotifications();
  const [initiales] = useState(() => valeursInitiales(dossier, dossiers));
  const [v, setV] = useState(initiales);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  /** Demande de confirmation avant de supprimer, avec le nombre de jours qui partiraient avec le dossier. */
  const [suppression, setSuppression] = useState<{ jours: number } | null>(null);
  const refNom = useRef<HTMLTextAreaElement>(null);
  const creation = dossier === null;

  useEffect(() => marquerSale(JSON.stringify(v) !== JSON.stringify(initiales)), [v, initiales, marquerSale]);
  useEffect(() => {
    if (creation) window.setTimeout(() => refNom.current?.focus(), 60);
  }, [creation]);

  const maj = (champs: Partial<typeof v>) => {
    setErreur(null);
    setV((p) => ({ ...p, ...champs }));
  };

  // Nouveau dossier : on garde la durée quand on change le premier jour.
  // Dossier existant : le dernier jour ne bouge que s'il se retrouve avant le premier.
  const changerDebut = (debut: string) => {
    if (!jourDe(debut).isValid || !datesValides) return maj({ debut });
    const fin = creation ? garderLaDuree(v, debut) : v.fin < debut ? debut : v.fin;
    maj({ debut, fin });
  };

  const datesValides = jourDe(v.debut).isValid && jourDe(v.fin).isValid;
  const dansLOrdre = datesValides && v.fin >= v.debut;

  async function enregistrer(e?: React.FormEvent) {
    e?.preventDefault();
    if (envoi) return;
    const nom = v.nom.trim();
    const manque = !nom
      ? "Donnez un nom au dossier."
      : !datesValides
        ? "Indiquez le premier et le dernier jour."
        : !dansLOrdre
          ? "Le dernier jour doit être après le premier."
          : null;
    if (manque) {
      setErreur(manque);
      equipe?.montrerInfos();
      if (!nom) refNom.current?.focus();
      return;
    }

    const saisie = { nom, client: v.client.trim() || null, debut: v.debut, fin: v.fin, couleur: v.couleur, observations: v.observations.trim() || null };
    setErreur(null);
    setEnvoi(true);
    if (equipe && !(await equipe.clicsTermines())) {
      setEnvoi(false);
      return setErreur("Un choix de l'équipe n'a pas été enregistré. Vérifiez les cases cochées.");
    }
    if (!creation && JSON.stringify(v) === JSON.stringify(initiales)) {
      notifier("Dossier enregistré.");
      return fermer(true);
    }
    const r = creation ? await creerDossier(section.id, saisie) : await modifierDossier(dossier.id, saisie);
    setEnvoi(false);
    if (!r.ok) return setErreur(r.erreur);
    marquerSale(false);
    if (onCree) return onCree(r.valeur);
    notifier("Dossier enregistré.");
    fermer(true);
  }

  async function demanderSuppression() {
    try {
      setSuppression({ jours: await nombreDeJours(supabaseNavigateur(), dossier!.id) });
    } catch (e) {
      setErreur(messageErreur(e));
    }
  }

  async function supprimer() {
    if (!dossier) return;
    setEnvoi(true);
    const r = await supprimerDossier(dossier.id);
    setEnvoi(false);
    if (!r.ok) return setErreur(r.erreur);
    marquerSale(false);
    notifier("Dossier supprimé.");
    fermer(true);
  }

  return (
    <>
      {creation && <EnTetePanneau surtitre="Nouveau dossier" teinte={v.couleur} fermer={() => fermer()} />}
      {equipe?.contenu}

      <div {...cadre} className={clsx("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 md:px-8", equipe?.affichee && "hidden")}>
        <form
          id={idForm}
          onSubmit={enregistrer}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) enregistrer();
          }}
          noValidate
        >
          <label className="sr-only" htmlFor="nom-dossier">
            Nom du dossier
          </label>
          <textarea
            id="nom-dossier"
            ref={refNom}
            rows={1}
            value={v.nom}
            maxLength={160}
            onChange={(e) => maj({ nom: e.target.value.replace(/\n/g, " ") })}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) e.preventDefault();
            }}
            placeholder="Nom du dossier"
            className="field-sizing-content mt-1 w-full resize-none bg-transparent text-[clamp(1.75rem,4.2vw,2.4rem)] font-light leading-[1.1] tracking-[-0.02em] text-white placeholder:text-[#4a4a52] focus:outline-none"
          />

          <Rubrique libelle="Du premier au dernier jour" icone={<CalendarRange className="size-3.5" />}>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1.5 block text-xs text-cendre">Commence le</span>
                <input type="date" required value={v.debut} min="2000-01-01" max="2099-12-31" onChange={(e) => changerDebut(e.target.value)} className="champ px-3" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs text-cendre">Se termine le</span>
                <input type="date" required value={v.fin} min={v.debut} max="2099-12-31" onChange={(e) => maj({ fin: e.target.value })} className="champ px-3" />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {DUREES.map((d) => {
                const fin = datesValides ? finApres(v.debut, d.ajout) : null;
                return (
                  <button
                    key={d.libelle}
                    type="button"
                    disabled={!fin}
                    onClick={() => fin && maj({ fin })}
                    aria-pressed={fin === v.fin}
                    className={clsx(
                      "min-h-9 rounded-full border px-3.5 text-[0.8rem] transition",
                      fin === v.fin ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-cendre hover:border-white/25 hover:text-white",
                    )}
                  >
                    {d.libelle}
                  </button>
                );
              })}
              {dansLOrdre && <span className="ml-auto text-sm tabular-nums text-brume">{texteDuree(v)}</span>}
            </div>
          </Rubrique>

          {dansLOrdre && <Superposes dossiers={dossiers} dates={v} sauf={dossier?.id} />}

          <Rubrique libelle="Couleur sur la frise">
            <div role="radiogroup" aria-label="Couleur" className="flex flex-wrap gap-2 sm:gap-2.5">
              {COULEURS_DOSSIER.map((c) => {
                const actif = c.valeur === v.couleur;
                return (
                  <button
                    key={c.valeur}
                    type="button"
                    role="radio"
                    aria-checked={actif}
                    aria-label={c.nom}
                    title={c.nom}
                    onClick={() => maj({ couleur: c.valeur })}
                    className="flex size-9 items-center justify-center rounded-full transition-transform sm:size-10 duration-300 ease-[var(--ease-ressort)] hover:scale-110"
                    style={{ background: c.valeur, boxShadow: actif ? `0 0 0 3px #0a0a0c, 0 0 0 5px ${c.valeur}` : undefined }}
                  >
                    {actif && <Check className="size-4 text-black" strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
          </Rubrique>

          <Rubrique libelle="Détails (facultatif)">
            <ChampIcone icone={<UserRound className="size-4" />} libelle="Client" valeur={v.client} onChange={(client) => maj({ client: client.slice(0, 160) })} placeholder="Client" />
            <label className="relative mt-2 block">
              <span className="sr-only">Observations</span>
              <span className="pointer-events-none absolute left-4 top-[1.05rem] text-cendre">
                <NotebookPen className="size-4" />
              </span>
              <textarea
                value={v.observations}
                onChange={(e) => maj({ observations: e.target.value })}
                placeholder="Observations"
                maxLength={4000}
                rows={4}
                className="champ min-h-28 resize-y py-3.5 pl-11 leading-relaxed"
              />
            </label>
          </Rubrique>

          {dossier && <Meta dossier={dossier} />}

          {dossier && (
            <div className="mt-8 border-t border-white/[0.06] pt-5">
              {suppression ? (
                <div className="flex flex-wrap items-center gap-3 animate-fondu">
                  <span className="text-sm text-brume">
                    Supprimer définitivement ce dossier ?
                    {suppression.jours > 0 && <strong className="font-medium text-white"> {texteJours(suppression.jours)} de travail coché{suppression.jours > 1 ? "s seront perdus" : " sera perdu"}.</strong>}
                  </span>
                  <button type="button" onClick={supprimer} disabled={envoi} className="bouton-contour border-corail/60 text-[#ff8f9a] hover:bg-corail/10">
                    Oui, supprimer
                  </button>
                  <button type="button" onClick={() => setSuppression(null)} className="bouton-fantome">
                    Non
                  </button>
                </div>
              ) : (
                <button type="button" onClick={demanderSuppression} className="bouton-fantome -ml-3 text-[#ff8f9a] hover:text-[#ffb3ba]">
                  <Trash2 className="size-4" />
                  Supprimer le dossier
                </button>
              )}
            </div>
          )}
        </form>
      </div>

      <div className="border-t border-white/[0.06] bg-nuit-1/95 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur md:px-8 md:pb-6 md:pt-4">
        {erreur && (
          <p role="alert" className="mb-3 rounded-2xl border border-corail/30 bg-corail/10 px-4 py-2.5 text-sm text-[#ffb3ba] animate-fondu">
            {erreur}
          </p>
        )}
        <div className="flex items-center gap-3">
          {!equipe?.affichee && (
            <button type="button" onClick={() => fermer()} className="bouton-contour flex-1 md:flex-none">
              Annuler
            </button>
          )}
          <button type="submit" form={idForm} disabled={envoi} className="bouton-principal flex-[2] md:ml-auto md:flex-none md:px-8">
            {envoi && <Rotor />}
            {creation ? "Ajouter le dossier" : "Enregistrer"}
          </button>
        </div>
      </div>
    </>
  );
}

/** Vue en lecture : un employé consulte les dossiers sans pouvoir les changer. */
function Lecture({ section, dossier, dossiers, fermer }: Omit<Props, "gerer" | "fermer" | "dossier"> & { dossier: Dossier; fermer: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EnTetePanneau surtitre={section.nom} teinte={dossier.couleur} fermer={() => fermer()} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 md:px-8">
        <h2 className="mt-1 text-[clamp(1.75rem,4.2vw,2.4rem)] font-light leading-[1.1] tracking-[-0.02em]">{dossier.nom}</h2>
        <div className="mt-5 flex items-center gap-3 text-lg font-light text-white">
          <CalendarRange className="size-5 text-cendre" />
          <span className="tabular-nums">{texteDates(dossier)}</span>
        </div>
        <p className="ml-8 text-sm text-cendre">
          {etatDossier(dossier) === "a_venir" ? `Commence ${echeance(dossier).toLowerCase()}` : echeance(dossier)} · {texteDuree(dossier)} au total
        </p>
        <Superposes dossiers={dossiers} dates={dossier} sauf={dossier.id} />
        {(dossier.chef || dossier.client || dossier.observations) && (
          <Rubrique libelle="Détails">
            <dl className="divide-y divide-white/[0.06] rounded-[18px] border border-white/[0.07] bg-white/[0.02]">
              {dossier.chef && <LigneDetail icone={<HardHat className="size-4" />} libelle="Chef d'équipe" valeur={dossier.chef.nom} />}
              {dossier.client && <LigneDetail icone={<UserRound className="size-4" />} libelle="Client" valeur={dossier.client} />}
              {dossier.observations && <LigneDetail icone={<NotebookPen className="size-4" />} libelle="Observations" valeur={dossier.observations} multiligne />}
            </dl>
          </Rubrique>
        )}
        <Meta dossier={dossier} />
      </div>
    </div>
  );
}

function texteDuree(d: Dates) {
  const n = joursDeTravail(d);
  // Un dossier prévu seulement un week-end : on compte ses jours tels quels.
  return n ? `${n} jour${n > 1 ? "s" : ""} de travail` : texteJours(dureeJours(d));
}

/** Les autres dossiers qui tombent en même temps. */
function Superposes({ dossiers, dates, sauf }: { dossiers: Dossier[]; dates: Dates; sauf?: string }) {
  const { debut, fin } = dates;
  const liste = useMemo(() => enMemeTemps(dossiers, { debut, fin }, sauf), [dossiers, debut, fin, sauf]);
  if (!liste.length) return null;
  return (
    <Rubrique libelle={`En même temps (${liste.length})`} icone={<Layers className="size-3.5" />}>
      <ul className="space-y-1.5">
        {liste.map((d) => (
          <li key={d.id} className="flex items-baseline gap-2.5 text-sm">
            <span className="size-2 shrink-0 rounded-full" style={{ background: d.couleur }} />
            <span className="min-w-0 flex-1 truncate text-brume">{d.nom}</span>
            <span className="shrink-0 text-xs tabular-nums text-cendre">{texteDates(d)}</span>
          </li>
        ))}
      </ul>
    </Rubrique>
  );
}

function Meta({ dossier }: { dossier: Dossier }) {
  return (
    <p className="mt-8 text-xs text-cendre">
      Créé par {nomAffiche(dossier.createur)}, le {versParis(dossier.cree_le).toFormat("d LLL yyyy")}
      {dossier.modifie_le !== dossier.cree_le && <> · modifié <span suppressHydrationWarning>{relatif(dossier.modifie_le)}</span></>}
    </p>
  );
}
