"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";

/** Position de la dernière page « calendrier » affichée (Global = 0, puis les sections dans l'ordre). */
let rangPrecedent: number | null = null;

// Départ progressif (et non quasi instantané) : le glissement reste perceptible
// même pendant l'image chargée où le calendrier se construit.
const GLISSE = [0.33, 1, 0.68, 1] as const;

/**
 * Passage d'un calendrier à l'autre (Global, Opérationnel, Bureau…) :
 *  - la page arrive du côté vers lequel on se déplace dans la barre de navigation
 *    (section suivante : depuis la droite ; précédente : depuis la gauche) ;
 *  - un voile de la couleur de la section balaie le haut de la page puis reste
 *    en lueur discrète derrière le titre, pour savoir d'un coup d'œil où l'on est.
 * Avec « Réduire les animations », seuls de courts fondus restent (voir FournisseurMouvement).
 */
export function TransitionSection({ rang, couleurs, children }: { rang: number; couleurs: string[]; children: React.ReactNode }) {
  // Sens calculé une fois, à l'arrivée sur la page.
  const [sens] = useState(() => (rangPrecedent === null || rangPrecedent === rang ? 0 : rang > rangPrecedent ? 1 : -1));
  useEffect(() => {
    rangPrecedent = rang;
  }, [rang]);

  // Une seule couleur : une lueur ; plusieurs (Global) : un dégradé de toutes les sections.
  const voile =
    couleurs.length === 1
      ? `radial-gradient(ellipse 55% 75% at 22% 0%, ${couleurs[0]}38, transparent 72%)`
      : `radial-gradient(ellipse 60% 80% at 25% 0%, ${couleurs.map((c, i) => `${c}2e ${Math.round((i / Math.max(couleurs.length - 1, 1)) * 60)}%`).join(", ")}, transparent 75%)`;

  return (
    <div className="relative">
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-16 -top-32 -z-10 h-[32rem] [mask-image:linear-gradient(to_right,transparent,black_18%)]"
        style={{ background: voile }}
        initial={{ opacity: 0, x: sens * 220, scaleX: sens ? 1.3 : 1 }}
        animate={{ opacity: 1, x: 0, scaleX: 1 }}
        transition={{ duration: 1.1, ease: GLISSE }}
      />
      <motion.div
        initial={{ opacity: 0, x: sens * 40, y: sens ? 0 : 10 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ duration: 0.6, ease: GLISSE, opacity: { duration: 0.4, ease: "easeOut" } }}
      >
        {children}
      </motion.div>
    </div>
  );
}
