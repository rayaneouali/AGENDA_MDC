"use client";

import { useEffect, useRef } from "react";

/**
 * Champ de particules triangulaires dessiné sur un <canvas>.
 *  - « planete » : une sphère de triangles entourée d'un anneau incliné,
 *    qui tourne lentement et s'écarte sous le pointeur ;
 *  - « ambiant » : quelques triangles qui dérivent doucement (fond discret).
 * Respecte « réduire les animations » et se met en pause hors écran.
 */

type Variante = "planete" | "ambiant";

type Proprietes = {
  variante?: Variante;
  className?: string;
  /** Multiplie le nombre de particules (1 = normal). */
  densite?: number;
  /** Position du centre de la planète, en fraction de la largeur / hauteur. */
  centre?: { x: number; y: number };
  /** Rayon de la planète en fraction du plus petit côté. */
  rayon?: number;
  /** Variantes pour les petits écrans (< 768 px). */
  centreMobile?: { x: number; y: number };
  rayonMobile?: number;
};

const PALETTE = [
  "#8052ff", "#8052ff", "#8052ff", "#a084ff", "#a084ff", "#6a3cff",
  "#c4b1ff", "#ffb829", "#ffcf6b", "#15846e", "#3ddcab", "#5aa9ff", "#ff5fd2",
];
const NIVEAUX_ALPHA = 6;

type Particule = {
  // position finale (espace 3D normalisé)
  x: number; y: number; z: number;
  // position de départ (pour l'animation d'arrivée)
  x0: number; y0: number; z0: number;
  delai: number;
  taille: number;
  couleur: number;
  angle: number;
  vitesseAngle: number;
  // décalage dû au pointeur (ressort)
  ox: number; oy: number;
  // dérive (variante ambiant)
  vx: number; vy: number;
  alphaBase: number;
};

function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function creerParticules(variante: Variante, nombre: number): Particule[] {
  const res: Particule[] = [];
  const base = (x: number, y: number, z: number, taille: number, alphaBase = 1): Particule => {
    const r = 2.2 + Math.random() * 2.5;
    const a = Math.random() * Math.PI * 2;
    return {
      x, y, z,
      x0: Math.cos(a) * r, y0: (Math.random() - 0.5) * 3, z0: Math.sin(a) * r,
      delai: Math.random() * 700,
      taille,
      couleur: Math.floor(Math.random() * PALETTE.length),
      angle: Math.random() * Math.PI * 2,
      vitesseAngle: (Math.random() - 0.5) * 0.0012,
      ox: 0, oy: 0,
      vx: (Math.random() - 0.5) * 0.00006,
      vy: -0.00002 - Math.random() * 0.00006,
      alphaBase,
    };
  };

  if (variante === "ambiant") {
    for (let i = 0; i < nombre; i++) {
      res.push(base(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1, 2 + Math.random() * 3.5, 0.18 + Math.random() * 0.35));
    }
    return res;
  }

  const nSphere = Math.round(nombre * 0.56);
  const nAnneau = Math.round(nombre * 0.34);
  const nAmbiant = nombre - nSphere - nAnneau;

  // Sphère : répartition de Fibonacci + un peu de désordre.
  const or = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < nSphere; i++) {
    const y = 1 - (i / (nSphere - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = or * i;
    const k = 1 + gauss() * 0.045;
    res.push(base(Math.cos(th) * r * k, y * k, Math.sin(th) * r * k, 2.2 + Math.random() * 2.6));
  }

  // Anneau incliné.
  const inclinaisonX = 0.38, inclinaisonZ = -0.32;
  for (let i = 0; i < nAnneau; i++) {
    const a = Math.random() * Math.PI * 2;
    const rr = 1.58 + Math.abs(gauss()) * 0.22;
    let x = Math.cos(a) * rr, y = gauss() * 0.025, z = Math.sin(a) * rr;
    // rotation autour de X
    const y1 = y * Math.cos(inclinaisonX) - z * Math.sin(inclinaisonX);
    const z1 = y * Math.sin(inclinaisonX) + z * Math.cos(inclinaisonX);
    y = y1; z = z1;
    // rotation autour de Z
    const x2 = x * Math.cos(inclinaisonZ) - y * Math.sin(inclinaisonZ);
    const y2 = x * Math.sin(inclinaisonZ) + y * Math.cos(inclinaisonZ);
    x = x2; y = y2;
    res.push(base(x, y, z, 1.6 + Math.random() * 2.2));
  }

  // Poussière autour.
  for (let i = 0; i < nAmbiant; i++) {
    res.push(base((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 2, 1.4 + Math.random() * 2, 0.35));
  }
  return res;
}

const facilite = (t: number) => 1 - Math.pow(1 - t, 3);

export function ChampParticules({
  variante = "planete",
  className,
  densite = 1,
  centre = { x: 0.5, y: 0.5 },
  rayon = 0.3,
  centreMobile,
  rayonMobile,
}: Proprietes) {
  const refCanvas = useRef<HTMLCanvasElement>(null);
  // Valeurs simples (et non des objets) pour ne pas relancer l'animation à chaque rendu.
  const [cX, cY] = [centre.x, centre.y];
  const [mX, mY] = [centreMobile?.x, centreMobile?.y];

  useEffect(() => {
    const canvas = refCanvas.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = window.innerWidth < 768;
    const nombre = Math.round((variante === "ambiant" ? (mobile ? 60 : 130) : mobile ? 560 : 1150) * densite);
    const particules = creerParticules(variante, nombre);

    let largeur = 0, hauteur = 0, ratio = 1;
    let animation = 0;
    let visible = true;
    const debut = performance.now();
    const pointeur = { x: -1e4, y: -1e4 };

    const redimensionner = () => {
      const rect = canvas.getBoundingClientRect();
      largeur = rect.width;
      hauteur = rect.height;
      ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(largeur * ratio);
      canvas.height = Math.round(hauteur * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (reduit) dessiner(performance.now() + 4000);
    };

    // Regroupement par couleur et par opacité : beaucoup moins d'appels de dessin.
    const lots: number[][] = Array.from({ length: PALETTE.length * NIVEAUX_ALPHA }, () => []);

    function dessiner(maintenant: number) {
      if (!ctx) return;
      const t = maintenant - debut;
      ctx.clearRect(0, 0, largeur, hauteur);
      for (const lot of lots) lot.length = 0;

      const petit = largeur < 768;
      const c = petit && mX !== undefined && mY !== undefined ? { x: mX, y: mY } : { x: cX, y: cY };
      const r = petit && rayonMobile ? rayonMobile : rayon;
      const echelle = Math.min(largeur, hauteur) * r;
      const cx0 = largeur * c.x;
      const cy0 = hauteur * c.y;
      const rotation = t * 0.00007;
      const cosR = Math.cos(rotation), sinR = Math.sin(rotation);
      const respiration = 1 + Math.sin(t * 0.0006) * 0.012;

      for (const p of particules) {
        let sx: number, sy: number, profondeur: number, f: number;
        const progres = reduit ? 1 : facilite(Math.min(1, Math.max(0, (t - p.delai) / 1700)));

        if (variante === "ambiant") {
          if (!reduit) {
            p.x += p.vx * 16;
            p.y += p.vy * 16;
            if (p.y < -1.1) p.y = 1.1;
            if (p.x < -1.1) p.x = 1.1;
            if (p.x > 1.1) p.x = -1.1;
          }
          sx = (p.x * 0.5 + 0.5) * largeur;
          sy = (p.y * 0.5 + 0.5) * hauteur;
          profondeur = (p.z + 1) / 2;
          f = 0.7 + profondeur * 0.6;
        } else {
          const x = p.x0 + (p.x - p.x0) * progres;
          const y = p.y0 + (p.y - p.y0) * progres;
          const z = p.z0 + (p.z - p.z0) * progres;
          const xr = x * cosR - z * sinR;
          const zr = x * sinR + z * cosR;
          f = 3.4 / (3.4 - zr);
          sx = cx0 + xr * echelle * f * respiration;
          sy = cy0 + y * echelle * f * respiration;
          profondeur = Math.min(1, Math.max(0, (zr + 1.8) / 3.6));
        }

        // Le pointeur repousse doucement les particules (effet ressort).
        const dx = sx - pointeur.x, dy = sy - pointeur.y;
        const d = Math.hypot(dx, dy);
        const portee = 120;
        let cibleX = 0, cibleY = 0;
        if (d < portee && d > 0.01) {
          const force = (1 - d / portee) ** 2 * 34;
          cibleX = (dx / d) * force;
          cibleY = (dy / d) * force;
        }
        p.ox += (cibleX - p.ox) * 0.09;
        p.oy += (cibleY - p.oy) * 0.09;

        const alpha = (0.18 + profondeur * 0.82) * p.alphaBase * (variante === "ambiant" ? 1 : 0.25 + 0.75 * progres);
        const niveau = Math.min(NIVEAUX_ALPHA - 1, Math.floor(alpha * NIVEAUX_ALPHA));
        if (niveau <= 0) continue;
        const taille = p.taille * f;
        const angle = p.angle + (reduit ? 0 : t * p.vitesseAngle);
        lots[p.couleur * NIVEAUX_ALPHA + niveau].push(sx + p.ox, sy + p.oy, taille, angle);
      }

      ctx.lineWidth = 1;
      ctx.lineJoin = "round";
      for (let c = 0; c < PALETTE.length; c++) {
        ctx.strokeStyle = PALETTE[c];
        for (let n = 1; n < NIVEAUX_ALPHA; n++) {
          const lot = lots[c * NIVEAUX_ALPHA + n];
          if (lot.length === 0) continue;
          ctx.globalAlpha = (n + 0.5) / NIVEAUX_ALPHA;
          ctx.beginPath();
          for (let i = 0; i < lot.length; i += 4) {
            const x = lot[i], y = lot[i + 1], s = lot[i + 2], a = lot[i + 3];
            for (let k = 0; k < 3; k++) {
              const ang = a + (k * 2 * Math.PI) / 3;
              const px = x + Math.cos(ang) * s;
              const py = y + Math.sin(ang) * s;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    const boucle = (maintenant: number) => {
      if (visible && !document.hidden) dessiner(maintenant);
      animation = requestAnimationFrame(boucle);
    };

    const surPointeur = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointeur.x = e.clientX - rect.left;
      pointeur.y = e.clientY - rect.top;
    };
    const surSortie = () => {
      pointeur.x = -1e4;
      pointeur.y = -1e4;
    };

    const observateurTaille = new ResizeObserver(redimensionner);
    observateurTaille.observe(canvas);
    const observateurVue = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    observateurVue.observe(canvas);
    redimensionner();

    if (!reduit) {
      window.addEventListener("pointermove", surPointeur, { passive: true });
      document.addEventListener("pointerleave", surSortie);
      animation = requestAnimationFrame(boucle);
    }

    return () => {
      cancelAnimationFrame(animation);
      observateurTaille.disconnect();
      observateurVue.disconnect();
      window.removeEventListener("pointermove", surPointeur);
      document.removeEventListener("pointerleave", surSortie);
    };
  }, [variante, densite, cX, cY, rayon, mX, mY, rayonMobile]);

  return <canvas ref={refCanvas} aria-hidden="true" className={className} style={{ pointerEvents: "none" }} />;
}
