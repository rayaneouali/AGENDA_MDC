import { describe, expect, it } from "vitest";
import { aleatoire, construireRayonnage, DIM, distanceCadrage } from "./geometrie";

describe("décor rayonnages : géométrie", () => {
  it("façade : 1 rangée, montants aux extrémités de chaque travée, 2 lisses par niveau et par travée", () => {
    const r = construireRayonnage({ vue: "facade", travees: 3 });
    expect(r.montants).toHaveLength((3 + 1) * 2);
    expect(r.lisses).toHaveLength(DIM.niveaux.length);
    for (const niveau of r.lisses) expect(niveau).toHaveLength(3 * 2);
    expect(r.largeur).toBeCloseTo(3 * DIM.travee);
  });

  it("allée : 2 rangées face à face, chacune tournée vers l'allée", () => {
    const r = construireRayonnage({ vue: "allee", travees: 2 });
    expect(r.montants).toHaveLength(2 * (2 + 1) * 2);
    const faces = new Set(r.vides.map((v) => Math.sign(v.z) === -1 ? v.face === 1 : v.face === -1));
    expect([...faces].every(Boolean)).toBe(true);
  });

  it("chaque emplacement a soit une palette chargée, soit est vide", () => {
    const r = construireRayonnage({ vue: "facade", travees: 3, tauxVide: 0.3 });
    const emplacements = 3 * DIM.niveaux.length * 2;
    expect(r.palettes.length + r.vides.length).toBe(emplacements);
    expect(r.cartons).toHaveLength(r.palettes.length);
  });

  it("les cartons ne touchent jamais le niveau du dessus", () => {
    const r = construireRayonnage({ vue: "allee", travees: 4, graine: 42 });
    for (const c of r.cartons) {
      const dessus = DIM.niveaux[c.niveau + 1];
      if (dessus !== undefined) expect(c.y + c.sy / 2).toBeLessThan(dessus - DIM.lisse.h / 2);
    }
  });

  it("le même décor à chaque visite (tirage reproductible)", () => {
    const a = construireRayonnage({ vue: "facade", travees: 2, graine: 3 });
    const b = construireRayonnage({ vue: "facade", travees: 2, graine: 3 });
    expect(a).toEqual(b);
    const h = aleatoire(1);
    const valeurs = Array.from({ length: 100 }, h);
    expect(Math.min(...valeurs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...valeurs)).toBeLessThan(1);
  });

  it("cadrage : plus le cadre est étroit, plus la caméra recule", () => {
    const large = distanceCadrage(8, 3.5, 35, 16 / 9);
    const etroit = distanceCadrage(8, 3.5, 35, 9 / 16);
    expect(etroit).toBeGreaterThan(large);
  });
});
