"use client";

import { MotionConfig } from "motion/react";

/**
 * Réglages communs des animations (Framer Motion) : si l'appareil demande moins
 * d'animations (« Réduire les animations »), les déplacements sont coupés et il
 * ne reste que de courts fondus.
 */
export function FournisseurMouvement({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
