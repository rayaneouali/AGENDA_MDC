"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { clsx } from "clsx";
import { AfficheRayonnage } from "./AfficheRayonnage";
import type { Vue } from "./geometrie";

/** three.js et la scène ne sont téléchargés que lorsqu'on en a besoin. */
const SceneRayonnage = dynamic(() => import("./SceneRayonnage"), { ssr: false });

/** Couleurs des 3 sections, pour les pages sans session (connexion). */
const COULEURS_SECTIONS = ["#8052ff", "#4c9dff", "#2fcf9b"];

const REQUETE_REDUIT = "(prefers-reduced-motion: reduce)";
const abonnerReduit = (rappel: () => void) => {
  const mq = window.matchMedia(REQUETE_REDUIT);
  mq.addEventListener("change", rappel);
  return () => mq.removeEventListener("change", rappel);
};
const mouvementReduit = () => window.matchMedia(REQUETE_REDUIT).matches;

function webglDisponible() {
  try {
    const toile = document.createElement("canvas");
    return !!(toile.getContext("webgl2") ?? toile.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Téléphone ou tablette tactile : version légère de la scène. */
const appareilLeger = () => window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;

/**
 * Décor « rayonnages » de la connexion et de l'accueil.
 *  - D'abord une affiche SVG fixe (rendue avec la page, aucun script lourd).
 *  - Puis, si l'appareil le permet et que le décor est à l'écran, la scène 3D
 *    est téléchargée pendant un moment calme et apparaît en fondu.
 *  - Téléphone : moins de travées, 30 images/s, définition réduite.
 *  - Hors de l'écran ou onglet en arrière-plan : la scène est figée.
 *  - « Réduire les animations » ou pas de WebGL : l'affiche reste, sans 3D.
 */
export function DecorRayonnage({
  vue,
  vueLegere,
  couleurs,
  className,
}: {
  vue: Vue;
  /** Vue utilisée sur téléphone (par défaut : la même). */
  vueLegere?: Vue;
  couleurs?: string[];
  className?: string;
}) {
  const teintes = couleurs?.length ? couleurs : COULEURS_SECTIONS;
  const ref = useRef<HTMLDivElement>(null);
  const reduit = useSyncExternalStore(abonnerReduit, mouvementReduit, () => false);
  const [charger, setCharger] = useState<{ leger: boolean } | null>(null);
  const [pret, setPret] = useState(false);
  const [visible, setVisible] = useState(false);
  const [ongletVisible, setOngletVisible] = useState(true);

  // À l'écran ? (sert à lancer le chargement, puis à figer la scène quand on la fait défiler hors de vue)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "120px" });
    obs.observe(el);
    const changerOnglet = () => setOngletVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", changerOnglet);
    return () => {
      obs.disconnect();
      document.removeEventListener("visibilitychange", changerOnglet);
    };
  }, []);

  // Chargement de la 3D : une seule fois, à l'écran, pendant un moment calme.
  useEffect(() => {
    if (charger || reduit || !visible) return;
    const lancer = () => {
      if (!mouvementReduit() && webglDisponible()) setCharger({ leger: appareilLeger() });
    };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(lancer, { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(lancer, 400);
    return () => clearTimeout(id);
  }, [charger, reduit, visible]);

  const scene = charger && !reduit;
  const leger = charger?.leger ?? false;
  const vueScene = leger && vueLegere ? vueLegere : vue;

  return (
    <div ref={ref} aria-hidden="true" className={clsx("pointer-events-none overflow-hidden", className)}>
      <AfficheRayonnage
        couleurs={teintes}
        travees={3}
        className={clsx("absolute inset-0 h-full w-full transition-opacity duration-700", scene && pret ? "opacity-0" : "opacity-90")}
      />
      {scene && (
        <div className={clsx("absolute inset-0 transition-opacity duration-1000", pret ? "opacity-100" : "opacity-0")}>
          <SceneRayonnage
            vue={vueScene}
            travees={vueScene === "allee" ? (leger ? 3 : 4) : leger ? 2 : 3}
            couleurs={teintes}
            leger={leger}
            actif={visible && ongletVisible}
            onPret={() => setPret(true)}
          />
        </div>
      )}
    </div>
  );
}
