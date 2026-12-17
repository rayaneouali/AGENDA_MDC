import { describe, expect, it } from "vitest";
import { aCalendrierGlobal, canauxRgb, COULEUR_PAR_DEFAUT, couleurSection, melangerAvecFond } from "./sections";

describe("couleurs des sections", () => {
  it("la couleur vient de la section, avec une couleur de secours", () => {
    expect(couleurSection({ couleur: "#4c9dff" })).toBe("#4c9dff");
    expect(couleurSection(null)).toBe(COULEUR_PAR_DEFAUT);
    expect(couleurSection(undefined)).toBe(COULEUR_PAR_DEFAUT);
  });

  it("canauxRgb : « r g b » pour les fonds teintés en CSS", () => {
    expect(canauxRgb("#4c9dff")).toBe("76 157 255");
    expect(canauxRgb("#2fcf9b")).toBe("47 207 155");
    // Une valeur invalide ne casse pas le style : couleur de secours.
    expect(canauxRgb("rouge")).toBe(canauxRgb(COULEUR_PAR_DEFAUT));
  });

  it("melangerAvecFond : 0 = le fond, 1 = la couleur, entre les deux = mélange", () => {
    expect(melangerAvecFond("#ffffff", 0, "#000000")).toBe("#000000");
    expect(melangerAvecFond("#4c9dff", 1, "#000000")).toBe("#4c9dff");
    expect(melangerAvecFond("#ffffff", 0.5, "#000000")).toBe("#808080");
  });

  it("melangerAvecFond : les 3 sections restent distinctes une fois mélangées au fond sombre", () => {
    const fonds = ["#8052ff", "#4c9dff", "#2fcf9b"].map((c) => melangerAvecFond(c));
    expect(new Set(fonds).size).toBe(3);
    for (const f of fonds) expect(f).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("calendrier Global", () => {
  it("proposé seulement à partir de 2 sections visibles", () => {
    expect(aCalendrierGlobal([])).toBe(false);
    expect(aCalendrierGlobal([{}])).toBe(false);
    expect(aCalendrierGlobal([{}, {}])).toBe(true);
    expect(aCalendrierGlobal([{}, {}, {}])).toBe(true);
  });
});
