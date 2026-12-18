/**
 * Géométrie du décor « rayonnages » : des travées de racks à palettes, sur trois
 * niveaux de lisses (une couleur par niveau, celles des sections), avec des
 * palettes et des cartons. Calcul pur (aucune dépendance à three.js), testé à part.
 *
 * Repère : Y vers le haut, unités ≈ mètres.
 */

export const DIM = {
  travee: 2.7, // longueur d'une travée (axe X)
  profondeur: 1.1, // profondeur d'un rack (axe Z)
  hauteur: 3.5, // hauteur des montants
  allee: 3.2, // largeur de l'allée entre deux rangées face à face
  niveaux: [0.15, 1.3, 2.45], // hauteur des lisses (un niveau de chargement chacune)
  montant: 0.09,
  lisse: { h: 0.12, e: 0.06 },
  palette: { l: 1.2, h: 0.14, p: 1.0 },
} as const;

export type Boite = { x: number; y: number; z: number; sx: number; sy: number; sz: number };

/** Un emplacement de palette ; `face` = côté de l'allée (+1 : vers +Z, -1 : vers -Z). */
export type Emplacement = { x: number; y: number; z: number; niveau: number; face: 1 | -1 };

export type Vue = "facade" | "allee";

export type OptionsRayonnage = {
  /** « facade » : une rangée vue de trois quarts ; « allee » : deux rangées face à face. */
  vue: Vue;
  travees: number;
  /** Proportion d'emplacements laissés vides (de la place pour les mouvements de stock). */
  tauxVide?: number;
  graine?: number;
};

export type Rayonnage = {
  montants: Boite[];
  /** Lisses, rangées par niveau (0 : en bas). */
  lisses: Boite[][];
  palettes: Boite[];
  /** Cartons posés sur les palettes, avec leur niveau (pour la teinte). */
  cartons: (Boite & { niveau: number })[];
  /** Emplacements vides : le chariot y range et en retire des cartons. */
  vides: Emplacement[];
  /** Croisillons des échelles (segments : x1 y1 z1 x2 y2 z2 …). */
  croisillons: number[];
  /** Encombrement, pour cadrer la caméra. */
  largeur: number;
  profondeur: number;
  hauteur: number;
};

/** Générateur pseudo-aléatoire reproductible (mulberry32) : le décor est le même à chaque visite. */
export function aleatoire(graine: number) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rangées : z du centre de chaque rangée et côté de son allée. */
function rangees(vue: Vue): { z: number; face: 1 | -1 }[] {
  if (vue === "facade") return [{ z: 0, face: 1 }];
  const d = DIM.allee / 2 + DIM.profondeur / 2;
  return [
    { z: -d, face: 1 },
    { z: d, face: -1 },
  ];
}

export function construireRayonnage({ vue, travees, tauxVide = 0.22, graine = 7 }: OptionsRayonnage): Rayonnage {
  const hasard = aleatoire(graine);
  const largeur = travees * DIM.travee;
  const x0 = -largeur / 2;
  const montants: Boite[] = [];
  const lisses: Boite[][] = DIM.niveaux.map(() => []);
  const palettes: Boite[] = [];
  const cartons: (Boite & { niveau: number })[] = [];
  const vides: Emplacement[] = [];
  const croisillons: number[] = [];
  const demiP = DIM.profondeur / 2;

  for (const r of rangees(vue)) {
    // Montants : un « échelle » (avant + arrière) à chaque extrémité de travée.
    for (let i = 0; i <= travees; i++) {
      const x = x0 + i * DIM.travee;
      for (const cote of [-1, 1]) {
        montants.push({ x, y: DIM.hauteur / 2, z: r.z + cote * demiP, sx: DIM.montant, sy: DIM.hauteur, sz: DIM.montant });
      }
      // Croisillons en zigzag entre les deux montants de l'échelle.
      const pas = 0.7;
      for (let y = 0.1, k = 0; y + pas <= DIM.hauteur - 0.05; y += pas, k++) {
        const za = r.z + (k % 2 === 0 ? -demiP : demiP);
        const zb = r.z + (k % 2 === 0 ? demiP : -demiP);
        croisillons.push(x, y, za, x, y + pas, zb);
      }
    }

    for (let t = 0; t < travees; t++) {
      const xc = x0 + (t + 0.5) * DIM.travee;
      DIM.niveaux.forEach((yLisse, n) => {
        // Deux lisses par niveau : à l'avant et à l'arrière du rack.
        for (const cote of [-1, 1]) {
          lisses[n].push({
            x: xc,
            y: yLisse,
            z: r.z + cote * (demiP - DIM.lisse.e / 2),
            sx: DIM.travee - DIM.montant,
            sy: DIM.lisse.h,
            sz: DIM.lisse.e,
          });
        }
        // Deux emplacements de palette par travée et par niveau.
        for (const dx of [-0.66, 0.66]) {
          const yPalette = yLisse + DIM.lisse.h / 2 + DIM.palette.h / 2;
          if (hasard() < tauxVide) {
            vides.push({ x: xc + dx, y: yPalette + DIM.palette.h / 2, z: r.z, niveau: n, face: r.face });
            continue;
          }
          palettes.push({ x: xc + dx, y: yPalette, z: r.z, sx: DIM.palette.l, sy: DIM.palette.h, sz: DIM.palette.p });
          // Charge : un bloc de cartons, plus ou moins haut (sans toucher le niveau du dessus).
          const hMax = n < DIM.niveaux.length - 1 ? DIM.niveaux[n + 1] - yLisse - 0.4 : 0.9;
          const h = Math.min(hMax, 0.45 + hasard() * 0.45);
          cartons.push({
            x: xc + dx + (hasard() - 0.5) * 0.06,
            y: yPalette + DIM.palette.h / 2 + h / 2,
            z: r.z + (hasard() - 0.5) * 0.06,
            sx: 1.08 - hasard() * 0.12,
            sy: h,
            sz: 0.92 - hasard() * 0.1,
            niveau: n,
          });
        }
      });
    }
  }

  const profondeur = vue === "facade" ? DIM.profondeur : DIM.allee + 2 * DIM.profondeur;
  return { montants, lisses, palettes, cartons, vides, croisillons, largeur, profondeur, hauteur: DIM.hauteur };
}

/**
 * Distance de la caméra pour que l'encombrement tienne dans l'image, quel que
 * soit le format du cadre (large sur ordinateur, haut sur téléphone).
 */
export function distanceCadrage(largeurVue: number, hauteurVue: number, fovVertical: number, aspect: number, marge = 1.15) {
  const demiV = (fovVertical * Math.PI) / 360;
  const demiH = Math.atan(Math.tan(demiV) * aspect);
  const pourLargeur = largeurVue / 2 / Math.tan(demiH);
  const pourHauteur = hauteurVue / 2 / Math.tan(demiV);
  return Math.max(pourLargeur, pourHauteur) * marge;
}
