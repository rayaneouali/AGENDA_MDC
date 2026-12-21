import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

/** Contrôles de l'installation sur l'écran d'accueil : manifeste, icônes, balises iPhone, emails. */

const RACINE = join(__dirname, "..", "..");

/** Largeur et hauteur d'une image PNG (lues dans son en-tête). */
function taillePng(chemin: string) {
  const octets = readFileSync(chemin);
  expect(octets.subarray(1, 4).toString("ascii")).toBe("PNG");
  return { largeur: octets.readUInt32BE(16), hauteur: octets.readUInt32BE(20) };
}

describe("manifeste de l'appli", () => {
  const m = manifest();

  it("nom affiché sous l'icône : MDCORP ; ouverture en plein écran sur l'accueil", () => {
    expect(m.short_name).toBe("MDCORP");
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/");
  });

  it("chaque icône existe, à la taille annoncée", () => {
    expect(m.icons?.length).toBeGreaterThan(0);
    for (const icone of m.icons ?? []) {
      const [largeur, hauteur] = String(icone.sizes).split("x").map(Number);
      expect(taillePng(join(RACINE, "public", icone.src))).toEqual({ largeur, hauteur });
    }
    expect(m.icons?.some((i) => i.purpose === "maskable")).toBe(true);
  });
});

describe("iPhone", () => {
  it("icône d'écran d'accueil (apple-icon) en 180 × 180", () => {
    expect(taillePng(join(RACINE, "src", "app", "apple-icon.png"))).toEqual({ largeur: 180, hauteur: 180 });
  });

  it("titre MDCORP et ouverture en plein écran, y compris sur les anciens iPhone", () => {
    const layout = readFileSync(join(RACINE, "src", "app", "layout.tsx"), "utf8");
    expect(layout).toMatch(/appleWebApp: \{ capable: true, title: NOM_APPLI/);
    expect(layout).toContain('"apple-mobile-web-app-capable": "yes"');
  });
});

describe("emails : astuce d'installation sous le bouton", () => {
  it.each([
    ["invitation.html", "Créer mon mot de passe"],
    ["mot-de-passe.html", "Choisir un nouveau mot de passe"],
  ])("%s", (fichier, bouton) => {
    const html = readFileSync(join(RACINE, "supabase", "templates", fichier), "utf8");
    const astuce = html.indexOf("Astuce : installez MDCORP sur votre téléphone");
    expect(astuce).toBeGreaterThan(html.indexOf(bouton));
    expect(html).toContain("Safari&nbsp;› •••&nbsp;› Partager&nbsp;› Sur l'écran d'accueil");
    expect(html).toContain("Chrome&nbsp;› ⋮&nbsp;› Installer l'application");
    expect(html).toContain("{{ .SiteURL }}/auth/confirmer?token_hash={{ .TokenHash }}");
  });
});
