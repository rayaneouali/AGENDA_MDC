/**
 * Le dessin « MDC » (cadre 96 × 40), partagé par le logo de l'appli et le
 * générateur d'icônes. La barre verticale du « D » est un rayonnage vu de
 * face : deux montants et trois niveaux de lisses, avec des colis rangés.
 * À placer dans un groupe qui fixe fill et stroke (blanc).
 */
export const MARQUE_MDC = [
  // M (plein, ne dépasse pas la hauteur des autres lettres)
  '<path d="M1 34V6H8.4L15.5 17.5L22.6 6H30V34H23V18.6L15.5 30L8 18.6V34Z" stroke="none"/>',
  // D : les deux montants…
  '<rect x="34" y="6" width="2.2" height="28" stroke="none"/>',
  '<rect x="41.8" y="6" width="2.2" height="28" stroke="none"/>',
  // … les lisses (haut, deux niveaux, bas)…
  ...[6, 14.6, 23.2, 32].map((y) => `<rect x="34" y="${y}" width="10" height="2" stroke="none"/>`),
  // … des colis sur les niveaux…
  '<rect x="37.2" y="10.6" width="3.6" height="4" stroke="none"/>',
  '<rect x="37.2" y="19.2" width="3.6" height="4" stroke="none"/>',
  // … et la panse
  '<path d="M44 9.5H47.5A10.5 10.5 0 0 1 47.5 30.5H44" fill="none" stroke-width="7"/>',
  // C
  '<path d="M87.6 14A10.5 10.5 0 1 0 87.6 26" fill="none" stroke-width="7"/>',
].join("");
