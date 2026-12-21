"use client";

import Image from "next/image";
import { clsx } from "clsx";
import { useSyncExternalStore } from "react";
import { Download, Share } from "lucide-react";
import {
  banniereAAfficher,
  CLE_REPORT,
  detecterPlateforme,
  estInstallee,
  estReportee,
  type Banniere,
} from "@/lib/domaine/installation";

/**
 * « Installez MDCORP sur votre écran d'accueil ».
 *  - iPhone / iPad (Safari) : les étapes, car Safari ne propose jamais l'installation de lui-même ;
 *  - Android (Chrome) : un vrai bouton « Installer » ;
 *  - rien sur ordinateur, ni dans l'appli installée ; « Plus tard » la cache 7 jours.
 * Elle s'insère en haut de la page (pas en position fixe) : elle ne gêne ni la barre du bas, ni le bouton « + ».
 */

/** L'événement de Chrome qui permet d'afficher la fenêtre d'installation (absent des types du DOM). */
type InvitationInstallation = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const REQUETE_STANDALONE = "(display-mode: standalone)";
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((rappel) => rappel());

let invitation: InvitationInstallation | null = null;
/** « Plus tard » touché pendant cette visite (utile si le stockage local est bloqué). */
let fermee = false;

// Chrome peut proposer l'installation avant même l'affichage de la page : on écoute dès le chargement du code.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // pas la mini-barre de Chrome : notre bannière à la place
    invitation = e as InvitationInstallation;
    prevenir();
  });
  window.addEventListener("appinstalled", () => {
    invitation = null;
    prevenir();
  });
}

function lireReport(): string | null {
  try {
    return window.localStorage.getItem(CLE_REPORT);
  } catch {
    return null;
  }
}

function reporter() {
  fermee = true;
  try {
    window.localStorage.setItem(CLE_REPORT, String(Date.now()));
  } catch {
    // Stockage bloqué (navigation privée) : la bannière reste fermée pour cette visite.
  }
  prevenir();
}

async function installer() {
  const proposition = invitation;
  if (!proposition) return;
  invitation = null; // une proposition de Chrome ne sert qu'une fois
  prevenir();
  await proposition.prompt();
  const { outcome } = await proposition.userChoice;
  if (outcome === "dismissed") reporter();
}

function etat(): Banniere {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return banniereAAfficher({
    plateforme: detecterPlateforme(nav.userAgent, nav.maxTouchPoints),
    installee: estInstallee(nav.standalone, window.matchMedia(REQUETE_STANDALONE).matches),
    reportee: fermee || estReportee(lireReport(), Date.now()),
    installationProposee: invitation !== null,
  });
}

function abonner(rappel: () => void) {
  abonnes.add(rappel);
  const mq = window.matchMedia(REQUETE_STANDALONE);
  mq.addEventListener("change", rappel);
  return () => {
    abonnes.delete(rappel);
    mq.removeEventListener("change", rappel);
  };
}

function BoutonPartager() {
  return <Share className="mx-0.5 inline size-3.5 -translate-y-px text-white" aria-label="Partager" />;
}

function Etape({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-[0.68rem] font-semibold text-white">
        {n}
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

export function BanniereInstallation() {
  // Côté serveur, on ne connaît pas l'appareil : rien (la bannière apparaît une fois la page chargée).
  const banniere = useSyncExternalStore(abonner, etat, () => null);
  if (!banniere) return null;

  return (
    <section aria-labelledby="installation-titre" className="surface mb-6 p-4 animate-fondu md:p-5">
      <div className="flex gap-3.5">
        <Image src="/icones/icone-192.png" alt="" width={44} height={44} className="size-11 shrink-0 rounded-[11px]" />
        <div className="min-w-0 flex-1">
          <h2 id="installation-titre" className="text-[0.95rem] font-medium leading-snug text-white">
            Installez MDCORP sur votre écran d&apos;accueil
          </h2>
          {banniere === "android" ? (
            <p className="mt-1 text-[0.82rem] leading-relaxed text-brume">
              Le planning s&apos;ouvre alors en un geste, en plein écran, comme une vraie appli.
            </p>
          ) : (
            <ol className="mt-2.5 space-y-2 text-[0.82rem] leading-relaxed text-brume">
              {banniere === "ipad" ? (
                <>
                  <Etape n={1}>
                    Touchez le bouton Partager <BoutonPartager /> en haut de l&apos;écran (ou « ••• », puis « Partager »).
                  </Etape>
                  <Etape n={2}>Touchez « Sur l&apos;écran d&apos;accueil ».</Etape>
                </>
              ) : (
                <>
                  <Etape n={1}>
                    Touchez « ••• » en bas à droite (ou le bouton Partager <BoutonPartager /> sur les anciens iPhone).
                  </Etape>
                  <Etape n={2}>Touchez « Partager », puis « Sur l&apos;écran d&apos;accueil ».</Etape>
                </>
              )}
              <Etape n={3}>Touchez « Ajouter ».</Etape>
            </ol>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {banniere === "android" && (
              <button type="button" onClick={installer} className="bouton-principal">
                <Download className="size-4" aria-hidden="true" />
                Installer
              </button>
            )}
            {/* Sans bouton « Installer », « Plus tard » s'aligne sur le texte. */}
            <button type="button" onClick={reporter} className={clsx("bouton-fantome", banniere !== "android" && "-ml-3")}>
              Plus tard
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
