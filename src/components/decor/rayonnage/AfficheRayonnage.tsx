import { construireRayonnage, DIM, type Boite } from "./geometrie";

/**
 * Version fixe et légère du décor (dessin SVG, sans three.js) : affichée pendant
 * le chargement de la 3D, sur un appareil sans WebGL, et à la place de la 3D
 * quand l'appareil demande moins d'animations. Elle reprend exactement la même
 * disposition que la scène 3D (vue de face, en perspective cavalière).
 */

const ECHELLE = 60; // pixels par mètre
const FUITE = { x: 0.42, y: -0.26 }; // décalage d'un mètre de profondeur (vers le fond, en haut à droite)

/** Projection cavalière : z positif = vers nous. */
function projeter(x: number, y: number, z: number) {
  const d = -z;
  return { x: x * ECHELLE + d * FUITE.x * ECHELLE, y: -y * ECHELLE + d * FUITE.y * ECHELLE };
}

/** Une boîte : face avant, dessus et côté droit. */
function Cube({ b, avant, dessus, cote, trait }: { b: Boite; avant: string; dessus: string; cote: string; trait?: string }) {
  const x0 = b.x - b.sx / 2;
  const x1 = b.x + b.sx / 2;
  const y0 = b.y - b.sy / 2;
  const y1 = b.y + b.sy / 2;
  const zA = b.z + b.sz / 2;
  const zF = b.z - b.sz / 2;
  const pts = (l: [number, number, number][]) => l.map(([x, y, z]) => projeter(x, y, z)).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  return (
    <g stroke={trait} strokeWidth={trait ? 0.6 : 0}>
      <polygon points={pts([[x0, y1, zA], [x1, y1, zA], [x1, y1, zF], [x0, y1, zF]])} fill={dessus} />
      <polygon points={pts([[x1, y0, zA], [x1, y0, zF], [x1, y1, zF], [x1, y1, zA]])} fill={cote} />
      <polygon points={pts([[x0, y0, zA], [x1, y0, zA], [x1, y1, zA], [x0, y1, zA]])} fill={avant} />
    </g>
  );
}

export function AfficheRayonnage({ couleurs, travees = 3, className }: { couleurs: string[]; travees?: number; className?: string }) {
  const r = construireRayonnage({ vue: "facade", travees, graine: 7 });
  const teinte = (n: number) => couleurs[n % couleurs.length] ?? "#8052ff";
  const demiP = DIM.profondeur / 2;

  // Cadre du dessin (avec un peu de marge).
  const coins = [projeter(-r.largeur / 2, 0, demiP), projeter(r.largeur / 2, DIM.hauteur, -demiP), projeter(r.largeur / 2, 0, -demiP), projeter(-r.largeur / 2, DIM.hauteur, demiP)];
  const minX = Math.min(...coins.map((c) => c.x)) - 30;
  const maxX = Math.max(...coins.map((c) => c.x)) + 30;
  const minY = Math.min(...coins.map((c) => c.y)) - 30;
  const maxY = Math.max(...coins.map((c) => c.y)) + 40;

  const arriere = (b: Boite) => b.z < 0;
  const lisses = r.lisses.flatMap((niveau, n) => niveau.map((b) => ({ b, n })));

  return (
    <svg
      viewBox={`${minX.toFixed(0)} ${minY.toFixed(0)} ${(maxX - minX).toFixed(0)} ${(maxY - minY).toFixed(0)}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <filter id="affiche-lueur" x="-20%" y="-200%" width="140%" height="500%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
      </defs>

      {/* Sol */}
      <line x1={minX} x2={maxX} y1={projeter(0, 0, demiP + 0.4).y} y2={projeter(0, 0, demiP + 0.4).y} stroke="#1b1b24" strokeWidth="1" />

      {/* Fond : montants et lisses arrière */}
      {r.montants.filter(arriere).map((b, i) => (
        <Cube key={`ma${i}`} b={b} avant="#262a33" dessus="#2e323c" cote="#1e2129" />
      ))}
      {lisses.filter(({ b }) => arriere(b)).map(({ b, n }, i) => (
        <Cube key={`la${i}`} b={b} avant={teinte(n)} dessus={teinte(n)} cote={teinte(n)} />
      ))}

      {/* Palettes et cartons */}
      {r.palettes.map((b, i) => (
        <Cube key={`p${i}`} b={b} avant="#3a2c20" dessus="#46362a" cote="#2c2118" />
      ))}
      {r.cartons.map((b, i) => (
        <Cube key={`c${i}`} b={b} avant="#4d3f32" dessus="#5e4e3f" cote="#3b3027" trait={`${teinte(b.niveau)}55`} />
      ))}

      {/* Devant : lisses lumineuses et montants */}
      {lisses.filter(({ b }) => !arriere(b)).map(({ b, n }, i) => {
        const a = projeter(b.x - b.sx / 2, b.y, b.z + b.sz / 2);
        const z = projeter(b.x + b.sx / 2, b.y, b.z + b.sz / 2);
        return (
          <g key={`lv${i}`}>
            <line x1={a.x} y1={a.y} x2={z.x} y2={z.y} stroke={teinte(n)} strokeWidth="7" opacity="0.55" filter="url(#affiche-lueur)" />
            <Cube b={b} avant={teinte(n)} dessus={teinte(n)} cote={teinte(n)} />
          </g>
        );
      })}
      {r.montants.filter((b) => !arriere(b)).map((b, i) => (
        <Cube key={`mv${i}`} b={b} avant="#3b404d" dessus="#4a5060" cote="#2c3039" />
      ))}
    </svg>
  );
}
