/**
 * Génère les icônes de l'appli (MDC blanc sur fond noir, barre du « D » en rayonnage) :
 *   src/app/icon.svg, src/app/apple-icon.png (180), public/icones/icone-192.png,
 *   icone-512.png et icone-masquable-512.png.
 * À relancer après une modification du dessin :  node scripts/generer-icones.mjs
 * (utilise Playwright pour convertir le SVG en PNG).
 */
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { MARQUE_MDC } from "../src/components/marque/marque-mdc.mjs";

/** Le dessin (96 × 40) centré dans un carré noir de 512, à l'échelle donnée. */
function icone({ echelle, arrondi }) {
  const l = 94 * echelle; // le dessin occupe x 1 → 95
  const h = 40 * echelle;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${arrondi}" fill="#000"/>
  <g transform="translate(${(512 - l) / 2} ${(512 - h) / 2}) scale(${echelle})" fill="#fff" stroke="#fff">${MARQUE_MDC}</g>
</svg>
`;
}

const svg = icone({ echelle: 4.2, arrondi: 112 });
writeFileSync("src/app/icon.svg", svg);

// Playwright installé globalement : chargé par require (introuvable par import depuis ce dossier).
const { chromium } = createRequire(import.meta.url)("playwright");
const navigateur = await chromium.launch();
const page = await navigateur.newPage();
async function png(code, taille, chemin) {
  await page.setViewportSize({ width: taille, height: taille });
  await page.setContent(`<html><body style="margin:0;background:#000">${code.replace("<svg ", `<svg width="${taille}" height="${taille}" `)}</body></html>`);
  await page.screenshot({ path: chemin, omitBackground: false });
}
// Icônes d'écran d'accueil : carré plein (le téléphone arrondit lui-même les coins).
const plein = icone({ echelle: 4.2, arrondi: 0 });
await png(plein, 180, "src/app/apple-icon.png");
await png(plein, 192, "public/icones/icone-192.png");
await png(plein, 512, "public/icones/icone-512.png");
// Masquable : le dessin reste dans la zone sûre (cercle central de 80 %).
await png(icone({ echelle: 3.5, arrondi: 0 }), 512, "public/icones/icone-masquable-512.png");
await navigateur.close();
console.log("Icônes générées.");
