"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { Rotor } from "@/components/ui/Chargement";
import { ajouterGars } from "@/lib/domaine/mutations";
import { lireNoms } from "@/lib/domaine/pointage";
import type { Equipier } from "@/lib/domaine/types";

/** Noter un gars, ou toute l'équipe d'un coup (noms séparés par des virgules, ou une liste collée). */
export function AjoutGars({ equipiers, ajoute, premier = false }: { equipiers: Equipier[]; ajoute: () => Promise<unknown>; premier?: boolean }) {
  const [saisie, setSaisie] = useState("");
  const [message, setMessage] = useState<{ texte: string; erreur?: boolean } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const idMessage = useId();

  async function ajouter() {
    const { nouveaux, reviennent, dejaLa } = lireNoms(saisie, equipiers);
    if (envoi || !(nouveaux.length + reviennent.length + dejaLa.length)) return;
    if (nouveaux.some((n) => n.length > 80)) return setMessage({ texte: "Un nom fait 80 caractères au plus. Séparez les noms par des virgules.", erreur: true });
    setEnvoi(true);
    const r = await ajouterGars(nouveaux, reviennent);
    if (r.ok) await ajoute();
    setEnvoi(false);
    if (!r.ok) return setMessage({ texte: r.erreur, erreur: true });
    setSaisie("");
    const phrases = [
      nouveaux.length + reviennent.length > 0 && `Ajouté : ${[...nouveaux, ...reviennent.map((e) => e.nom)].join(", ")}.`,
      dejaLa.length > 0 && `Déjà dans la liste : ${dejaLa.map((e) => e.nom).join(", ")}.`,
    ];
    setMessage({ texte: phrases.filter(Boolean).join(" ") });
  }

  return (
    <div>
      <div className="flex items-start gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Nom du gars à ajouter</span>
          <textarea
            rows={premier ? 3 : 1}
            value={saisie}
            autoCapitalize="words"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="done"
            aria-describedby={idMessage}
            placeholder={premier ? "Karim Benali, Ali Haddad, Bruno…" : "Ajouter un gars"}
            onChange={(e) => {
              setSaisie(e.target.value);
              setMessage(null);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey) return;
              e.preventDefault();
              void ajouter();
            }}
            className="champ field-sizing-content block max-h-48 resize-none"
          />
        </label>
        <button type="button" onClick={ajouter} disabled={envoi || !saisie.trim()} className="bouton-principal min-h-12 shrink-0 px-5">
          {envoi ? <Rotor /> : <Plus className="size-4" />}
          Ajouter
        </button>
      </div>
      <p id={idMessage} role={message?.erreur ? "alert" : "status"} className={message?.erreur ? "mt-2 text-sm text-[#ffb3ba]" : "mt-2 text-xs text-cendre"}>
        {message?.texte ?? "Plusieurs d'un coup : séparez les noms par des virgules."}
      </p>
    </div>
  );
}
