"use client";

import { useState, useTransition } from "react";
import { Mail, Send } from "lucide-react";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { EnTetePanneau, Panneau } from "@/components/ui/Panneau";
import { Rotor } from "@/components/ui/Chargement";
import { inviter } from "@/lib/admin/actions";
import type { Role, Section } from "@/lib/domaine/types";
import { SelecteurRole } from "./SelecteurRole";

export function PanneauInvitation({ sections, fermer }: { sections: Section[]; fermer: () => void }) {
  return (
    <Panneau fermer={fermer}>
      {({ fermer: demanderFermeture, marquerSale }) => <Formulaire sections={sections} fermer={demanderFermeture} marquerSale={marquerSale} />}
    </Panneau>
  );
}

function Formulaire({
  sections,
  fermer,
  marquerSale,
}: {
  sections: Section[];
  fermer: (forcer?: boolean) => void;
  marquerSale: (s: boolean) => void;
}) {
  const { notifier } = useNotifications();
  const [email, setEmail] = useState("");
  const [nom, setNom] = useState("");
  // Rôle choisi pour chaque section (aucun accès par défaut, sauf s'il n'y a qu'une section).
  const [roles, setRoles] = useState<Record<string, Role | null>>(sections.length === 1 ? { [sections[0].id]: "employe" } : {});
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, demarrer] = useTransition();

  const acces = Object.entries(roles)
    .filter(([, r]) => r !== null)
    .map(([sectionId, role]) => ({ sectionId, role: role as Role }));

  const modifier = <T,>(f: (v: T) => void) => (v: T) => {
    setErreur(null);
    marquerSale(true);
    f(v);
  };

  function envoyer(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return setErreur("Indiquez l'adresse email de la personne.");
    if (!acces.length) return setErreur("Choisissez au moins une section et un rôle.");
    demarrer(async () => {
      const r = await inviter({ email, nom, acces });
      if (!r.ok) return setErreur(r.erreur);
      marquerSale(false);
      notifier(r.message);
      fermer(true);
    });
  }

  return (
    <form onSubmit={envoyer} className="flex min-h-0 flex-1 flex-col" noValidate>
      <EnTetePanneau surtitre="Inviter une personne" fermer={() => fermer()} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 md:px-8">
        <h2 className="mt-1 text-[clamp(1.75rem,4.2vw,2.4rem)] font-light leading-[1.1] tracking-[-0.02em]">Qui rejoint l&apos;équipe ?</h2>
        <p className="mt-3 text-sm text-cendre">
          Un email d&apos;invitation part immédiatement. La personne choisit son mot de passe en cliquant sur le lien (valable 24 h).
        </p>

        <label className="mt-8 block">
          <span className="etiquette mb-2.5 block text-[0.68rem] text-cendre">Adresse email</span>
          <span className="relative block">
            <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-cendre" />
            <input
              type="email"
              required
              autoFocus
              autoComplete="off"
              inputMode="email"
              value={email}
              onChange={(e) => modifier(setEmail)(e.target.value)}
              placeholder="prenom.nom@exemple.fr"
              className="champ pl-11"
            />
          </span>
        </label>

        <label className="mt-5 block">
          <span className="etiquette mb-2.5 block text-[0.68rem] text-cendre">
            Nom <span className="normal-case tracking-normal text-[#5f5f66]">(facultatif, modifiable ensuite par la personne)</span>
          </span>
          <input value={nom} maxLength={80} onChange={(e) => modifier(setNom)(e.target.value)} placeholder="Prénom Nom" className="champ" />
        </label>

        <section className="mt-8">
          <h3 className="etiquette mb-1 text-[0.68rem] text-cendre">Accès aux sections</h3>
          <p className="mb-4 text-xs text-cendre">
            <span className="text-safran">Employé</span> : voit ses tâches. <span className="text-iris-vif">Responsable</span> : voit et gère toute la section.
          </p>
          <div className="divide-y divide-white/[0.06] rounded-[20px] border border-white/[0.07] bg-white/[0.02]">
            {sections.map((s) => (
              <div key={s.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <span className="flex items-center gap-2.5 text-[0.95rem]">
                  <span className="size-2 rounded-full" style={{ background: s.couleur }} />
                  <span>
                    {s.nom}
                    {s.genre === "dossiers" && <span className="block text-xs text-cendre">Employé : consulte. Responsable : gère.</span>}
                  </span>
                </span>
                <div className="sm:w-[19rem]">
                  <SelecteurRole
                    libelle={`Rôle dans ${s.nom}`}
                    valeur={roles[s.id] ?? null}
                    onChange={(r) => modifier(setRoles)((p) => ({ ...p, [s.id]: r }))}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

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
            {envoi ? <Rotor /> : <Send className="size-4" />}
            Envoyer l&apos;invitation
          </button>
        </div>
      </div>
    </form>
  );
}
