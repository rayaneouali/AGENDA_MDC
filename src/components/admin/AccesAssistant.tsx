"use client";

import { useState, useTransition } from "react";
import { Check, Copy, KeyRound, Sparkles } from "lucide-react";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { Rotor } from "@/components/ui/Chargement";
import { creerCleAssistant } from "@/lib/admin/actions";
import type { Membre } from "@/lib/admin/equipe";

/** La clé qui permet à une conversation Claude de tenir l'agenda : la créer, la remplacer, la couper. */
export function AccesAssistant({ assistant, couper }: { assistant: Membre | null; couper: () => void }) {
  const { notifier } = useNotifications();
  const [cle, setCle] = useState<string | null>(null);
  const [copiee, setCopiee] = useState(false);
  const [question, setQuestion] = useState<"remplacer" | "couper" | null>(null);
  const [envoi, demarrer] = useTransition();
  const ouvert = !!assistant?.actif;

  function creer() {
    setQuestion(null);
    demarrer(async () => {
      const r = await creerCleAssistant();
      if (!r.ok) return notifier(r.erreur, "erreur");
      setCopiee(false);
      setCle(r.cle);
    });
  }

  async function copier() {
    try {
      await navigator.clipboard.writeText(cle!);
      setCopiee(true);
    } catch {
      notifier("Copie impossible : sélectionnez la clé et copiez-la à la main.", "erreur");
    }
  }

  return (
    <section aria-labelledby="titre-assistant" className="mt-8 rounded-[24px] border border-white/[0.07] bg-nuit-1/80 p-5 md:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <h2 id="titre-assistant" className="flex items-center gap-2 text-lg font-light">
            <Sparkles className="size-4 text-cendre" aria-hidden="true" />
            Accès de Claude
            <span className={ouvert ? "rounded-full bg-menthe/15 px-2.5 py-0.5 text-xs text-[#a8f0d9]" : "rounded-full bg-white/[0.06] px-2.5 py-0.5 text-xs text-cendre"}>{ouvert ? "Ouvert" : "Fermé"}</span>
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-cendre">
            Une conversation Claude peut tenir l&apos;agenda comme vous : voir, ajouter, modifier et supprimer les tâches, les dossiers et les jours des gars. Elle ne gère ni
            l&apos;équipe ni les accès. Ce qu&apos;elle ajoute est signé « Claude (assistant) ».
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {question ? (
            <>
              <span className="text-sm text-brume">{question === "couper" ? "Couper l'accès ?" : "L'ancienne clé ne marchera plus. Continuer ?"}</span>
              <button
                type="button"
                onClick={() => {
                  if (question === "remplacer") return creer();
                  setQuestion(null);
                  setCle(null);
                  couper();
                }}
                className="bouton-contour"
              >
                Oui
              </button>
              <button type="button" onClick={() => setQuestion(null)} className="bouton-fantome">
                Non
              </button>
            </>
          ) : (
            <>
              <button type="button" disabled={envoi} onClick={() => (ouvert ? setQuestion("remplacer") : creer())} className="bouton-contour">
                {envoi ? <Rotor /> : <KeyRound className="size-4" />}
                {ouvert ? "Nouvelle clé" : "Créer la clé"}
              </button>
              {ouvert && (
                <button type="button" onClick={() => setQuestion("couper")} className="bouton-fantome hover:text-[#ff8f9a]">
                  Couper l&apos;accès
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {cle && (
        <div className="mt-5 rounded-[18px] border border-white/15 bg-white/[0.04] p-4 animate-fondu">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input readOnly aria-label="Clé d'accès" value={cle} onFocus={(e) => e.target.select()} className="champ min-w-0 flex-1 font-mono text-xs" />
            <button type="button" onClick={copier} className="bouton-principal shrink-0">
              {copiee ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copiee ? "Copiée" : "Copier"}
            </button>
          </div>
          <p role="status" className="mt-3 text-sm leading-relaxed text-brume">
            Collez-la dans la <strong className="font-medium text-white">fenêtre sécurisée</strong> que Claude vous ouvre, jamais dans un message. Elle ne sera plus affichée ici.
          </p>
        </div>
      )}
    </section>
  );
}
