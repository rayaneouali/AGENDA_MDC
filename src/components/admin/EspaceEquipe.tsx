"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { clsx } from "clsx";
import { BellRing, MessageSquareOff, Pencil, Search, Send, ShieldCheck, Smartphone, UserCheck, UserPlus, UserX } from "lucide-react";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { Avatar } from "@/components/ui/Avatar";
import { Rotor } from "@/components/ui/Chargement";
import { changerActivation, changerRole, changerTelephone, renvoyerInvitation, type ResultatAdmin } from "@/lib/admin/actions";
import type { Equipe, Membre } from "@/lib/admin/equipe";
import { versParis } from "@/lib/domaine/dates";
import { nomAffiche } from "@/lib/domaine/libelles";
import { afficherTelephone, normaliserTelephone } from "@/lib/domaine/telephone";
import type { Role } from "@/lib/domaine/types";
import { estAssistant } from "@/lib/assistant/cle";
import { AccesAssistant } from "./AccesAssistant";
import { PanneauInvitation } from "./PanneauInvitation";
import { SelecteurRole } from "./SelecteurRole";

type Filtre = "tous" | "actifs" | "attente" | "desactives";
type Changement =
  | { type: "role"; profilId: string; sectionId: string; role: Role | null }
  | { type: "actif"; profilId: string; actif: boolean }
  | { type: "telephone"; profilId: string; telephone: string | null };

function appliquer(membres: Membre[], c: Changement): Membre[] {
  return membres.map((m) => {
    if (m.id !== c.profilId) return m;
    if (c.type === "actif") return { ...m, actif: c.actif };
    if (c.type === "telephone") return { ...m, telephone: c.telephone };
    const acces = { ...m.acces };
    if (c.role === null) delete acces[c.sectionId];
    else acces[c.sectionId] = c.role;
    return { ...m, acces };
  });
}

export function EspaceEquipe({ equipe }: { equipe: Equipe }) {
  // Une colonne par section (Opérationnel, Bureau, Projets parallèles, Dossiers).
  const { sections, moiId } = equipe;
  const { notifier } = useNotifications();
  const [tous, appliquerOptimiste] = useOptimistic(equipe.membres, appliquer);
  // L'assistant a son propre encadré, en bas : ce n'est pas une personne de l'équipe.
  const membres = useMemo(() => tous.filter((m) => !estAssistant(m)), [tous]);
  const assistant = tous.find(estAssistant) ?? null;
  const [, demarrer] = useTransition();
  const [enCours, setEnCours] = useState<string | null>(null);
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [invitation, setInvitation] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const compte = useMemo(
    () => ({
      tous: membres.length,
      actifs: membres.filter((m) => m.actif && !m.en_attente).length,
      attente: membres.filter((m) => m.actif && m.en_attente).length,
      desactives: membres.filter((m) => !m.actif).length,
    }),
    [membres],
  );

  const visibles = membres.filter((m) => {
    const q = recherche.trim().toLowerCase();
    if (q && !`${m.nom ?? ""} ${m.email}`.toLowerCase().includes(q)) return false;
    if (filtre === "actifs") return m.actif && !m.en_attente;
    if (filtre === "attente") return m.actif && m.en_attente;
    if (filtre === "desactives") return !m.actif;
    return true;
  });

  function executer(cle: string, changement: Changement | null, action: () => Promise<ResultatAdmin>) {
    setEnCours(cle);
    demarrer(async () => {
      if (changement) appliquerOptimiste(changement);
      const r = await action();
      setEnCours(null);
      notifier(r.ok ? r.message : r.erreur, r.ok ? "succes" : "erreur");
    });
  }

  const roleChange = (m: Membre, sectionId: string, role: Role | null) =>
    executer(`${m.id}:${sectionId}`, { type: "role", profilId: m.id, sectionId, role }, () => changerRole(m.id, sectionId, role));

  const activation = (m: Membre, actif: boolean) => {
    setConfirmation(null);
    executer(`${m.id}:actif`, { type: "actif", profilId: m.id, actif }, () => changerActivation(m.id, actif));
  };

  const renvoyer = (m: Membre) => executer(`${m.id}:invitation`, null, () => renvoyerInvitation(m.id));

  const telephone = (m: Membre, saisie: string) =>
    executer(`${m.id}:telephone`, { type: "telephone", profilId: m.id, telephone: saisie.trim() ? normaliserTelephone(saisie) : null }, () =>
      changerTelephone(m.id, saisie),
    );

  const colonnes = `minmax(17rem,1.3fr) repeat(${sections.length}, minmax(13.5rem,1fr)) 14rem`;

  return (
    <div className="animate-apparition">
      {/* En-tête */}
      <div className="mb-8 flex flex-col gap-6 md:mb-12 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="etiquette flex items-center gap-2 text-safran">
            <ShieldCheck className="size-3.5" />
            Administration
          </p>
          <h1 className="titre-lumineux mt-3 text-titre-xl font-light">Équipe</h1>
          <p className="mt-3 text-brume">
            {compte.actifs} {compte.actifs > 1 ? "personnes actives" : "personne active"}
            {compte.attente > 0 && <> · {compte.attente} invitation{compte.attente > 1 ? "s" : ""} en attente</>}
            {compte.desactives > 0 && <> · {compte.desactives} désactivé{compte.desactives > 1 ? "s" : ""}</>}
            {" · "}
            {sections.length} section{sections.length > 1 ? "s" : ""}
          </p>
        </div>
        <button type="button" onClick={() => setInvitation(true)} className="bouton-principal self-start md:self-auto">
          <UserPlus className="size-4" />
          Inviter une personne
        </button>
      </div>

      {/* Recherche + filtres */}
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <label className="relative md:w-80">
          <span className="sr-only">Rechercher</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-cendre" />
          <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher un nom ou un email" className="champ min-h-11 rounded-full pl-11" />
        </label>
        <div className="flex gap-1 overflow-x-auto rounded-full border border-white/[0.07] bg-white/[0.03] p-1">
          {(
            [
              ["tous", "Tous"],
              ["actifs", "Actifs"],
              ["attente", "En attente"],
              ["desactives", "Désactivés"],
            ] as [Filtre, string][]
          ).map(([f, libelle]) => (
            <button
              key={f}
              type="button"
              onClick={() => setFiltre(f)}
              aria-pressed={filtre === f}
              className={clsx(
                "flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[0.8rem] font-medium transition-all",
                filtre === f ? "bg-white text-black" : "text-cendre hover:text-white",
              )}
            >
              {libelle}
              <span className={clsx("tabular-nums", filtre === f ? "text-black/50" : "text-[#5f5f66]")}>{compte[f]}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tableau (ordinateur) */}
      <div className="hidden overflow-x-auto rounded-[24px] border border-white/[0.07] bg-nuit-1/80 md:block">
        <div style={{ minWidth: `calc(17rem + ${sections.length} * 13.5rem + 14rem + ${sections.length + 1}rem + 3rem)` }}>
          <div className="grid items-center gap-4 border-b border-white/[0.06] px-6 py-4" style={{ gridTemplateColumns: colonnes }}>
            <span className="etiquette text-[0.66rem] text-cendre">Personne</span>
            {sections.map((s) => (
              <span key={s.id} className="etiquette flex items-center gap-2 text-[0.66rem] text-brume">
                <span className="size-2 rounded-full" style={{ background: s.couleur }} />
                {s.nom}
                <span className="font-normal tracking-normal text-[#5f5f66]">{membres.filter((m) => m.acces[s.id]).length}</span>
              </span>
            ))}
            <span className="etiquette text-right text-[0.66rem] text-cendre">Compte</span>
          </div>

          {visibles.map((m) => (
            <div
              key={m.id}
              className={clsx(
                "grid items-center gap-4 border-b border-white/[0.04] px-6 py-4 transition-colors last:border-b-0 hover:bg-white/[0.015]",
                !m.actif && "opacity-55",
              )}
              style={{ gridTemplateColumns: colonnes }}
            >
              <Identite m={m} moi={m.id === moiId} onTelephone={(s) => telephone(m, s)} enCours={enCours === `${m.id}:telephone`} />
              {sections.map((s) =>
                m.est_admin ? (
                  <span key={s.id} className="text-xs text-cendre">
                    Accès complet (admin)
                  </span>
                ) : (
                  <SelecteurRole
                    key={s.id}
                    libelle={`Rôle de ${nomAffiche(m)} dans ${s.nom}`}
                    valeur={m.acces[s.id] ?? null}
                    enCours={enCours === `${m.id}:${s.id}`}
                    onChange={(r) => roleChange(m, s.id, r)}
                  />
                ),
              )}
              <ActionsCompte
                m={m}
                moi={m.id === moiId}
                enCours={enCours}
                confirmation={confirmation === m.id}
                demanderConfirmation={() => setConfirmation(m.id)}
                annulerConfirmation={() => setConfirmation(null)}
                activation={activation}
                renvoyer={renvoyer}
              />
            </div>
          ))}
          {visibles.length === 0 && <p className="px-6 py-10 text-center text-cendre">Personne ne correspond à cette recherche.</p>}
        </div>
      </div>

      {/* Cartes (téléphone) */}
      <div className="space-y-3 md:hidden">
        {visibles.map((m) => (
          <div key={m.id} className={clsx("rounded-[22px] border border-white/[0.07] bg-nuit-1 p-4", !m.actif && "opacity-60")}>
            <Identite m={m} moi={m.id === moiId} onTelephone={(s) => telephone(m, s)} enCours={enCours === `${m.id}:telephone`} />
            {!m.est_admin && (
              <div className="mt-4 space-y-3">
                {sections.map((s) => (
                  <div key={s.id}>
                    <span className="mb-1.5 flex items-center gap-2 text-xs text-cendre">
                      <span className="size-1.5 rounded-full" style={{ background: s.couleur }} />
                      {s.nom}
                    </span>
                    <SelecteurRole
                      libelle={`Rôle de ${nomAffiche(m)} dans ${s.nom}`}
                      valeur={m.acces[s.id] ?? null}
                      enCours={enCours === `${m.id}:${s.id}`}
                      onChange={(r) => roleChange(m, s.id, r)}
                    />
                  </div>
                ))}
              </div>
            )}
            {m.id !== moiId && (
            <div className="mt-4 border-t border-white/[0.06] pt-3">
              <ActionsCompte
                m={m}
                moi={m.id === moiId}
                enCours={enCours}
                confirmation={confirmation === m.id}
                demanderConfirmation={() => setConfirmation(m.id)}
                annulerConfirmation={() => setConfirmation(null)}
                activation={activation}
                renvoyer={renvoyer}
                aGauche
              />
            </div>
            )}
          </div>
        ))}
        {visibles.length === 0 && <p className="py-10 text-center text-cendre">Personne ne correspond à cette recherche.</p>}
      </div>

      <AccesAssistant assistant={assistant} couper={() => assistant && activation(assistant, false)} />

      <p className="mt-6 text-xs leading-relaxed text-[#6b6b73]">
        Le statut d&apos;administrateur ne se donne pas depuis l&apos;application (voir le README, « Créer le premier admin »). Les comptes ne sont jamais
        supprimés : un compte désactivé ne peut plus se connecter et ne voit plus rien, mais ses tâches restent. Dans « Dossiers », un employé
        consulte la frise ; un responsable crée, modifie et supprime les dossiers.
      </p>

      {invitation && <PanneauInvitation sections={sections} fermer={() => setInvitation(false)} />}
    </div>
  );
}

function Identite({ m, moi, onTelephone, enCours }: { m: Membre; moi: boolean; onTelephone: (saisie: string) => void; enCours: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar personne={m} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="truncate text-[0.95rem] text-white">{nomAffiche(m)}</span>
          {moi && <Etiquette className="bg-white/10 text-brume">Vous</Etiquette>}
          {m.est_admin && <Etiquette className="bg-gradient-to-r from-iris to-[#15846e] text-white">Admin</Etiquette>}
          {!m.actif && <Etiquette className="border border-corail/50 text-[#ff8f9a]">Désactivé</Etiquette>}
          {m.actif && m.en_attente && <Etiquette className="border border-safran/50 text-safran">Invitation en attente</Etiquette>}
        </div>
        <p className="truncate text-xs text-cendre">
          {m.email}
          {m.derniere_connexion
            ? ` · vu le ${versParis(m.derniere_connexion).toFormat("d LLL")}`
            : m.invite_le
              ? ` · invité le ${versParis(m.invite_le).toFormat("d LLL")}`
              : ""}
        </p>
        <Telephone m={m} onEnregistrer={onTelephone} enCours={enCours} />
        {m.notifications && (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-[#a8f0d9]">
            <BellRing className="size-3.5" aria-hidden="true" />
            Notifications activées
          </p>
        )}
      </div>
    </div>
  );
}

/** Numéro de portable pour les rappels SMS : affiché, et modifiable en un clic par l'admin. */
function Telephone({ m, onEnregistrer, enCours }: { m: Membre; onEnregistrer: (saisie: string) => void; enCours: boolean }) {
  const [edition, setEdition] = useState(false);
  const [saisie, setSaisie] = useState("");
  const [erreur, setErreur] = useState(false);

  if (edition) {
    const valider = () => {
      if (saisie.trim() && !normaliserTelephone(saisie)) return setErreur(true);
      setEdition(false);
      if ((saisie.trim() ? normaliserTelephone(saisie) : null) !== m.telephone) onEnregistrer(saisie);
    };
    return (
      <form
        className="mt-1.5 flex items-center gap-1.5 animate-fondu"
        onSubmit={(e) => {
          e.preventDefault();
          valider();
        }}
      >
        <input
          autoFocus
          type="tel"
          inputMode="tel"
          value={saisie}
          onChange={(e) => {
            setSaisie(e.target.value);
            setErreur(false);
          }}
          onKeyDown={(e) => e.key === "Escape" && setEdition(false)}
          placeholder="06 12 34 56 78"
          aria-label={`Portable de ${nomAffiche(m)}`}
          aria-invalid={erreur}
          className={clsx("champ min-h-8 w-40 rounded-full px-3 py-1 text-xs", erreur && "border-corail/70")}
        />
        <button type="submit" className="rounded-full bg-white px-2.5 py-1 text-[0.7rem] font-semibold text-black">
          OK
        </button>
        <button type="button" onClick={() => setEdition(false)} className="px-1 text-[0.7rem] text-cendre hover:text-white">
          Annuler
        </button>
      </form>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setSaisie(afficherTelephone(m.telephone));
        setErreur(false);
        setEdition(true);
      }}
      className="group mt-1 inline-flex items-center gap-1.5 text-xs text-cendre transition hover:text-white"
      title={m.telephone ? "Modifier le numéro (rappels SMS)" : "Ajouter un numéro pour les rappels SMS"}
    >
      {m.telephone && !m.sms_actifs ? <MessageSquareOff className="size-3.5" /> : <Smartphone className="size-3.5" />}
      {enCours ? (
        <Rotor className="size-3" />
      ) : m.telephone ? (
        <>
          <span className="tabular-nums">{afficherTelephone(m.telephone)}</span>
          {!m.sms_actifs && <span className="text-[#5f5f66]">· SMS coupés par la personne</span>}
        </>
      ) : (
        <span className="text-[#5f5f66]">Ajouter un portable (SMS)</span>
      )}
      <Pencil className="size-3 opacity-0 transition group-hover:opacity-100" />
    </button>
  );
}

function Etiquette({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={clsx("rounded-full px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-[0.1em]", className)}>{children}</span>;
}

function ActionsCompte({
  m,
  moi,
  enCours,
  confirmation,
  demanderConfirmation,
  annulerConfirmation,
  activation,
  renvoyer,
  aGauche,
}: {
  m: Membre;
  moi: boolean;
  enCours: string | null;
  confirmation: boolean;
  demanderConfirmation: () => void;
  annulerConfirmation: () => void;
  activation: (m: Membre, actif: boolean) => void;
  renvoyer: (m: Membre) => void;
  aGauche?: boolean;
}) {
  if (moi) return <span className={clsx("block text-xs text-[#5f5f66]", !aGauche && "text-right")}>—</span>;

  if (confirmation) {
    return (
      <div className={clsx("flex flex-wrap items-center gap-2 animate-fondu", !aGauche && "justify-end")}>
        <span className="text-xs text-brume">Désactiver ?</span>
        <button type="button" onClick={() => activation(m, false)} className="rounded-full bg-corail px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110">
          Oui
        </button>
        <button type="button" onClick={annulerConfirmation} className="rounded-full px-3 py-1.5 text-xs text-cendre hover:bg-white/5 hover:text-white">
          Non
        </button>
      </div>
    );
  }

  const occupe = enCours === `${m.id}:actif` || enCours === `${m.id}:invitation`;
  return (
    <div className={clsx("flex flex-wrap items-center gap-1", !aGauche && "justify-end")}>
      {occupe && <Rotor className="mr-1 size-3.5 text-cendre" />}
      {m.actif && m.en_attente && (
        <button type="button" disabled={occupe} onClick={() => renvoyer(m)} className="bouton-fantome min-h-9 px-3 text-xs" title="Renvoyer l'email d'invitation">
          <Send className="size-3.5" />
          Renvoyer
        </button>
      )}
      {m.actif ? (
        <button
          type="button"
          disabled={occupe}
          onClick={demanderConfirmation}
          className="bouton-fantome min-h-9 px-3 text-xs hover:text-[#ff8f9a]"
          title="Désactiver le compte"
        >
          <UserX className="size-3.5" />
          Désactiver
        </button>
      ) : (
        <button type="button" disabled={occupe} onClick={() => activation(m, true)} className="bouton-fantome min-h-9 px-3 text-xs hover:text-menthe" title="Réactiver le compte">
          <UserCheck className="size-3.5" />
          Réactiver
        </button>
      )}
    </div>
  );
}
