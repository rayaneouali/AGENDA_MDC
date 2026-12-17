"use client";

import { useCallback, useMemo, useState } from "react";
import { clsx } from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { AlarmClockOff, CalendarRange, Coffee, Flame, Sparkles } from "lucide-react";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { useEditeurTache } from "@/components/taches/EditeurTache";
import { useChangementsTaches } from "@/components/taches/useChangementsTaches";
import { CarteTache } from "@/components/taches/CarteTache";
import { Legende, PuceSection } from "@/components/taches/Marqueurs";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { tachesAccueil, type Accueil } from "@/lib/domaine/requetes";
import { jourRelatif, versParis } from "@/lib/domaine/dates";
import { sectionsCreables } from "@/lib/domaine/regles";
import type { Tache } from "@/lib/domaine/types";

function pluriel(n: number, un: string, plusieurs: string) {
  return `${n} ${n > 1 ? plusieurs : un}`;
}

function resume(a: Accueil) {
  const morceaux: string[] = [];
  if (a.urgentes.length) morceaux.push(pluriel(a.urgentes.length, "urgence à traiter", "urgences à traiter"));
  if (a.manquees.length) morceaux.push(pluriel(a.manquees.length, "tâche manquée", "tâches manquées"));
  if (a.prochaines.length) morceaux.push(pluriel(a.prochaines.length, "tâche dans les 7 prochains jours", "tâches dans les 7 prochains jours"));
  if (!morceaux.length) return "Rien d'urgent, rien en retard, rien de prévu cette semaine. Belle journée.";
  const fin = morceaux.pop();
  return `${morceaux.length ? `${morceaux.join(", ")} et ${fin}` : fin}.`;
}

/** Regroupe les prochaines tâches par jour (heure de Paris). */
function parJour(taches: Tache[]) {
  const groupes = new Map<string, Tache[]>();
  for (const t of taches) {
    const cle = versParis(t.debut).toFormat("yyyy-LL-dd");
    groupes.set(cle, [...(groupes.get(cle) ?? []), t]);
  }
  return [...groupes.entries()];
}

export function TableauAccueil({ initial, prenom }: { initial: Accueil; prenom: string }) {
  const ctx = useContexte();
  const { creer } = useEditeurTache();
  const [accueil, setAccueil] = useState(initial);
  const montrerSection = ctx.moi.est_admin || ctx.sections.length > 1;

  const recharger = useCallback(async () => {
    try {
      setAccueil(await tachesAccueil(supabaseNavigateur()));
    } catch {
      /* hors ligne : on garde l'affichage actuel */
    }
  }, []);
  useChangementsTaches(recharger);

  const jours = useMemo(() => parJour(accueil.prochaines), [accueil.prochaines]);
  const aujourdhui = versParis(accueil.calculeLe);
  const duJour = accueil.prochaines.filter((t) => versParis(t.debut).hasSame(aujourdhui, "day"));
  // Sous chaque compteur, la part de chaque section (seulement si l'on en voit plusieurs).
  const repartition = ctx.sections.length > 1;

  const stats = [
    { id: "urgentes", libelle: "Urgentes", court: "Urgentes", taches: accueil.urgentes, couleur: "#ff4d5e", icone: Flame },
    { id: "manquees", libelle: "Manquées", court: "Manquées", taches: accueil.manquees, couleur: "#ff8f9a", icone: AlarmClockOff },
    { id: "prochaines", libelle: "Aujourd'hui", court: "Auj.", taches: duJour, couleur: "#8052ff", icone: Sparkles },
    { id: "prochaines", libelle: "7 prochains jours", court: "7 jours", taches: accueil.prochaines, couleur: "#ffb829", icone: CalendarRange },
  ];

  return (
    <div>
      {/* Bonjour */}
      <section className="relative pb-10 pt-4 md:pb-16 md:pt-10">
        <p className="etiquette text-safran animate-apparition first-letter:uppercase">{aujourdhui.toFormat("cccc d LLLL")}</p>
        <h1 className="mt-5 text-display font-light titre-lumineux animate-apparition [animation-delay:80ms]">
          Bonjour,
          <br className="md:hidden" /> {prenom}.
        </h1>
        <p className="mt-6 max-w-2xl text-lg font-light text-brume animate-apparition [animation-delay:160ms] md:text-xl">{resume(accueil)}</p>

        <div className="mt-8 grid grid-cols-4 gap-2 md:mt-14 md:gap-4">
          {stats.map((s, i) => (
            <a
              key={s.libelle}
              href={`#${s.id}`}
              style={{ animationDelay: `${220 + i * 70}ms` }}
              className="group relative overflow-hidden rounded-[18px] border border-white/[0.07] bg-white/[0.02] px-3 py-3.5 transition-all duration-300 animate-apparition hover:-translate-y-0.5 hover:border-white/15 md:rounded-[22px] md:p-6"
            >
              <span
                aria-hidden="true"
                className="absolute -right-10 -top-10 size-32 rounded-full opacity-25 blur-3xl transition-opacity duration-500 group-hover:opacity-60"
                style={{ background: s.couleur }}
              />
              <s.icone className="relative hidden size-4 md:block" style={{ color: s.couleur }} />
              <span className="relative block text-[2rem] font-extralight leading-none tracking-[-0.04em] text-white tabular-nums md:mt-5 md:text-[4rem]">
                {/* Le nombre « monte » de 0 à sa valeur (voir .compteur dans globals.css). */}
                <span className="compteur" style={{ "--n": s.taches.length, animationDelay: `${260 + i * 70}ms` } as React.CSSProperties} aria-hidden="true" />
                <span className="sr-only">{s.taches.length}</span>
              </span>
              <span className="relative mt-1.5 flex items-center gap-1.5 text-[0.7rem] text-cendre md:mt-2 md:text-[0.8rem]">
                <span className="size-1.5 shrink-0 rounded-full md:hidden" style={{ background: s.couleur }} />
                <span className="md:hidden">{s.court}</span>
                <span className="hidden md:inline">{s.libelle}</span>
              </span>
              {repartition && <Repartition taches={s.taches} delai={420 + i * 70} />}
            </a>
          ))}
        </div>
      </section>

      {/* Urgentes */}
      <Rubrique id="urgentes" titre="Urgentes" nombre={accueil.urgentes.length} teinte="#ff4d5e" sousTitre="Non terminées, à traiter en priorité.">
        {accueil.urgentes.length ? (
          <GrilleTaches taches={accueil.urgentes}>
            {(t, i) => <CarteTache key={t.id + t.modifie_le} tache={t} moment="jour" montrerSection={montrerSection} index={i} />}
          </GrilleTaches>
        ) : (
          <Vide icone={<Coffee className="size-5" />}>Aucune urgence. Tout est sous contrôle.</Vide>
        )}
      </Rubrique>

      {/* Manquées */}
      <Rubrique id="manquees" titre="Manquées" nombre={accueil.manquees.length} teinte="#ff8f9a" sousTitre="L'heure est passée et la tâche est toujours « à faire ».">
        {accueil.manquees.length ? (
          <GrilleTaches taches={accueil.manquees}>
            {(t, i) => <CarteTache key={t.id + t.modifie_le} tache={t} moment="retard" montrerSection={montrerSection} index={i} />}
          </GrilleTaches>
        ) : (
          <Vide icone={<Sparkles className="size-5" />}>Aucune tâche oubliée. Bravo.</Vide>
        )}
      </Rubrique>

      {/* Prochaines */}
      <Rubrique id="prochaines" titre="Prochaines tâches" nombre={accueil.prochaines.length} teinte="#8052ff" sousTitre="Aujourd'hui et les 7 jours suivants." legende>
        {jours.length ? (
          <div className="space-y-10">
            {jours.map(([cle, taches]) => (
              <div key={cle}>
                <h3 className="mb-4 flex items-baseline gap-3">
                  <span className="text-titre-s font-light text-white first-letter:uppercase">{jourRelatif(taches[0].debut)}</span>
                  <span className="text-sm text-cendre">{versParis(taches[0].debut).toFormat("d LLLL")}</span>
                </h3>
                <GrilleTaches taches={taches}>
                  {(t, i) => <CarteTache key={t.id + t.modifie_le} tache={t} montrerSection={montrerSection} index={i} />}
                </GrilleTaches>
              </div>
            ))}
          </div>
        ) : (
          <Vide icone={<CalendarRange className="size-5" />}>
            Rien de prévu pour les 7 prochains jours.
            {sectionsCreables(ctx).length > 0 && (
              <button type="button" onClick={() => creer()} className="ml-2 font-medium text-iris-vif hover:underline">
                Ajouter une tâche
              </button>
            )}
          </Vide>
        )}
      </Rubrique>
    </div>
  );
}

function Rubrique({
  id,
  titre,
  nombre,
  teinte,
  sousTitre,
  legende,
  children,
}: {
  id: string;
  titre: string;
  nombre: number;
  teinte: string;
  sousTitre: string;
  legende?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-28 border-t border-white/[0.06] py-10 md:py-14">
      <div className="mb-6 flex flex-col gap-3 md:mb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="flex items-center gap-4 text-titre-l font-light text-white">
            {titre}
            <span
              className={clsx("inline-flex h-9 min-w-9 items-center justify-center rounded-full px-3 text-base font-medium tabular-nums", nombre ? "text-black" : "bg-white/5 text-cendre")}
              style={nombre ? { background: teinte } : undefined}
            >
              {nombre}
            </span>
          </h2>
          <p className="mt-2 text-sm text-cendre">{sousTitre}</p>
        </div>
        {legende && (
          <div className="flex flex-col gap-2 md:items-end">
            <LegendeSections />
            <Legende />
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

/** Part de chaque section dans un compteur : une barre aux couleurs des sections. */
function Repartition({ taches, delai }: { taches: Tache[]; delai: number }) {
  const ctx = useContexte();
  const parts = ctx.sections.map((s) => ({ ...s, n: taches.filter((t) => t.section_id === s.id).length })).filter((p) => p.n > 0);
  return (
    <span className="relative mt-3 flex h-1 w-full gap-0.5 overflow-hidden rounded-full bg-white/[0.06] md:mt-5 md:h-1.5">
      {parts.map((p) => (
        <span
          key={p.id}
          title={`${p.nom} : ${p.n}`}
          className="repartition-segment h-full rounded-full"
          style={{ flexGrow: p.n, background: p.couleur, animationDelay: `${delai}ms` }}
        />
      ))}
      {parts.length > 0 && <span className="sr-only">dont {parts.map((p) => `${p.nom} ${p.n}`).join(", ")}</span>}
    </span>
  );
}

/** Couleurs des sections visibles (seulement quand on en voit plusieurs). */
function LegendeSections() {
  const ctx = useContexte();
  if (ctx.sections.length < 2) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-brume">
      {ctx.sections.map((s) => (
        <span key={s.id} className="inline-flex items-center gap-2">
          <PuceSection couleur={s.couleur} />
          {s.nom}
        </span>
      ))}
    </div>
  );
}

/**
 * Grille de cartes animée : quand une tâche quitte la liste (terminée, plus
 * urgente…), sa carte s'efface et les autres glissent pour combler la place ;
 * une tâche qui arrive apparaît en douceur. Au premier affichage, les cartes
 * gardent leur apparition en cascade (CSS).
 */
function GrilleTaches({ taches, children }: { taches: Tache[]; children: (t: Tache, i: number) => React.ReactNode }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 md:gap-4">
      <AnimatePresence initial={false} mode="popLayout">
        {taches.map((t, i) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.22 } }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            {children(t, i)}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function Vide({ icone, children }: { icone: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 rounded-[22px] border border-dashed border-white/10 px-5 py-6 text-brume">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/5 text-cendre">{icone}</span>
      <p className="text-[0.95rem]">{children}</p>
    </div>
  );
}
