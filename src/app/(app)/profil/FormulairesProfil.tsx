"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { messageErreur } from "@/lib/domaine/erreurs";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { Alerte } from "@/components/ui/Alerte";
import { ChampMotDePasse, JaugeMotDePasse } from "@/components/ui/ChampMotDePasse";
import { Rotor } from "@/components/ui/Chargement";
import { afficherTelephone, normaliserTelephone } from "@/lib/domaine/telephone";
import { ReglageNotifications } from "@/components/profil/ReglageNotifications";

export function FormulairesProfil({
  nomInitial,
  email,
  uid,
  telephoneInitial,
  smsActifsInitial,
}: {
  nomInitial: string;
  email: string;
  uid: string;
  telephoneInitial: string | null;
  smsActifsInitial: boolean;
}) {
  const router = useRouter();
  const { notifier } = useNotifications();
  const [nom, setNom] = useState(nomInitial);
  const [envoiNom, setEnvoiNom] = useState(false);
  const [mdp, setMdp] = useState("");
  const [envoiMdp, setEnvoiMdp] = useState(false);
  const [erreurMdp, setErreurMdp] = useState<string | null>(null);
  const [telephone, setTelephone] = useState(afficherTelephone(telephoneInitial));
  const [smsActifs, setSmsActifs] = useState(smsActifsInitial);
  const [envoiSms, setEnvoiSms] = useState(false);
  const [erreurSms, setErreurSms] = useState<string | null>(null);

  async function enregistrerNom(e: React.FormEvent) {
    e.preventDefault();
    if (!nom.trim()) return;
    setEnvoiNom(true);
    const { error } = await supabaseNavigateur().from("profils").update({ nom: nom.trim() }).eq("id", uid);
    setEnvoiNom(false);
    if (error) return notifier(messageErreur(error), "erreur");
    notifier("Nom enregistré");
    router.refresh();
  }

  async function enregistrerSms(e: React.FormEvent) {
    e.preventDefault();
    setErreurSms(null);
    const numero = telephone.trim() ? normaliserTelephone(telephone) : null;
    if (telephone.trim() && !numero) return setErreurSms("Ce numéro n'est pas valable. Exemple : 06 12 34 56 78.");
    setEnvoiSms(true);
    const { error } = await supabaseNavigateur()
      .from("coordonnees")
      .upsert({ profil_id: uid, telephone: numero, sms_actifs: smsActifs }, { onConflict: "profil_id" });
    setEnvoiSms(false);
    if (error) return setErreurSms(messageErreur(error));
    setTelephone(afficherTelephone(numero));
    notifier(numero ? (smsActifs ? "Numéro enregistré : vous recevrez les rappels urgents." : "Numéro enregistré, rappels SMS coupés.") : "Numéro retiré.");
    router.refresh();
  }

  async function changerMdp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulaire = e.currentTarget;
    const confirmation = String(new FormData(formulaire).get("confirmation"));
    setErreurMdp(null);
    if (mdp.length < 8) return setErreurMdp("Le mot de passe doit contenir au moins 8 caractères.");
    if (mdp !== confirmation) return setErreurMdp("Les deux mots de passe ne sont pas identiques.");
    setEnvoiMdp(true);
    const { error } = await supabaseNavigateur().auth.updateUser({ password: mdp });
    setEnvoiMdp(false);
    if (error) return setErreurMdp(messageErreur(error));
    setMdp("");
    formulaire.reset();
    notifier("Mot de passe modifié");
  }

  return (
    <div className="space-y-6 animate-apparition [animation-delay:200ms]">
      <form onSubmit={enregistrerNom} className="surface space-y-5 p-6 md:p-8">
        <h2 className="text-titre-s">Identité</h2>
        <div>
          <label htmlFor="nom" className="mb-2 block text-sm text-brume">
            Nom affiché
          </label>
          <input id="nom" value={nom} onChange={(e) => setNom(e.target.value)} className="champ" maxLength={80} autoComplete="name" />
        </div>
        <div>
          <p className="mb-2 text-sm text-brume">Email</p>
          <p className="champ flex items-center text-cendre">{email}</p>
        </div>
        <button type="submit" className="bouton-contour" disabled={envoiNom || nom.trim() === nomInitial}>
          {envoiNom && <Rotor />} Enregistrer le nom
        </button>
      </form>

      <ReglageNotifications />

      <form onSubmit={enregistrerSms} className="surface space-y-5 p-6 md:p-8" noValidate>
        <div>
          <h2 className="text-titre-s">Rappels par SMS (secours)</h2>
          <p className="mt-2 text-sm leading-relaxed text-cendre">
            Pour les tâches urgentes qui vous concernent, 24 h puis 1 h avant : un SMS seulement si aucune notification n&apos;a pu vous
            joindre. Votre numéro n&apos;est visible que par vous et l&apos;administrateur.
          </p>
        </div>
        {erreurSms && <Alerte ton="erreur">{erreurSms}</Alerte>}
        <div>
          <label htmlFor="telephone" className="mb-2 block text-sm text-brume">
            Numéro de portable
          </label>
          <input
            id="telephone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={telephone}
            onChange={(e) => setTelephone(e.target.value)}
            placeholder="06 12 34 56 78"
            className="champ"
            maxLength={25}
          />
        </div>
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
          <span className="text-[0.95rem]">Recevoir les rappels par SMS</span>
          <input type="checkbox" checked={smsActifs} onChange={(e) => setSmsActifs(e.target.checked)} className="size-5 accent-[#8052ff]" />
        </label>
        <button type="submit" className="bouton-contour" disabled={envoiSms}>
          {envoiSms && <Rotor />} Enregistrer
        </button>
      </form>

      <form onSubmit={changerMdp} className="surface space-y-5 p-6 md:p-8" noValidate>
        <h2 className="text-titre-s">Mot de passe</h2>
        {erreurMdp && <Alerte ton="erreur">{erreurMdp}</Alerte>}
        <div>
          <ChampMotDePasse libelle="Nouveau mot de passe" autoComplete="new-password" value={mdp} onChange={(e) => setMdp(e.target.value)} />
          <JaugeMotDePasse mdp={mdp} />
        </div>
        <ChampMotDePasse libelle="Confirmation" name="confirmation" autoComplete="new-password" />
        <button type="submit" className="bouton-contour" disabled={envoiMdp || !mdp}>
          {envoiMdp && <Rotor />} Changer le mot de passe
        </button>
      </form>
    </div>
  );
}
